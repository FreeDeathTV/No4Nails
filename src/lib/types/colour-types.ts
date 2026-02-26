
import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { colours } from '@/db/schema';

/**
 * COLOUR TYPES
 * Authority: User Requirement
 */

export type Colour = InferSelectModel<typeof colours>;
export type NewColour = InferInsertModel<typeof colours>;

export type ColourType = 'gel' | 'builder' | 'polish' | 'other';
