import { addMinutes, isBefore, startOfDay, setHours, setMinutes } from 'date-fns';
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';
import type { SchedulableAppointment } from '@/lib/types/appointment-types';
import type { Treatment } from '@/lib/types/treatment-types';
import type { Settings } from '@/lib/types/settings-types';

/**
 * Authority: Master Alignment Protocol (v2.0) 
 * Logic: ADR 012 (Smart Buffer)  & ADR 013 (Display Gatekeeping) 
 * Fix: Uses snake_case , Named Exports[cite: 4], and returns Date[] for UI formatting.
 */
export function generateSlotsForDay(
  day: Date,
  treatment: Treatment,
  appointments: SchedulableAppointment[],
  settings: Settings,
  buffer_override?: number // [cite: 9, 17]
): Date[] {
  const slots: Date[] = [];

  // 1. Opening / closing logic using absolute @/ types 
  const [openH, openM] = (settings.opening_time || '09:00').split(':').map(Number);
  const [closeH, closeM] = (settings.closing_time || '17:00').split(':').map(Number);

  const cursor = setMinutes(setHours(startOfDay(day), openH), openM);
  const endLimit = setMinutes(setHours(startOfDay(day), closeH), closeM);

  // 2. Smart Buffer: Duration = Service + Buffer 
  const buffer = buffer_override ?? settings.default_buffer ?? 0;
  const total_duration = treatment.service_duration_minutes + buffer;

  while (isBefore(addMinutes(cursor, total_duration), addMinutes(endLimit, 1))) {
    const slotStart = new Date(cursor);

    const clash = isSlotClashing(slotStart, treatment.service_duration_minutes, buffer, appointments);

    if (!clash) {
      slots.push(slotStart); // Return Date object, NOT string 
    }

    cursor.setMinutes(cursor.getMinutes() + 15); // 15m granularity
  }

  return slots;
}
