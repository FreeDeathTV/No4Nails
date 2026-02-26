import { Appointment, AppointmentTreatment } from '@/lib/types/appointment-types'; 
import { Client } from '@/lib/types/client-types';
import { Treatment } from '@/lib/types/treatment-types';
/**
 * Authority: ADR-012 & ADR-011
 * Extended Appointment type including relational data for the Booking Card.
 */
export interface BookingWithDetails extends Appointment {
  client?: Client;
  /** @deprecated Use treatments array */
  treatment?: Treatment;
  treatments: AppointmentTreatment[];

  // Computed properties (not in DB, but provided by Store)
  /** @deprecated Computed from treatments */
  total_duration_minutes?: number;
  /** @deprecated Computed from treatments */
  total_price?: number | string;
  /** @deprecated Computed from treatments */
  service_duration_minutes?: number;
  /** @deprecated Computed from start_time + duration + buffer */
  end_time?: Date | string;
  
  // Legacy UI fields
  treatment_name?: string;
  treatment_shorthand?: string;
}