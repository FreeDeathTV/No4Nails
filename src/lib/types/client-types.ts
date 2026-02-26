import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { clients } from '@/db/schema';

/**
 * CLIENT TYPES - The Nail Room at No4
 * Authority: Data-Model.docx, CONTRIBUTING.docx
 * Note: schema.ts must be updated to snake_case for these to be valid.
 */

// The complete Client object as returned by the DB
// Correct Keys: visit_count, preferred_rebooking_interval_weeks, portal_enabled
export type Client = InferSelectModel<typeof clients>;

// The object required to create a new client
export type NewClient = InferInsertModel<typeof clients>;