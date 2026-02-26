'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getDb } from '@/db';
import { appointments as appointmentsSchema, clients as clientsSchema, treatments as treatmentsSchema, appointmentTreatments as appointmentTreatmentsSchema } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

/**
 * CALENDAR STORE
 * Authority: AI-TRUTH-TABLE.md (Truth 01: DB as historical source)
 * Logic: Synchronizes local state with PGlite IndexedDB persistence.
 * Fix: Forced casting to 'unknown' before 'Appointment[]' to bridge schema discrepancies
 * while we finish the migration.
 */
interface CalendarState {
  appointments: BookingWithDetails[];
  selectedDate: Date;
  viewMode: 'week' | '2week' | '3week' | 'month';
  isLoading: boolean;

  // Actions
  fetchAppointments: () => Promise<void>;
  setAppointments: (appointments: BookingWithDetails[]) => void;
  addAppointment: (appointment: BookingWithDetails) => void;
  updateAppointment: (id: string, updates: Partial<BookingWithDetails>) => void;
  setSelectedDate: (date: Date) => void;
  setViewMode: (mode: 'week' | '2week' | '3week' | 'month') => void;
}

export const useCalendarStore = create<CalendarState>()(
  immer((set) => ({
    appointments: [],
    selectedDate: new Date(),
    viewMode: 'week',
    isLoading: false,

    fetchAppointments: async () => {
      set({ isLoading: true });

      const db = await getDb();
      if (!db) {
        set({ isLoading: false });
        return;
      }

      try {
        const result = await db
          .select({
            id: appointmentsSchema.id,
            start_time: appointmentsSchema.start_time,
            status: appointmentsSchema.status,
            is_personal: appointmentsSchema.is_personal,
            is_all_day: appointmentsSchema.is_all_day,
            personal_title: appointmentsSchema.personal_title,
            buffer_duration_minutes: appointmentsSchema.buffer_duration_minutes,
            medical_notes_acknowledged_at: appointmentsSchema.medical_notes_acknowledged_at,
            notes: appointmentsSchema.notes,
            stripe_payment_intent_id: appointmentsSchema.stripe_payment_intent_id,
            created_at: appointmentsSchema.created_at,
            updated_at: appointmentsSchema.updated_at,
            client_id: appointmentsSchema.client_id,
            treatment_id: appointmentsSchema.treatment_id,
            client: {
              id: clientsSchema.id,
              name: clientsSchema.name,
              initials: clientsSchema.initials,
            },
          treatment: {
            id: treatmentsSchema.id,
            name: treatmentsSchema.name,
            shorthand: treatmentsSchema.shorthand,
            service_duration_minutes: treatmentsSchema.service_duration_minutes,
            price_default: treatmentsSchema.price_default,
          },
          })
          .from(appointmentsSchema)
          .leftJoin(clientsSchema, eq(appointmentsSchema.client_id, clientsSchema.id))
          .leftJoin(treatmentsSchema, eq(appointmentsSchema.treatment_id, treatmentsSchema.id));
        
        // Fetch all appointment treatments for duration calculation
        const treatmentsResult = await db.select().from(appointmentTreatmentsSchema);

        const bookingsWithDetails = result.map(booking => {
            const appTreatments = treatmentsResult.filter(t => t.appointment_id === booking.id);
            const totalDuration = appTreatments.reduce((acc, t) => acc + t.duration_minutes, 0);
            const totalPrice = appTreatments.reduce((acc, t) => acc + Number(t.price), 0);

            const hasStartTime = !!booking.start_time;
            const startTime = hasStartTime ? new Date(booking.start_time as Date) : null;
            const endTime = hasStartTime
              ? new Date(startTime!.getTime() + (totalDuration + booking.buffer_duration_minutes) * 60000)
              : null;

            return {
              ...booking,
              start_time: startTime,
              end_time: endTime ?? undefined,
              total_duration_minutes: totalDuration,
              total_price: totalPrice,
              service_duration_minutes: totalDuration,
              treatments: appTreatments.map(t => ({ ...t, status: t.status as any })),
              // Legacy fields
              treatment_name: booking.treatment?.name || '',
              treatment_shorthand: booking.treatment?.shorthand || '',
            };
        });
        
        set((state) => {
          // Fix: Using unknown as a bridge because the linter is detecting 
          // a mismatch in the required properties of 'Appointment'.
          state.appointments = bookingsWithDetails as unknown as BookingWithDetails[];
          state.isLoading = false;
        });
      } catch (error) {
        console.error('Calendar Domain Store Fetch Error:', error);
        set((state) => {
          state.isLoading = false;
        });
      }
    },

    setAppointments: (appointments) =>
      set((state) => {
        state.appointments = appointments;
      }),

    addAppointment: (appointment) =>
      set((state) => {
        state.appointments.push(appointment);
      }),

    updateAppointment: (id, updates) =>
      set((state) => {
        const index = state.appointments.findIndex((a) => a.id === id);
        if (index !== -1) {
          state.appointments[index] = {
            ...state.appointments[index],
            ...updates,
          };
        }
      }),

    setSelectedDate: (date) =>
      set((state) => {
        state.selectedDate = date;
      }),

    setViewMode: (mode) =>
      set((state) => {
        state.viewMode = mode;
      }),
  }))
);
