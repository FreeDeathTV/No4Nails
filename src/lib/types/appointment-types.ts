import { z } from 'zod';

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-011, ADR-012
 * Role: Core appointment and booking types.
 * Note: Uses snake_case for properties to align with PGlite schema.
 */

export type BookingStatus = 
  | 'draft' 
  | 'deposit_paid' 
  | 'confirmed' 
  | 'rejected' 
  | 'cancelled';

export type PaymentMethod = 'cash' | 'card' | 'bank' | 'other';

export interface AppointmentTreatment {
  id: string;
  appointment_id: string;
  treatment_id: string | null;
  name: string;
  price: string;
  duration_minutes: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
  added_at: Date | string;
}

export interface Appointment {
  id: string;
  client_id: string | null; // Nullable for personal events
  
  /** @deprecated Replaced by appointment_treatments table, kept for backward compatibility */
  treatment_id?: string | null; // Nullable for personal events
  
  // Time Storage: Matches ADR-013 (24h logic)
  start_time: Date | string | null;
  
  buffer_duration_minutes: number;
  
  status: BookingStatus;
  
  // Privacy & Personal Mode Logic
  is_personal: boolean;
  is_all_day?: boolean;
  personal_title: string | null;
  
  // Stripe Integration (Roadmap Phase 7)
  stripe_payment_intent_id: string | null;
  medical_notes_acknowledged_at?: Date | string | null;

  // Checkout (ADR-028). Money is in pence.
  completed_at?: Date | string | null;
  amount_paid?: number | null;
  discount?: number | null;
  payment_method?: PaymentMethod | null;
  
  notes: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

/**
 * Used for the 'Initials + Shorthand' rendering 
 * in the WeekView component and appointment cards.
 */
export interface AppointmentWithDetails extends Appointment {
  client_name: string;
  client_initials: string;
  /** @deprecated Use treatments array */
  treatment_name: string;
  /** @deprecated Use treatments array */
  treatment_shorthand: string;
  treatments: AppointmentTreatment[];
}

/**
 * Minimal interface required for scheduling calculations (Clash Detection, Availability).
 * Decouples logic from full Appointment/Booking types.
 */
export interface SchedulableAppointment {
  start_time: Date | string | null;
  buffer_duration_minutes: number;
  treatments: { duration_minutes: number }[];
  status?: string;
  is_personal?: boolean;
  is_all_day?: boolean;
}

/**
 * Calendar UI Representation
 * start/end are Date objects for local processing
 */
export interface CalendarSlot {
  start: Date;
  end: Date;
  is_booked: boolean;
  is_personal: boolean;
  appointment?: AppointmentWithDetails;
}
