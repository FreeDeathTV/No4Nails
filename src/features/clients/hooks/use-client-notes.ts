'use client';

import { useEffect, useState } from 'react';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { appointments, clientNotes, treatments } from '@/db/schema';
import { logger } from '@/lib/logger';
import type { ClientNote } from '@/lib/types/note-types';

interface ClientNotesState {
  notes: ClientNote[];
  isLoading: boolean;
  refetch: () => Promise<void>;
}

export function useClientNotes(clientId?: string | null): ClientNotesState {
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const load = async () => {
    if (!clientId) {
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
        .select({
          id: clientNotes.id,
          client_id: clientNotes.client_id,
          appointment_id: clientNotes.appointment_id,
          tag: clientNotes.tag,
          note: clientNotes.note,
          created_at: clientNotes.created_at,
          updated_at: clientNotes.updated_at,
          appointment_start_time: appointments.start_time,
          treatment_name: treatments.name,
        })
        .from(clientNotes)
        .leftJoin(appointments, eq(clientNotes.appointment_id, appointments.id))
        .leftJoin(treatments, eq(appointments.treatment_id, treatments.id))
        .where(eq(clientNotes.client_id, clientId))
        .orderBy(desc(clientNotes.created_at));

      setNotes(rows as ClientNote[]);
    } catch (error) {
      logger.error('Client notes fetch error', { error });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!clientId) {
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
          .select({
            id: clientNotes.id,
            client_id: clientNotes.client_id,
            appointment_id: clientNotes.appointment_id,
            tag: clientNotes.tag,
            note: clientNotes.note,
            created_at: clientNotes.created_at,
            updated_at: clientNotes.updated_at,
            appointment_start_time: appointments.start_time,
            treatment_name: treatments.name,
          })
          .from(clientNotes)
          .leftJoin(appointments, eq(clientNotes.appointment_id, appointments.id))
          .leftJoin(treatments, eq(appointments.treatment_id, treatments.id))
          .where(eq(clientNotes.client_id, clientId))
          .orderBy(desc(clientNotes.created_at));

        if (isActive) setNotes(rows as ClientNote[]);
      } catch (error) {
        logger.error('Client notes fetch error', { error });
      } finally {
        if (isActive) setIsLoading(false);
      }
    };

    guardedLoad();

    return () => {
      isActive = false;
    };
  }, [clientId]);

  return { notes, isLoading, refetch: load };
}
