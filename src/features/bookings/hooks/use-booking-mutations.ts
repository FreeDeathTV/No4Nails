'use client';

import { addDays, addMinutes, parseISO } from 'date-fns';
import { getLocalDb } from '@/db';
import { useCalendarStore } from '@/stores/calendar-store';
import { logger } from '@/lib/logger'; 
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';

import { useClientStore } from '@/stores/client-store';
import type { BookingStatus, Appointment, AppointmentTreatment, PaymentMethod } from '@/lib/types/appointment-types';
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
  /** The tech has chosen to double book. Clients can otherwise never overlap. */
  allow_clash?: boolean;
  /** The client's request, when they booked online (ADR-029). */
  online_request_id?: string;
  /** The visit this one takes the place of. It is cancelled once this is saved. */
  moved_from_id?: string;
}

const escapeSql = (text: string) => text.replace(/'/g, "''");

/** Asks the database, not the screen, so a stale calendar can't let a double booking through. */
async function isTimeTaken(start: Date, serviceMinutes: number, bufferMinutes: number, ignoreId?: string) {
  const { rows } = await getLocalDb().query(
    `SELECT a.id, a.start_time, a.buffer_duration_minutes, a.is_personal, a.is_all_day,
            COALESCE(SUM(t.duration_minutes), 0)::int AS duration_minutes
     FROM appointments a
     LEFT JOIN appointment_treatments t ON t.appointment_id = a.id
     WHERE a.booking_status NOT IN ('cancelled', 'rejected') AND a.start_time BETWEEN $1 AND $2
     GROUP BY a.id`,
    [addDays(start, -1).toISOString(), addDays(start, 1).toISOString()]
  );
  const others = rows
    .filter((row) => row.id !== ignoreId)
    .map((row) => ({ ...row, treatments: [{ duration_minutes: row.duration_minutes }] }));
  return isSlotClashing(start, serviceMinutes, bufferMinutes, others);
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

    
    const appointmentId = crypto.randomUUID();

    try {
      if (start && !data.is_personal && !data.allow_clash && (await isTimeTaken(start, totalDuration, effectiveBuffer, data.moved_from_id))) {
        throw new Error('That time is already taken. Pick a free time, or tick “Double book anyway”.');
      }

      // Create Appointment
      const appointmentSql = `
        INSERT INTO appointments (id, client_id, start_time, buffer_duration_minutes, booking_status, is_personal, is_all_day, personal_title, notes, online_request_id, created_at, updated_at)
        VALUES ('${appointmentId}', ${data.client_id ? `'${data.client_id}'` : 'NULL'}, ${start ? `'${start.toISOString()}'` : 'NULL'}, ${effectiveBuffer}, '${data.status}', ${data.is_personal ?? false}, ${data.is_all_day ?? false}, ${data.personal_title ? `'${escapeSql(data.personal_title)}'` : 'NULL'}, ${data.notes ? `'${escapeSql(data.notes)}'` : 'NULL'}, ${data.online_request_id ? `'${escapeSql(data.online_request_id)}'` : 'NULL'}, '${new Date().toISOString()}', '${new Date().toISOString()}')
      `;
      await db.exec(appointmentSql);

      // Create Appointment Treatments
      if (selectedTreatments.length > 0) {
        const treatmentValues = selectedTreatments.map(t => 
          `('${appointmentId}', '${t.id}', '${escapeSql(t.name)}', '${t.price_default}', ${t.service_duration_minutes}, 'scheduled')`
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
          VALUES ('${appointmentId}', NULL, ${data.personal_title ? `'${escapeSql(data.personal_title)}'` : "'Personal Block'"}, '0', ${totalDuration}, 'scheduled')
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
      
      if (data.moved_from_id) {
        await db.query(`UPDATE appointments SET booking_status = 'cancelled', updated_at = now() WHERE id = $1`, [
          data.moved_from_id,
        ]);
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

          if (await isTimeTaken(appointmentStart, newDuration, appointment.buffer_duration_minutes, appointmentId)) {
              throw new Error('That would run into the next booking, so it was not added.');
          }

          // Insert into appointment_treatments
          await db.exec(`
            INSERT INTO appointment_treatments (appointment_id, treatment_id, name, price, duration_minutes, status)
            VALUES ('${appointmentId}', '${treatmentId}', '${escapeSql(treatment.name)}', '${treatment.price_default}', ${treatment.service_duration_minutes}, 'scheduled')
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
        .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value}`)
        .join(', ');
      
      await db.exec(`UPDATE appointments SET ${setClause} WHERE id = '${id}'`);

      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment ${id} updated`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update failed', { error });
      throw error;
    }
  };

  /** Saves the new time. The caller refreshes the calendar when it has finished with the booking on screen. */
  const moveAppointment = async (id: string, start: Date, allowClash = false) => {
    const { rows } = await getLocalDb().query(
      `SELECT a.buffer_duration_minutes AS buffer, COALESCE(SUM(t.duration_minutes), 0)::int AS minutes
       FROM appointments a LEFT JOIN appointment_treatments t ON t.appointment_id = a.id
       WHERE a.id = $1 GROUP BY a.id`,
      [id]
    );
    if (!rows[0]) throw new Error('This booking no longer exists.');
    if (!allowClash && (await isTimeTaken(start, rows[0].minutes, rows[0].buffer, id))) {
      throw new Error('That time has just been taken. Pick another.');
    }
    await getLocalDb().query('UPDATE appointments SET start_time = $2, updated_at = now() WHERE id = $1', [id, start.toISOString()]);
  };

  /** Records that a visit was paid for, or undoes it when `payment` is null (ADR-028). */
  const setCheckout = async (
    id: string,
    payment: { amount_paid: number; discount: number; payment_method: PaymentMethod } | null
  ) => {
    try {
      await getLocalDb().transaction(async (tx) => {
        await tx.query(
          `UPDATE appointments
           SET completed_at = $2, amount_paid = $3, discount = $4, payment_method = $5, updated_at = now()
               ${payment ? ", booking_status = 'confirmed'" : ''}
           WHERE id = $1`,
          [
            id,
            payment ? new Date().toISOString() : null,
            payment?.amount_paid ?? null,
            payment?.discount ?? null,
            payment?.payment_method ?? null,
          ]
        );
        await tx.query('UPDATE appointment_treatments SET status = $2 WHERE appointment_id = $1', [
          id,
          payment ? 'completed' : 'scheduled',
        ]);
        await tx.query(
          `UPDATE clients
           SET visit_count = (SELECT COUNT(*) FROM appointments WHERE client_id = clients.id AND completed_at IS NOT NULL)
           WHERE id = (SELECT client_id FROM appointments WHERE id = $1)`,
          [id]
        );
      });
      await Promise.all([fetchAppointments(), useClientStore.getState().fetchClients()]);
    } catch (error) {
      logger.error('[TNR-ERROR] Checkout failed', { error });
      throw error;
    }
  };

  const addAppointmentNote = async (appointmentId: string, tag: string, note: string) => {
    const db = getLocalDb();

    try {
      await db.exec(`
        INSERT INTO appointment_notes (appointment_id, tag, note, created_at)
        VALUES ('${appointmentId}', '${tag}', '${escapeSql(note)}', '${new Date().toISOString()}')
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
        VALUES ('${clientId}', ${appointmentId ? `'${appointmentId}'` : 'NULL'}, '${tag}', '${escapeSql(note)}', '${new Date().toISOString()}', '${new Date().toISOString()}')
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
      const setClause = tag ? `note = '${escapeSql(note)}', tag = '${tag}', updated_at = '${new Date().toISOString()}'` : `note = '${escapeSql(note)}', updated_at = '${new Date().toISOString()}'`;
      await db.exec(`UPDATE client_notes SET ${setClause} WHERE id = '${noteId}'`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update client note failed', { error });
      throw error;
    }
  };

  const updateAppointmentNote = async (noteId: string, note: string, tag?: string) => {
    const db = getLocalDb();

    try {
      const setClause = tag ? `note = '${escapeSql(note)}', tag = '${tag}'` : `note = '${escapeSql(note)}'`;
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

      // Making a visit longer must not run it into the next one.
      if (payload.duration_minutes != null) {
        const { rows } = await db.query(
          `SELECT a.id, a.start_time, a.buffer_duration_minutes AS buffer, a.booking_status AS status,
                  SUM(t.duration_minutes)::int AS total,
                  (SELECT duration_minutes FROM appointment_treatments WHERE id = $1) AS before
           FROM appointments a JOIN appointment_treatments t ON t.appointment_id = a.id
           WHERE a.id = (SELECT appointment_id FROM appointment_treatments WHERE id = $1) GROUP BY a.id`,
          [id]
        );
        const visit = rows[0];
        const extra = visit ? Number(payload.duration_minutes) - visit.before : 0;
        const start = visit?.start_time ? new Date(visit.start_time) : null;
        const isStillToCome = start && addMinutes(start, visit.total) > new Date() && visit.status !== 'cancelled';
        if (extra > 0 && isStillToCome && (await isTimeTaken(start, visit.total + extra, visit.buffer, visit.id))) {
          throw new Error('That would run into the next booking, so the length wasn’t changed.');
        }
      }

      // Build dynamic update query
      const setClause = Object.entries(payload)
        .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value}`)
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
    moveAppointment,
    setCheckout,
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
