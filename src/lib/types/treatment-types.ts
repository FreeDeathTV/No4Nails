import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { treatments } from '@/db/schema';

/**
 * TREATMENT TYPES - The Nail Room at No4
 * Authority: Data-Model.docx, ADR-012 (Smart Buffer Refactor)
 * Note: Uses snake_case to match PGlite columns.
 * Prep/Cleanup durations are banned.
 */

// The complete Treatment object (Select)
// Keys: id, name, shorthand, category, service_duration_minutes, 
// price_default, default_rebooking_interval_weeks, is_active, colour_ids
export type Treatment = InferSelectModel<typeof treatments>;

// The object required for creating a treatment (Insert)
export type NewTreatment = InferInsertModel<typeof treatments>;

/**
 * UI-Specific Types
 * Categories defined by the TNR Service Menu.
 */
export type TreatmentCategory = 
  | 'Full Set' 
  | 'Infills' 
  | 'Gel Polish' 
  | 'Builder Gel' 
  | 'Removal' 
  | 'Nail Art' 
  | 'Repair';