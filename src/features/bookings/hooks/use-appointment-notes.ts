'use client';

import { useEffect, useState } from 'react';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { appointmentNotes } from '@/db/schema';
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
    const db = await getDb();
    if (!db) {
      setIsLoading(false);
      return;
    }

    try {
      const rows = await db
        .select()
        .from(appointmentNotes)
        .where(eq(appointmentNotes.appointment_id, appointmentId))
        .orderBy(desc(appointmentNotes.created_at));

      setNotes(rows as AppointmentNote[]);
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
      const db = await getDb();
      if (!db) {
        setIsLoading(false);
        return;
      }

      try {
        const rows = await db
          .select()
          .from(appointmentNotes)
          .where(eq(appointmentNotes.appointment_id, appointmentId))
          .orderBy(desc(appointmentNotes.created_at));

        if (isActive) setNotes(rows as AppointmentNote[]);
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
