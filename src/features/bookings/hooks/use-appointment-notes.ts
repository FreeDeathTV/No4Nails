'use client';

import { useEffect, useState } from 'react';
import { getLocalDb } from '@/db';
import { logger } from '@/lib/logger';
import type { AppointmentNote } from '@/lib/types/note-types';

interface AppointmentNotesState {
  notes: AppointmentNote[];
  isLoading: boolean;
  refetch: () => Promise<void>;
}

export function useAppointmentNotes(appointmentId?: string | null): AppointmentNotesState {
  const [notes, setNotes] = useState<AppointmentNote[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const load = async () => {
    if (!appointmentId) {
      setNotes([]);
      return;
    }

    setIsLoading(true);
    
    const db = getLocalDb();

    try {
      const result = await db.query(`
        SELECT * FROM appointment_notes 
        WHERE appointment_id = '${appointmentId}'
        ORDER BY created_at DESC
      `);

      setNotes(result.rows as AppointmentNote[]);
    } catch (error) {
      logger.error('Appointment notes fetch error', { error });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!appointmentId) {
      setNotes([]);
      return;
    }

    let isActive = true;

    const guardedLoad = async () => {
      setIsLoading(true);
      
      const db = getLocalDb();

      try {
        const result = await db.query(`
          SELECT * FROM appointment_notes 
          WHERE appointment_id = '${appointmentId}'
          ORDER BY created_at DESC
        `);

        if (isActive) setNotes(result.rows as AppointmentNote[]);
      } catch (error) {
        logger.error('Appointment notes fetch error', { error });
      } finally {
        if (isActive) setIsLoading(false);
      }
    };

    guardedLoad();

    return () => {
      isActive = false;
    };
  }, [appointmentId]);

  return { notes, isLoading, refetch: load };
}
