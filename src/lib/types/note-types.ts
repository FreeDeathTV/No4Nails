export interface ClientNote {
  id: string;
  client_id: string;
  appointment_id: string | null;
  tag: string;
  note: string;
  created_at: Date | string;
  updated_at: Date | string;
  treatment_name?: string | null;
  appointment_start_time?: Date | string | null;
}

export interface AppointmentNote {
  id: string;
  appointment_id: string;
  tag: string;
  note: string;
  created_at: Date | string;
}
