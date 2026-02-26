import { z } from 'zod';

/**
 * BOOKING VALIDATION SCHEMA
 * Authority: AI-CONTRACT.md, ADR-011 (States), ADR-012 (Buffers)
 * Location: src/lib/validators/booking-schema.ts
 */

export const bookingSchema = z.object({
  clientId: z.string().uuid("Please select a valid client"),
  treatmentId: z.string().uuid("Please select a valid service"),
  colourId: z.string().uuid().optional().nullable(),
  
  // Accept string from HTML5 datetime-local and transform to Date
  startTime: z.preprocess((arg) => {
    if (typeof arg === "string" || arg instanceof Date) return new Date(arg);
  }, z.date({
    required_error: "Appointment time is required",
    invalid_type_error: "Please enter a valid date/time",
  })),

  // Smart Buffer Logic (ADR-012)
  // Technician can override to 0 for squeeze-ins or higher for chatty clients
  serviceDurationMinutes: z.number().int().min(1, "Service must have a duration"),
  bufferDurationMinutes: z.number().int().min(0).default(15),
  
  // Full State Machine (AI-TRUTH-TABLE)
  status: z.enum(['draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled'])
    .default('draft'),
  
  // Personal Mode (ADR-005)
  isPersonal: z.boolean().default(false),
  personalTitle: z.string().optional().nullable(),
  
  notes: z.string().max(500, "Notes are too long").optional().nullable(),
});

/**
 * Type inferred from the schema for use in React Hook Form
 */
export type BookingSchemaInput = z.infer<typeof bookingSchema>;