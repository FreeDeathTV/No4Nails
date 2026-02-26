'use client';

import { create } from 'zustand';
import { getDb } from '@/db';
import { appointments as appointmentsSchema, clients as clientsSchema, treatments as treatmentsSchema, appointmentTreatments as appointmentTreatmentsSchema, appointmentNotes as appointmentNotesSchema } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';

import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

interface BookingStore {
  bookings: BookingWithDetails[];
  isLoading: boolean;
  fetchBookings: () => Promise<void>;
  clearBookings: () => Promise<void>;
}

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-012
 * Logic: Handles hydration of bookings with relational client/treatment data.
 * Fix: Aligned with snake_case database schema.
 */
export const useBookingStore = create<BookingStore>((set) => ({
  bookings: [],
  isLoading: false,

  fetchBookings: async () => {
    set({ isLoading: true });

    const db = await getDb();
    if (!db) {
      set({ isLoading: false });
      return;
    }

    try {
      // We use the exact column names from the schema to avoid 'Property does not exist' errors
      const result = await db
        .select({
          id: appointmentsSchema.id,
          start_time: appointmentsSchema.start_time,
          status: appointmentsSchema.status,
          is_personal: appointmentsSchema.is_personal,
          personal_title: appointmentsSchema.personal_title,
          buffer_duration_minutes: appointmentsSchema.buffer_duration_minutes,
          client_id: appointmentsSchema.client_id,
          treatment_id: appointmentsSchema.treatment_id, // Deprecated but exists
          notes: appointmentsSchema.notes,
          stripe_payment_intent_id: appointmentsSchema.stripe_payment_intent_id,
          medical_notes_acknowledged_at: appointmentsSchema.medical_notes_acknowledged_at,
          created_at: appointmentsSchema.created_at,
          updated_at: appointmentsSchema.updated_at,
          client: {
            id: clientsSchema.id,
            name: clientsSchema.name,
            initials: clientsSchema.initials,
          },
        })
        .from(appointmentsSchema)
        .leftJoin(clientsSchema, eq(appointmentsSchema.client_id, clientsSchema.id));

      // Fetch all treatments for appointments
      // In a real app with pagination, we would filter by IDs. Here we fetch all (local DB).
      const treatmentsResult = await db.select().from(appointmentTreatmentsSchema);

      const bookingsWithTreatments = result.map(booking => {
        const treatments = treatmentsResult.filter(t => t.appointment_id === booking.id);
        
        // Calculate totals dynamically (Schema v2.3 compat)
        const totalDuration = treatments.reduce((acc, t) => acc + t.duration_minutes, 0);
        const totalPrice = treatments.reduce((acc, t) => acc + Number(t.price), 0);
        
        // Calculate end_time: start + duration + buffer
        const startTime: Date = booking.start_time
          ? new Date(booking.start_time as Date | string)
          : new Date();
        const endTime = new Date(startTime.getTime() + (totalDuration + booking.buffer_duration_minutes) * 60000);

        return {
          ...booking,
          start_time: startTime,
          end_time: endTime,
          total_duration_minutes: totalDuration,
          total_price: totalPrice,
          treatments: treatments.map(t => ({
             ...t,
             status: t.status as any // Cast string to enum if needed
          })),
        };
      });

      set({ 
        bookings: bookingsWithTreatments as BookingWithDetails[], 
        isLoading: false 
      });
    } catch (error) {
      logger.error('Booking Domain Store Fetch Error:', { error });
      set({ isLoading: false });
    }
  },

  clearBookings: async () => {
    const db = await getDb();
    if (!db) return;

    try {
      // Get all records before deletion for mutation tracking
      const notesToDelete = await db.select().from(appointmentNotesSchema);
      const treatmentsToDelete = await db.select().from(appointmentTreatmentsSchema);
      const appointmentsToDelete = await db.select().from(appointmentsSchema);

      // Record mutations for all deletions
      for (const note of notesToDelete) {
        await recordMutation({
          operation: 'delete',
          table: 'appointment_notes',
          recordId: note.id,
          oldValues: note,
          newValues: null,
          checksum: await generateChecksum(null),
        });
      }

      for (const treatment of treatmentsToDelete) {
        await recordMutation({
          operation: 'delete',
          table: 'appointment_treatments',
          recordId: treatment.id,
          oldValues: treatment,
          newValues: null,
          checksum: await generateChecksum(null),
        });
      }

      for (const appointment of appointmentsToDelete) {
        await recordMutation({
          operation: 'delete',
          table: 'appointments',
          recordId: appointment.id,
          oldValues: appointment,
          newValues: null,
          checksum: await generateChecksum(null),
        });
      }

      // Perform deletions
      await db.delete(appointmentNotesSchema).execute();
      await db.delete(appointmentTreatmentsSchema).execute();
      await db.delete(appointmentsSchema).execute();

      set({ bookings: [] });
      logger.info("PGlite: All bookings deleted.");
    } catch (error) {
      logger.error("Failed to clear bookings from DB", { error });
      throw error;
    }
  },
}));
