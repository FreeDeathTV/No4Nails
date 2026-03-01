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
    
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.error('Database bridge not available');
      setIsLoading(false);
      return;
    }

    try {
      const result = await bridge.query(`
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
      
      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        console.error('Database bridge not available');
        setIsLoading(false);
        return;
      }

      try {
        const result = await bridge.query(`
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
