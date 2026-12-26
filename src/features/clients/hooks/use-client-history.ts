'use client';

import { useEffect, useState } from 'react';
import { addMinutes } from 'date-fns';
import { getLocalDb } from '@/db';
import { logger } from '@/lib/logger';
import { useCalendarStore } from '@/stores/calendar-store';

export interface ClientVisitColour {
  id: string;
  brand: string | null;
  code: string | null;
  name: string | null;
  type: "builder" | "gel" | null;
  used_as: string;
}

export interface ClientVisit {
  id: string;
  start_time: Date | string;
  end_time: Date | string;
  status: string;
  notes: string | null;
  /** What she wrote on the booking itself. */
  booking_notes: string | null;
  appointment_notes: {
    id: string;
    tag: string;
    note: string;
    created_at: Date | string;
  }[];
  treatment: {
    id: string;
    name: string;
    shorthand: string;
  } | null;
  treatments: {
    id: string;
    treatment_id: string | null;
    name: string;
    price: string;
    duration_minutes: number;
  }[];
  colours: ClientVisitColour[];
  _buffer: number;
}

interface ClientHistoryState {
  history: ClientVisit[];
  isLoading: boolean;
}

export function useClientHistory(clientId?: string | null): ClientHistoryState {
  const [history, setHistory] = useState<ClientVisit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  // Changes whenever a booking does, so the history is read again.
  const appointments = useCalendarStore((state) => state.appointments);

  useEffect(() => {
    if (!clientId) {
      setHistory([]);
      return;
    }

    let isActive = true;

    const load = async () => {
      setIsLoading(true);
      
      const db = getLocalDb();

      try {
        // Fetch appointments with treatments and colours
        const appointmentsResult = await db.query(`
          SELECT 
            a.id as appointment_id,
            a.start_time,
            a.booking_status AS status,
            a.buffer_duration_minutes,
            a.notes,
            t.id as treatment_id,
            t.name as treatment_name,
            t.shorthand as treatment_shorthand,
            c.id as colour_id,
            c.brand as colour_brand,
            c.code as colour_code,
            c.name as colour_name,
            c.type as colour_type,
            ac.used_as
          FROM appointments a
          LEFT JOIN treatments t ON a.treatment_id = t.id
          LEFT JOIN appointment_colours ac ON a.id = ac.appointment_id
          LEFT JOIN colours c ON ac.colour_id = c.id
          WHERE a.client_id = '${clientId}'
          ORDER BY a.start_time DESC
        `);

        const byId = new Map<string, ClientVisit>();

        appointmentsResult.rows.forEach((row: any) => {
          if (!row.start_time) {
            return;
          }

          let existing = byId.get(row.appointment_id);

          if (!existing) {
            const start = new Date(row.start_time as string | Date);
            const buffer = row.buffer_duration_minutes || 0;

            existing = {
              id: row.appointment_id,
              start_time: row.start_time as Date | string,
              end_time: addMinutes(start, buffer),
              status: row.status,
              notes: row.notes ?? null,
              booking_notes: row.notes ?? null,
              appointment_notes: [],
              treatment: row.treatment_id
                ? {
                    id: row.treatment_id,
                    name: row.treatment_name ?? 'Treatment',
                    shorthand: row.treatment_shorthand ?? '',
                  }
                : null,
              treatments: [],
              colours: [],
              _buffer: buffer,
            };

            byId.set(row.appointment_id, existing);
          }

          const visit = existing;

          if (row.colour_id) {
            if (!visit.colours.find((c) => c.id === row.colour_id)) {
              visit.colours.push({
                id: row.colour_id,
                brand: row.colour_brand,
                code: row.colour_code,
                name: row.colour_name,
                type: row.colour_type as 'builder' | 'gel' | null,
                used_as: row.used_as ?? 'main',
              });
            }
          }
        });

        const appointmentIds = Array.from(byId.keys());
        if (appointmentIds.length > 0) {
          // Fetch Notes
          const notesResult = await db.query(`
            SELECT 
              id,
              appointment_id,
              tag,
              note,
              created_at
            FROM appointment_notes
            WHERE appointment_id = ANY('{${appointmentIds.join(',')}}')
            ORDER BY created_at DESC
          `);

          notesResult.rows.forEach((note: any) => {
            const visit = byId.get(note.appointment_id);
            if (visit) {
              visit.appointment_notes.push({
                id: note.id,
                tag: note.tag,
                note: note.note,
                created_at: note.created_at,
              });
              if (!visit.notes) {
                visit.notes = note.note;
              }
            }
          });

          // Fetch Treatments
          const treatmentsResult = await db.query(`
            SELECT 
              id,
              appointment_id,
              treatment_id,
              name,
              price,
              duration_minutes
            FROM appointment_treatments
            WHERE appointment_id = ANY('{${appointmentIds.join(',')}}')
          `);

          treatmentsResult.rows.forEach((t: any) => {
            const visit = byId.get(t.appointment_id);
            if (visit) {
              visit.treatments.push({
                id: t.id,
                treatment_id: t.treatment_id,
                name: t.name,
                price: t.price,
                duration_minutes: t.duration_minutes,
              });
              
              // Update end_time
              visit.end_time = addMinutes(visit.end_time as Date, t.duration_minutes);
            }
          });
        }

        if (isActive) {
          setHistory(Array.from(byId.values()));
        }
      } catch (error) {
        logger.error('Client History Fetch Error:', { error });
      } finally {
        if (isActive) setIsLoading(false);
      }
    };

    load();

    return () => {
      isActive = false;
    };
  }, [clientId, appointments]);

  return { history, isLoading };
}
