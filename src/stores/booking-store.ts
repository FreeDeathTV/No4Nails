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

    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.error('Database bridge not available');
      set({ isLoading: false });
      return;
    }

    try {
      // Fetch appointments with client data
      const appointmentsResult = await bridge.query(`
        SELECT 
          a.id,
          a.start_time,
          a.booking_status,
          a.is_personal,
          a.personal_title,
          a.buffer_duration_minutes,
          a.client_id,
          a.treatment_id,
          a.notes,
          a.stripe_payment_intent_id,
          a.medical_notes_acknowledged_at,
          a.created_at,
          a.updated_at,
          c.id as client_id,
          c.name as client_name,
          c.initials as client_initials,
          c.phone as client_phone,
          c.notes as client_notes,
          c.visit_count as client_visit_count,
          c.preferred_rebooking_interval_weeks as client_preferred_rebooking_interval_weeks,
          c.portal_enabled as client_portal_enabled,
          c.login_passcode_hash as client_login_passcode_hash,
          c.login_token as client_login_token,
          c.last_login_at as client_last_login_at
        FROM appointments a
        LEFT JOIN clients c ON a.client_id = c.id
        ORDER BY a.start_time
      `);

      // Fetch all treatments for appointments
      const treatmentsResult = await bridge.query(`
        SELECT * FROM appointment_treatments
        ORDER BY appointment_id, added_at
      `);

      const bookingsWithTreatments = appointmentsResult.rows.map((booking: any) => {
        const treatments = treatmentsResult.rows.filter((t: any) => t.appointment_id === booking.id);
        
        // Calculate totals dynamically (Schema v2.3 compat)
        const totalDuration = treatments.reduce((acc: number, t: any) => acc + t.duration_minutes, 0);
        const totalPrice = treatments.reduce((acc: number, t: any) => acc + Number(t.price), 0);
        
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
          treatments: treatments.map((t: any) => ({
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
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) return;

    try {
      // Get all records before deletion for mutation tracking
      const notesResult = await bridge.query('SELECT * FROM appointment_notes');
      const treatmentsResult = await bridge.query('SELECT * FROM appointment_treatments');
      const appointmentsResult = await bridge.query('SELECT * FROM appointments');

      // Record mutations for all deletions
      for (const note of notesResult.rows) {
        await recordMutation({
          operation: 'delete',
          table: 'appointment_notes',
          recordId: note.id,
          oldValues: note,
          newValues: null,
          checksum: await generateChecksum(null),
        });
      }

      for (const treatment of treatmentsResult.rows) {
        await recordMutation({
          operation: 'delete',
          table: 'appointment_treatments',
          recordId: treatment.id,
          oldValues: treatment,
          newValues: null,
          checksum: await generateChecksum(null),
        });
      }

      for (const appointment of appointmentsResult.rows) {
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
      await bridge.exec('DELETE FROM appointment_notes');
      await bridge.exec('DELETE FROM appointment_treatments');
      await bridge.exec('DELETE FROM appointments');

      set({ bookings: [] });
      logger.info("PGlite: All bookings deleted.");
    } catch (error) {
      logger.error("Failed to clear bookings from DB", { error });
      throw error;
    }
  },
}));
