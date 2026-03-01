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
    
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.error('Database bridge not available');
      setIsLoading(false);
      return;
    }

    try {
      const result = await bridge.query(`
        SELECT 
          cn.id,
          cn.client_id,
          cn.appointment_id,
          cn.tag,
          cn.note,
          cn.created_at,
          cn.updated_at,
          a.start_time as appointment_start_time,
          t.name as treatment_name
        FROM client_notes cn
        LEFT JOIN appointments a ON cn.appointment_id = a.id
        LEFT JOIN treatments t ON a.treatment_id = t.id
        WHERE cn.client_id = '${clientId}'
        ORDER BY cn.created_at DESC
      `);

      setNotes(result.rows as ClientNote[]);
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
      
      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        console.error('Database bridge not available');
        setIsLoading(false);
        return;
      }

      try {
        const result = await bridge.query(`
          SELECT 
            cn.id,
            cn.client_id,
            cn.appointment_id,
            cn.tag,
            cn.note,
            cn.created_at,
            cn.updated_at,
            a.start_time as appointment_start_time,
            t.name as treatment_name
          FROM client_notes cn
          LEFT JOIN appointments a ON cn.appointment_id = a.id
          LEFT JOIN treatments t ON a.treatment_id = t.id
          WHERE cn.client_id = '${clientId}'
          ORDER BY cn.created_at DESC
        `);

        if (isActive) setNotes(result.rows as ClientNote[]);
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
