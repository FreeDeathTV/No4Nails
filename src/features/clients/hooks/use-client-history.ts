'use client';

import { useEffect, useState } from 'react';
import { desc, eq, inArray } from 'drizzle-orm';
import { addMinutes } from 'date-fns';
import { getDb } from '@/db';
import { appointmentColours, appointmentNotes, appointments, colours, treatments, appointmentTreatments } from '@/db/schema';
import { logger } from '@/lib/logger';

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

  useEffect(() => {
    if (!clientId) {
      setHistory([]);
      return;
    }

    let isActive = true;

    const load = async () => {
      setIsLoading(true);
      const db = await getDb();
      if (!db) {
        setIsLoading(false);
        return;
      }

      try {
        // const mainColour = alias(colours, 'main_colour'); // REMOVE: Legacy main colour join

        const rows = await db
          .select({
            appointment_id: appointments.id,
            start_time: appointments.start_time,
            // end_time: appointments.end_time, // REMOVE: Computed
            status: appointments.status,
            buffer_duration_minutes: appointments.buffer_duration_minutes, // ADD: For computation
            treatment_id: treatments.id,
            treatment_name: treatments.name,
            treatment_shorthand: treatments.shorthand,
            // Legacy/Accent Colours
            colour_id: colours.id,
            colour_brand: colours.brand,
            colour_code: colours.code,
            colour_name: colours.name,
            colour_type: colours.type,
            used_as: appointmentColours.used_as,
            // Main Colour (New) - REMOVED
          })
          .from(appointments)
          .leftJoin(treatments, eq(appointments.treatment_id, treatments.id))
          // .leftJoin(mainColour, eq(appointments.colour_id, mainColour.id)) // REMOVE
          .leftJoin(appointmentColours, eq(appointments.id, appointmentColours.appointment_id))
          .leftJoin(colours, eq(appointmentColours.colour_id, colours.id))
          .where(eq(appointments.client_id, clientId))
          .orderBy(desc(appointments.start_time));

        const byId = new Map<string, ClientVisit>();

        rows.forEach((row) => {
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
              notes: null,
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
          const noteRows = await db
            .select({
              id: appointmentNotes.id,
              appointment_id: appointmentNotes.appointment_id,
              tag: appointmentNotes.tag,
              note: appointmentNotes.note,
              created_at: appointmentNotes.created_at,
            })
            .from(appointmentNotes)
            .where(inArray(appointmentNotes.appointment_id, appointmentIds))
            .orderBy(desc(appointmentNotes.created_at));

          noteRows.forEach((note) => {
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
          const treatmentRows = await db
            .select({
              id: appointmentTreatments.id,
              appointment_id: appointmentTreatments.appointment_id,
              treatment_id: appointmentTreatments.treatment_id,
              name: appointmentTreatments.name,
              price: appointmentTreatments.price,
              duration_minutes: appointmentTreatments.duration_minutes,
            })
            .from(appointmentTreatments)
            .where(inArray(appointmentTreatments.appointment_id, appointmentIds));

          treatmentRows.forEach((t) => {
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
  }, [clientId]);

  return { history, isLoading };
}
