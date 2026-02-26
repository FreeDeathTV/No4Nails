'use client';

import { eq, inArray, and, ne, lt, gt, gte, lte } from 'drizzle-orm';
import { addMinutes, parseISO, startOfDay, endOfDay } from 'date-fns';
import { getDb } from '@/db';
import {
  appointmentNotes,
  appointments,
  clientNotes,
  treatments,
  appointmentTreatments,
  appointmentColours
} from '@/db/schema';
import { useCalendarStore } from '@/stores/calendar-store';
import { logger } from '@/lib/logger'; 
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';

import type { BookingStatus, Appointment, AppointmentTreatment } from '@/lib/types/appointment-types';
import type { AppointmentNote, ClientNote } from '@/lib/types/note-types';

export interface CreateAppointmentInput {
  client_id: string;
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
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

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
      selectedTreatments = await db.select().from(treatments).where(inArray(treatments.id, data.treatment_ids));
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
      await db.insert(appointments).values({
        id: appointmentId,
        client_id: data.client_id || null,
        start_time: start,
        buffer_duration_minutes: effectiveBuffer,
        status: data.status,
        is_personal: data.is_personal ?? false,
        is_all_day: data.is_all_day ?? false,
        personal_title: data.personal_title ?? null,
        notes: data.notes ?? null,
        created_at: new Date(),
        updated_at: new Date(),
      });

      // Create Appointment Treatments
      if (selectedTreatments.length > 0) {
        await db.insert(appointmentTreatments).values(
          selectedTreatments.map(t => ({
            appointment_id: appointmentId,
            treatment_id: t.id,
            name: t.name,
            price: t.price_default,
            duration_minutes: t.service_duration_minutes,
            status: 'scheduled' as const,
          }))
        );
      } else if (data.is_personal) {
        // Create a virtual treatment for personal events to store duration
        await db.insert(appointmentTreatments).values({
            appointment_id: appointmentId,
            treatment_id: null,
            name: data.personal_title || 'Personal Block',
            price: '0',
            duration_minutes: totalDuration,
            status: 'scheduled' as const,
        });
      }

      // Handle Colour (New: Insert into appointmentColours)
      if (data.colour_id) {
        await db.insert(appointmentColours).values({
            appointment_id: appointmentId,
            colour_id: data.colour_id,
            used_as: 'main'
        });
      }
      
      triggerPostWriteSync();
      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment created and state hydrated`);
    } catch (error) {
      logger.error('[TNR-ERROR] Create failed', { error });
      throw error;
    }
  };

  const addTreatmentToAppointment = async (appointmentId: string, treatmentId: string) => {
      const db = await getDb();
      if (!db) throw new Error('Database not initialized');

      try {
          const treatment = await db.query.treatments.findFirst({
              where: eq(treatments.id, treatmentId)
          });
          
          if (!treatment) throw new Error('Treatment not found');

          // Check for conflicts
          const appointment = await db.query.appointments.findFirst({
              where: eq(appointments.id, appointmentId)
          });
          if (!appointment) throw new Error('Appointment not found');
          if (!appointment.start_time) {
              throw new Error('Cannot add treatment to appointment without a start time');
          }

          // Get existing treatments to calculate current duration
          const existingTreatments = await db.select().from(appointmentTreatments).where(eq(appointmentTreatments.appointment_id, appointmentId));
          const currentDuration = existingTreatments.reduce((sum, t) => sum + t.duration_minutes, 0);

          const newDuration = currentDuration + treatment.service_duration_minutes;

          const appointmentStart =
              typeof appointment.start_time === 'string'
                  ? parseISO(appointment.start_time)
                  : appointment.start_time;

          // Fetch candidates for clash detection (Same day)
          const dayStart = startOfDay(appointmentStart);
          const dayEnd = endOfDay(appointmentStart);
          
          const candidates = await db.select().from(appointments).where(
              and(
                  ne(appointments.id, appointmentId),
                  gte(appointments.start_time, dayStart),
                  lte(appointments.start_time, dayEnd)
              )
          );

          // Fetch treatments for candidates to calculate their durations
          const candidateIds = candidates.map(c => c.id);
          let candidateTreatments: any[] = [];
          if (candidateIds.length > 0) {
              candidateTreatments = await db.select().from(appointmentTreatments).where(inArray(appointmentTreatments.appointment_id, candidateIds));
          }
          
          const candidatesWithDetails = candidates.map(c => ({
              ...c,
              treatments: candidateTreatments.filter(t => t.appointment_id === c.id)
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
          await db.insert(appointmentTreatments).values({
              appointment_id: appointmentId,
              treatment_id: treatmentId,
              name: treatment.name,
              price: treatment.price_default,
              duration_minutes: treatment.service_duration_minutes,
              status: 'scheduled',
          });

          // Recalculate totals
          await recalculateAppointmentTotals(db, appointmentId);

          triggerPostWriteSync();
          await fetchAppointments();
      } catch (error) {
          logger.error('[TNR-ERROR] Add treatment failed', { error });
          throw error;
      }
  };

  const removeTreatmentFromAppointment = async (appointmentTreatmentId: string, appointmentId: string) => {
      const db = await getDb();
      if (!db) throw new Error('Database not initialized');

      try {
          await db.delete(appointmentTreatments).where(eq(appointmentTreatments.id, appointmentTreatmentId));
          
          // Recalculate totals
          await recalculateAppointmentTotals(db, appointmentId);

          triggerPostWriteSync();
          await fetchAppointments();
      } catch (error) {
          logger.error('[TNR-ERROR] Remove treatment failed', { error });
          throw error;
      }
  };

  const recalculateAppointmentTotals = async (db: any, appointmentId: string) => {
      // Schema v2.3: Totals are no longer stored in appointments table.
      // We just update the timestamp to trigger any necessary syncs.
      await db.update(appointments).set({
          updated_at: new Date()
      }).where(eq(appointments.id, appointmentId));
  };


  const updateAppointment = async (id: string, data: Partial<Appointment>) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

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
        ...validData 
      } = data as any;

      const updatePayload: any = { ...validData, updated_at: new Date() };
      
      await db.update(appointments)
        .set(updatePayload)
        .where(eq(appointments.id, id));

      triggerPostWriteSync();
      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment ${id} updated`);
    } catch (error) {
      logger.error('[TNR-ERROR] Update failed', { error });
      throw error;
    }
  };

  const deleteAppointment = async (id: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.delete(appointments).where(eq(appointments.id, id));
      triggerPostWriteSync();
      await fetchAppointments();
      logger.info(`[TNR-INFO] Appointment ${id} deleted`);
    } catch (error) {
      logger.error('[TNR-ERROR] Delete failed', { error });
      throw error;
    }
  };

  const addAppointmentNote = async (appointmentId: string, tag: string, note: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.insert(appointmentNotes).values({
        appointment_id: appointmentId,
        tag,
        note,
        created_at: new Date(),
      });
      triggerPostWriteSync();
    } catch (error) {
      logger.error('[TNR-ERROR] Add appointment note failed', { error });
      throw error;
    }
  };

  const addClientNote = async (clientId: string, appointmentId: string | null, tag: string, note: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.insert(clientNotes).values({
        client_id: clientId,
        appointment_id: appointmentId,
        tag,
        note,
        created_at: new Date(),
        updated_at: new Date(),
      });
      triggerPostWriteSync();
    } catch (error) {
      logger.error('[TNR-ERROR] Add client note failed', { error });
      throw error;
    }
  };

  const acknowledgeMedicalNotes = async (appointmentId: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.update(appointments)
        .set({ medical_notes_acknowledged_at: new Date(), updated_at: new Date() })
        .where(eq(appointments.id, appointmentId));
      triggerPostWriteSync();
      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Medical notes acknowledgement failed', { error });
      throw error;
    }
  };

  // --- EDITING FEATURES (Client Notes & History) ---

  const updateClientNote = async (noteId: string, note: string, tag?: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.update(clientNotes)
        .set({ 
          note, 
          ...(tag ? { tag } : {}),
          updated_at: new Date() 
        })
        .where(eq(clientNotes.id, noteId));
      triggerPostWriteSync();
    } catch (error) {
      logger.error('[TNR-ERROR] Update client note failed', { error });
      throw error;
    }
  };

  const updateAppointmentNote = async (noteId: string, note: string, tag?: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      // appointmentNotes doesn't have updated_at in schema, but we should trigger sync
      await db.update(appointmentNotes)
        .set({ 
          note, 
          ...(tag ? { tag } : {})
        })
        .where(eq(appointmentNotes.id, noteId));
      triggerPostWriteSync();
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment note failed', { error });
      throw error;
    }
  };

  const addColourToAppointment = async (appointmentId: string, colourId: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.insert(appointmentColours).values({
        appointment_id: appointmentId,
        colour_id: colourId,
      });

      // Update appointment timestamp
      await db.update(appointments)
        .set({ updated_at: new Date() })
        .where(eq(appointments.id, appointmentId));

      triggerPostWriteSync();
      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Add colour to appointment failed', { error });
      throw error;
    }
  };

  const updateAppointmentColours = async (appointmentId: string, colours: { id: string; used_as: string }[]) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      // 1. Clear existing colours
      await db.delete(appointmentColours).where(eq(appointmentColours.appointment_id, appointmentId));

      // 2. Insert new colours
      if (colours.length > 0) {
        await db.insert(appointmentColours).values(
          colours.map(c => ({
            appointment_id: appointmentId,
            colour_id: c.id,
            used_as: c.used_as as 'main' | 'accent' | 'builder',
          }))
        );
      }

      // 3. Update appointment timestamp
      await db.update(appointments)
        .set({ updated_at: new Date() })
        .where(eq(appointments.id, appointmentId));

      triggerPostWriteSync();
      await fetchAppointments(); // Refresh to update UI
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment colours failed', { error });
      throw error;
    }
  };

  const updateAppointmentTreatment = async (id: string, data: Partial<AppointmentTreatment>) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      // Sanitize payload for Drizzle (convert string dates to Date)
      const payload: any = { ...data };
      if (typeof payload.added_at === 'string') {
        payload.added_at = new Date(payload.added_at);
      }

      await db.update(appointmentTreatments)
        .set(payload)
        .where(eq(appointmentTreatments.id, id));
      
      // Fetch appointmentId to recalculate totals
      const updatedTreatment = await db.select().from(appointmentTreatments).where(eq(appointmentTreatments.id, id)).limit(1);
      if (updatedTreatment.length > 0) {
        await recalculateAppointmentTotals(db, updatedTreatment[0].appointment_id);
      }
      
      triggerPostWriteSync();
      await fetchAppointments();
    } catch (error) {
      logger.error('[TNR-ERROR] Update appointment treatment failed', { error });
      throw error;
    }
  };

  const deleteClientNote = async (noteId: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.delete(clientNotes).where(eq(clientNotes.id, noteId));
      triggerPostWriteSync();
    } catch (error) {
      logger.error('[TNR-ERROR] Delete client note failed', { error });
      throw error;
    }
  };

  const deleteAppointmentNote = async (noteId: string) => {
    const db = await getDb();
    if (!db) throw new Error('Database not initialized');

    try {
      await db.delete(appointmentNotes).where(eq(appointmentNotes.id, noteId));
      triggerPostWriteSync();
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
