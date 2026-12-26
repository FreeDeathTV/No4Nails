'use client';

import { addMinutes, parseISO, startOfDay, endOfDay } from 'date-fns';
import { getLocalDb } from '@/db';
import { useCalendarStore } from '@/stores/calendar-store';
import { logger } from '@/lib/logger'; 
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';

import type { BookingStatus, Appointment, AppointmentTreatment } from '@/lib/types/appointment-types';
import type { AppointmentNote, ClientNote } from '@/lib/types/note-types';

export interface CreateAppointmentInput {
  client_id: string | null;
  treatment_ids: string[];
  start_time: string | Date | null;
  custom_duration_minutes?: number; // For personal events
  buffer_duration_minutes: number;
  status: BookingStatus;
  notes?: string;
  is_personal?: boolean;
  is_all_day?: boolean;
  personal_title?: string | null;
  colour_id?: string | null; // New field
}

/**
 * Authority: ADR 012, ADR 014, Master Alignment Protocol
 * Standard: Named exports, absolute imports, snake_case DB mapping.
 * Function: Exports create, update, and delete to satisfy BookingCard & BookingForm.
 */
export function useBookingMutations() {
  const fetchAppointments = useCalendarStore((state) => state.fetchAppointments);

  const createAppointment = async (data: CreateAppointmentInput) => {
    const db = getLocalDb();

    const hasStartTime = !!data.start_time;
    const start = hasStartTime
      ? typeof data.start_time === 'string'
        ? parseISO(data.start_time)
        : data.start_time
      : null;
    
    // Calculate totals
    let totalDuration = 0;
    let totalPrice = 0;
    let selectedTreatments: any[] = [];

    if (data.treatment_ids && data.treatment_ids.length > 0) {
      const result = await db.query(`
        SELECT * FROM treatments WHERE id = ANY('{${data.treatment_ids.map(id => `"${id}"`).join(',')}}')
      `);
      selectedTreatments = result.rows;
      totalDuration = selectedTreatments.reduce((acc, t) => acc + t.service_duration_minutes, 0);
      totalPrice = selectedTreatments.reduce((acc, t) => acc + Number(t.price_default), 0);
    } else if (data.is_personal && data.custom_duration_minutes) {
      totalDuration = data.custom_duration_minutes;
    }

    const effectiveBuffer =
      data.is_personal && (!hasStartTime || data.is_all_day)
        ? 0
        : data.buffer_duration_minutes;

    const end = start ? addMinutes(start, totalDuration + effectiveBuffer) : null;
    const appointmentId = crypto.randomUUID();

    try {
      // Create Appointment
      const appointmentSql = `
        INSERT INTO appointments (id, client_id, start_time, buffer_duration_minutes, booking_status, is_personal, is_all_day, personal_title, notes, created_at, updated_at)
        VALUES ('${appointmentId}', ${data.client_id ? `'${data.client_id}'` : 'NULL'}, ${start ? `'${start.toISOString()}'` : 'NULL'}, ${effectiveBuffer}, '${data.status}', ${data.is_personal ?? false}, ${data.is_all_day ?? false}, ${data.personal_title ? `'${data.personal_title}'` : 'NULL'}, ${data.notes ? `'${data.notes}'` : 'NULL'}, '${new Date().toISOString()}', '${new Date().toISOString()}')
      `;
      await db.exec(appointmentSql);

      // Create Appointment Treatments
      if (selectedTreatments.length > 0) {
        const treatmentValues = selectedTreatments.map(t => 
          `('${appointmentId}', '${t.id}', '${t.name}', '${t.price_default}', ${t.service_duration_minutes}, 'scheduled')`
        ).join(', ');
        
        const treatmentSql = `
          INSERT INTO appointment_treatments (appointment_id, treatment_id, name, price, duration_minutes, status)
          VALUES ${treatmentValues}
        `;
        await db.exec(treatmentSql);
      } else if (data.is_personal) {
        // Create a virtual treatment for personal events to store duration
        const personalTreatmentSql = `
          INSERT INTO appointment_treatments (appointment_id, treatment_id, name, price, duration_minutes, status)
          VALUES ('${appointmentId}', NULL, ${data.personal_title ? `'${data.personal_title}'` : "'Personal Block'"}, '0', ${totalDuration}, 'scheduled')
        `;
        await db.exec(personalTreatmentSql);
      }

      // Handle Colour (New: Insert into appointmentColours)
      if (data.colour_id) {
        const colourSql = `
          INSERT INTO appointment_colours (appointment_id, colour_id, used_as)
          VALUES ('${appointmentId}', '${data.colour_id}', 'main')
        `;
        await db.exec(colourSql);
      }
      
      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment created and state hydrated`);
    } catch (error) {
      logger.error('[TNR-ERROR] Create failed', { error });
      throw error;
    }
  };

  const addTreatmentToAppointment = async (appointmentId: string, treatmentId: string) => {
      const db = getLocalDb();

      try {
          // Get treatment details
          const treatmentResult = await db.query(`
            SELECT * FROM treatments WHERE id = '${treatmentId}'
          `);
          const treatment = treatmentResult.rows[0];
          
          if (!treatment) throw new Error('Treatment not found');

          // Get appointment details
          const appointmentResult = await db.query(`
            SELECT * FROM appointments WHERE id = '${appointmentId}'
          `);
          const appointment = appointmentResult.rows[0];
          
          if (!appointment) throw new Error('Appointment not found');
          if (!appointment.start_time) {
              throw new Error('Cannot add treatment to appointment without a start time');
          }

          // Get existing treatments to calculate current duration
          const existingTreatmentsResult = await db.query(`
            SELECT * FROM appointment_treatments WHERE appointment_id = '${appointmentId}'
          `);
          const existingTreatments = existingTreatmentsResult.rows;
          const currentDuration = existingTreatments.reduce((sum: number, t: any) => sum + t.duration_minutes, 0);

          const newDuration = currentDuration + treatment.service_duration_minutes;

          const appointmentStart = typeof appointment.start_time === 'string'
              ? parseISO(appointment.start_time)
              : appointment.start_time;

          // Fetch candidates for clash detection (Same day)
          const dayStart = startOfDay(appointmentStart);
          const dayEnd = endOfDay(appointmentStart);
          
          const candidatesResult = await db.query(`
            SELECT * FROM appointments 
            WHERE id != '${appointmentId}' 
            AND start_time >= '${dayStart.toISOString()}' 
            AND start_time <= '${dayEnd.toISOString()}'
          `);
          const candidates = candidatesResult.rows;

          // Fetch treatments for candidates to calculate their durations
          const candidateIds = candidates.map((c: any) => c.id);
          let candidateTreatments: any[] = [];
          if (candidateIds.length > 0) {
              const treatmentsResult = await db.query(`
                SELECT * FROM appointment_treatments 
                WHERE appointment_id = ANY('{${candidateIds.map((id: string) => `"${id}"`).join(',')}}')
              `);
              candidateTreatments = treatmentsResult.rows;
          }
          
          const candidatesWithDetails = candidates.map((c: any) => ({
              ...c,
              treatments: candidateTreatments.filter((t: any) => t.appointment_id === c.id)
          }));

          const isClashing = isSlotClashing(
              appointmentStart,
              newDuration,
              appointment.buffer_duration_minutes,
              candidatesWithDetails as any
          );

          if (isClashing) {
              throw new Error('Cannot add treatment: Time slot conflict with another booking');
          }

          // Insert into appointment_treatments
          await db.exec(`
            INSERT INTO appointment_treatments (appointment_id, treatment_id, name, price, duration_minutes, status)
            VALUES ('${appointmentId}', '${treatmentId}', '${treatment.name}', '${treatment.price_default}', ${treatment.service_duration_minutes}, 'scheduled')
          `);

          // Recalculate totals
          await recalculateAppointmentTotals(db, appointmentId);

          await fetchAppointments();
      } catch (error) {
          logger.error('[TNR-ERROR] Add treatment failed', { error });
          throw error;
      }
  };

  const removeTreatmentFromAppointment = async (appointmentTreatmentId: string, appointmentId: string) => {
      const db = getLocalDb();

      try {
          await db.exec(`DELETE FROM appointment_treatments WHERE id = '${appointmentTreatmentId}'`);
          
          // Recalculate totals
          await recalculateAppointmentTotals(db, appointmentId);

          await fetchAppointments();
      } catch (error) {
          logger.error('[TNR-ERROR] Remove treatment failed', { error });
          throw error;
      }
  };

  const recalculateAppointmentTotals = async (db: any, appointmentId: string) => {
      // Schema v2.3: Totals are no longer stored in appointments table.
      // We just update the timestamp to trigger any necessary syncs.
      await db.exec(`UPDATE appointments SET updated_at = '${new Date().toISOString()}' WHERE id = '${appointmentId}'`);
  };


  const updateAppointment = async (id: string, data: Partial<Appointment>) => {
    const db = getLocalDb();

    try {
      // Sanitize payload: Remove fields that no longer exist in DB
      const { 
        end_time, 
        service_duration_minutes, 
        total_duration_minutes, 
        total_price, 
        colour_id,
        treatment_id,
        booking_status, // Legacy
        status,
        ...validData 
      } = data as any;

      const updatePayload: any = { ...validData, updated_at: new Date().toISOString() };
      // The app calls this field "status"; the database column is "booking_status".
      if (status) updatePayload.booking_status = status;
      
      // Build dynamic update query
      const setClause = Object.entries(updatePayload)
        .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value}'` : value}`)
        .join(', ');
      
      await db.exec(`UPDATE appointments SET ${setClause} WHERE id = '${id}'`);

      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment ${id} updated`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update failed', { error });
      throw error;
    }
  };

  const deleteAppointment = async (id: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`DELETE FROM appointments WHERE id = '${id}'`);
      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment ${id} deleted`);
    } catch (error) {
      logger.error('[TNR-ERROR] Delete failed', { error });
      throw error;
    }
  };

  const addAppointmentNote = async (appointmentId: string, tag: string, note: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`
        INSERT INTO appointment_notes (appointment_id, tag, note, created_at)
        VALUES ('${appointmentId}', '${tag}', '${note}', '${new Date().toISOString()}')
      `);
    } catch (error) {
      logger.error('[TNR-ERROR] Add appointment note failed', { error });
      throw error;
    }
  };

  const addClientNote = async (clientId: string, appointmentId: string | null, tag: string, note: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`
        INSERT INTO client_notes (client_id, appointment_id, tag, note, created_at, updated_at)
        VALUES ('${clientId}', ${appointmentId ? `'${appointmentId}'` : 'NULL'}, '${tag}', '${note}', '${new Date().toISOString()}', '${new Date().toISOString()}')
      `);
    } catch (error) {
      logger.error('[TNR-ERROR] Add client note failed', { error });
      throw error;
    }
  };

  const acknowledgeMedicalNotes = async (appointmentId: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`
        UPDATE appointments 
        SET medical_notes_acknowledged_at = '${new Date().toISOString()}', updated_at = '${new Date().toISOString()}'
        WHERE id = '${appointmentId}'
      `);
      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Medical notes acknowledgement failed', { error });
      throw error;
    }
  };

  // --- EDITING FEATURES (Client Notes & History) ---

  const updateClientNote = async (noteId: string, note: string, tag?: string) => {
    const db = getLocalDb();

    try {
      const setClause = tag ? `note = '${note}', tag = '${tag}', updated_at = '${new Date().toISOString()}'` : `note = '${note}', updated_at = '${new Date().toISOString()}'`;
      await db.exec(`UPDATE client_notes SET ${setClause} WHERE id = '${noteId}'`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update client note failed', { error });
      throw error;
    }
  };

  const updateAppointmentNote = async (noteId: string, note: string, tag?: string) => {
    const db = getLocalDb();

    try {
      const setClause = tag ? `note = '${note}', tag = '${tag}'` : `note = '${note}'`;
      await db.exec(`UPDATE appointment_notes SET ${setClause} WHERE id = '${noteId}'`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment note failed', { error });
      throw error;
    }
  };

  const addColourToAppointment = async (appointmentId: string, colourId: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`
        INSERT INTO appointment_colours (appointment_id, colour_id)
        VALUES ('${appointmentId}', '${colourId}')
      `);

      // Update appointment timestamp
      await db.exec(`UPDATE appointments SET updated_at = '${new Date().toISOString()}' WHERE id = '${appointmentId}'`);

      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Add colour to appointment failed', { error });
      throw error;
    }
  };

  const updateAppointmentColours = async (appointmentId: string, colours: { id: string; used_as: string }[]) => {
    const db = getLocalDb();

    try {
      // 1. Clear existing colours
      await db.exec(`DELETE FROM appointment_colours WHERE appointment_id = '${appointmentId}'`);

      // 2. Insert new colours
      if (colours.length > 0) {
        const colourValues = colours.map(c => `('${appointmentId}', '${c.id}', '${c.used_as}')`).join(', ');
        await db.exec(`
          INSERT INTO appointment_colours (appointment_id, colour_id, used_as)
          VALUES ${colourValues}
        `);
      }

      // 3. Update appointment timestamp
      await db.exec(`UPDATE appointments SET updated_at = '${new Date().toISOString()}' WHERE id = '${appointmentId}'`);

      await fetchAppointments(); // Refresh to update UI
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment colours failed', { error });
      throw error;
    }
  };

  const updateAppointmentTreatment = async (id: string, data: Partial<AppointmentTreatment>) => {
    const db = getLocalDb();

    try {
      // Sanitize payload for raw SQL
      const payload: any = { ...data };
      if (typeof payload.added_at === 'string') {
        payload.added_at = new Date(payload.added_at);
      }

      // Build dynamic update query
      const setClause = Object.entries(payload)
        .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value}'` : value}`)
        .join(', ');
      
      await db.exec(`UPDATE appointment_treatments SET ${setClause} WHERE id = '${id}'`);
      
      // Fetch appointmentId to recalculate totals
      const result = await db.query(`SELECT appointment_id FROM appointment_treatments WHERE id = '${id}' LIMIT 1`);
      if (result.rows.length > 0) {
        await recalculateAppointmentTotals(db, result.rows[0].appointment_id);
      }
      
      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment treatment failed', { error });
      throw error;
    }
  };

  const deleteClientNote = async (noteId: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`DELETE FROM client_notes WHERE id = '${noteId}'`);
    } catch (error) {
      logger.error('[TNR-ERROR] Delete client note failed', { error });
      throw error;
    }
  };

  const deleteAppointmentNote = async (noteId: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`DELETE FROM appointment_notes WHERE id = '${noteId}'`);
    } catch (error) {
      logger.error('[TNR-ERROR] Delete appointment note failed', { error });
      throw error;
    }
  };

  return {
    createAppointment,
    updateAppointment,
    deleteAppointment,
    addAppointmentNote,
    addClientNote,
    acknowledgeMedicalNotes,
    addTreatmentToAppointment,
    removeTreatmentFromAppointment,
    addColourToAppointment,
    updateClientNote,
    updateAppointmentNote,
    updateAppointmentColours,
    updateAppointmentTreatment,
    deleteClientNote,
    deleteAppointmentNote,
  };
}
