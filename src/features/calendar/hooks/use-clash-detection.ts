import { useMemo } from 'react';
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';
import { useCalendarStore } from '@/stores/calendar-store';

interface ClashCheckParams {
  startTime: Date | null;
  serviceDuration: number;
  bufferDuration: number;
  excludeAppointmentId?: string; // Important for editing existing appointments
}

/**
 * HOOK: useClashDetection
 * Provides real-time validation against the local PGlite/Store state.
 * Authority: ADR-012, ADR-003
 */
export function useClashDetection() {
  // Get existing appointments from our domain store
  const { appointments } = useCalendarStore();

  const checkClash = ({
    startTime,
    serviceDuration,
    bufferDuration,
    excludeAppointmentId,
  }: ClashCheckParams): boolean => {
    if (!startTime) return false;

    // Filter out the appointment we are currently editing (if any)
    const otherAppointments = excludeAppointmentId
      ? appointments.filter((apt) => apt.id !== excludeAppointmentId)
      : appointments;

    return isSlotClashing(
      startTime,
      serviceDuration,
      bufferDuration,
      otherAppointments
    );
  };

  return { checkClash };
}