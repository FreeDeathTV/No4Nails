import { addMinutes, areIntervalsOverlapping } from 'date-fns';
import type { SchedulableAppointment } from '@/lib/types/appointment-types';

interface Interval {
  start: Date;
  end: Date;
}

/**
 * Calculates the full occupied interval for an appointment.
 * Authority: ADR-012 (Smart Buffer: Service + Buffer)
 */
export function getAppointmentInterval(
  startTime: Date,
  serviceDuration: number,
  bufferDuration: number
): Interval {
  const totalDuration = serviceDuration + bufferDuration;
  return {
    start: startTime,
    end: addMinutes(startTime, totalDuration),
  };
}

/**
 * Checks if a new requested slot overlaps with any existing appointments.
 * Logic: Includes 'confirmed', 'deposit_paid', 'draft', and 'isPersonal' blocks.
 * Authority: ADR-003, ADR-011, ADR-012
 */
export function isSlotClashing(
  newStart: Date,
  newServiceDuration: number,
  newBufferDuration: number,
  existingAppointments: SchedulableAppointment[]
): boolean {
  const newInterval = getAppointmentInterval(newStart, newServiceDuration, newBufferDuration);

  return existingAppointments.some((apt) => {
    // 1. Filter out terminal states that don't occupy time on the calendar
    if (apt.status === 'cancelled' || apt.status === 'rejected') {
      return false;
    }

    // 2. Skip personal all-day entries (non-blocking per ADR-022)
    if (apt.is_personal && apt.is_all_day) {
      return false;
    }

    // 3. Skip appointments that do not have a concrete start time
    if (!apt.start_time) {
      return false;
    }

    // 4. Handle DB format (string or Date) - Fixed to start_time
    const existingStart = typeof apt.start_time === 'string' 
      ? new Date(apt.start_time) 
      : apt.start_time;

    // Calculate duration from treatments
    const totalDuration = apt.treatments.reduce((sum, t) => sum + t.duration_minutes, 0);

    // 5. Construct the interval for the existing appointment using Smart Buffer
    const existingInterval = getAppointmentInterval(
      existingStart,
      totalDuration,
      apt.buffer_duration_minutes
    );

    /**
     * areIntervalsOverlapping logic:
     * inclusive: false ensures that if Appt A ends at 2:00 PM 
     * and Appt B starts at 2:00 PM, they do NOT clash.
     */
    return areIntervalsOverlapping(newInterval, existingInterval, {
      inclusive: false,
    });
  });
}
