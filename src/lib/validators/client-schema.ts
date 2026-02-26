import { z } from 'zod';

export const clientSchema = z.object({
  name: z.string().min(2, "Name is required"),
  initials: z.string().min(2).max(3),
  phone: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  preferred_rebooking_interval_weeks: z.coerce.number().min(1).max(12).default(4),
});
