import { z } from 'zod';

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-002, ADR-012
 * Role: Canonical validation and types for global business settings.
 * Note: Uses snake_case to align with PGlite columns.
 */

export const settingsSchema = z.object({
  id: z.string().uuid().optional(),
  opening_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid 24h format'),
  closing_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid 24h format'),
  working_days: z.array(z.enum([
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday'
  ])),
  default_buffer: z.number().int().min(0).max(60).default(15),
  note_tags: z.array(z.string()).default(['general', 'medical', 'tip']),
  updated_at: z.date().optional(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type WorkingDay = Settings['working_days'][number];
