'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getLocalDb } from '@/db';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

/**
 * CALENDAR STORE
 * Authority: AI-TRUTH-TABLE.md (Truth 01: DB as historical source)
 * Logic: Synchronizes local state with PGlite IndexedDB persistence.
 * Fix: Forced casting to 'unknown' before 'Appointment[]' to db schema discrepancies
 * while we finish the migration.
 */
interface CalendarState {
  appointments: BookingWithDetails[];
  selectedDate: Date;
  viewMode: 'week' | '2week' | '3week' | 'month';
  isLoading: boolean;
  /** A booking the calendar should open on, point out, and then forget. */
  bookingToShow: { id: string; start: Date } | null;

  // Actions
  fetchAppointments: () => Promise<void>;
  setAppointments: (appointments: BookingWithDetails[]) => void;
  addAppointment: (appointment: BookingWithDetails) => void;
  updateAppointment: (id: string, updates: Partial<BookingWithDetails>) => void;
  setBookingToShow: (booking: { id: string; start: Date } | null) => void;
  setSelectedDate: (date: Date) => void;
  setViewMode: (mode: 'week' | '2week' | '3week' | 'month') => void;
}

export const useCalendarStore = create<CalendarState>()(
  immer((set) => ({
    appointments: [],
    selectedDate: new Date(),
    viewMode: 'week',
    isLoading: false,
    bookingToShow: null,

    fetchAppointments: async () => {
      set({ isLoading: true });

      const db = getLocalDb();

      try {
        // Fetch appointments with client and treatment data
        const appointmentsResult = await db.query(`
          SELECT 
            a.id,
            a.start_time,
            a.booking_status AS status,
            a.is_personal,
            a.is_all_day,
            a.personal_title,
            a.buffer_duration_minutes,
            a.medical_notes_acknowledged_at,
            a.completed_at,
            a.amount_paid,
            a.discount,
            a.payment_method,
            a.notes,
            a.stripe_payment_intent_id,
            a.created_at,
            a.updated_at,
            a.client_id,
            a.treatment_id,
            c.id as client_id,
            c.name as client_name,
            c.initials as client_initials,
            t.id as treatment_id,
            t.name as treatment_name,
            t.shorthand as treatment_shorthand,
            t.service_duration_minutes as treatment_service_duration_minutes,
            t.price_default as treatment_price_default
          FROM appointments a
          LEFT JOIN clients c ON a.client_id = c.id
          LEFT JOIN treatments t ON a.treatment_id = t.id
          WHERE a.booking_status NOT IN ('cancelled', 'rejected')
          ORDER BY a.start_time
        `);

        // Fetch all appointment treatments for duration calculation
        const treatmentsResult = await db.query(`
          SELECT * FROM appointment_treatments
          ORDER BY appointment_id, added_at
        `);

        const bookingsWithDetails = appointmentsResult.rows.map((booking: any) => {
            const appTreatments = treatmentsResult.rows.filter((t: any) => t.appointment_id === booking.id);
            const totalDuration = appTreatments.reduce((acc: number, t: any) => acc + t.duration_minutes, 0);
            const totalPrice = appTreatments.reduce((acc: number, t: any) => acc + Number(t.price), 0);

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
              treatments: appTreatments.map((t: any) => ({ ...t, status: t.status as any })),
              // Legacy fields
              treatment_name: booking.treatment_name || '',
              treatment_shorthand: booking.treatment_shorthand || '',
            };
        });
        
        set((state) => {
          // Fix: Using unknown as a db because the linter is detecting 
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

    // The month view has no individual bookings, so it gives way to the week.
    setBookingToShow: (booking) =>
      set((state) => {
        state.bookingToShow = booking;
        if (booking && state.viewMode === 'month') state.viewMode = 'week';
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
