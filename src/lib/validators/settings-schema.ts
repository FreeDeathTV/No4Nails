import { z } from 'zod';

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-013
 * Purpose: Validation schema for global business settings.
 * Logic: All time values are validated as 24-hour strings (HH:mm).
 */

export const SettingsSchema = z.object({
  opening_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: "Opening time must be in 24-hour format (HH:mm)",
  }),
  closing_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: "Closing time must be in 24-hour format (HH:mm)",
  }),
  working_days: z.array(
    z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])
  ),
  default_buffer: z.number().min(0).max(120),
  note_tags: z.array(z.string()).optional(),
});

// PascalCase named export for the inferred type
export type SettingsFormData = z.infer<typeof SettingsSchema>;
