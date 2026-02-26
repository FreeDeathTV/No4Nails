import { z } from 'zod';

/**
 * COLOUR VALIDATION SCHEMA
 * Authority: User Requirement
 * Location: src/lib/validators/colour-schema.ts
 */

export const colourSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Colour name is required"),
  type: z.enum(['builder', 'gel'], {
    required_error: "Please select a colour type",
    invalid_type_error: "Type must be either builder or gel"
  }),
  hex_value: z.string().optional().nullable(),
});

export type ColourSchemaInput = z.infer<typeof colourSchema>;
