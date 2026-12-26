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

  // Enhanced client fields from calendar store query
  client_name?: string;
  client_initials?: string;
  client_phone?: string;
  client_notes?: string;
  client_visit_count?: number;
  client_preferred_rebooking_interval_weeks?: number;
  client_portal_enabled?: boolean;
  client_login_passcode_hash?: string;
  client_login_token?: string;
  client_last_login_at?: string;

  // Enhanced treatment fields from calendar store query
  treatment_name?: string;
  treatment_shorthand?: string;
  treatment_service_duration_minutes?: number;
  treatment_price_default?: string;
  treatment_default_rebooking_interval_weeks?: number;
  treatment_colour_ids?: string[];
  treatment_is_active?: boolean;
  treatment_code?: string;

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
}
