'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getDb } from '@/db';
import { treatments, colours, appointmentTreatments } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';
import type { Treatment, NewTreatment } from '@/lib/types/treatment-types';
import type { Colour, NewColour } from '@/lib/types/colour-types';
import { findTreatmentConflicts } from '@/features/treatments/utils/similarity-engine';

export type TreatmentDuplicateCheckResult =
  | { type: 'exact'; existing: Treatment }
  | { type: 'similar'; existing: Treatment[] }
  | null;

/**
 * TREATMENT DOMAIN STORE
 * Authority: ADR-012, AI-TRUTH-TABLE.md
 * Role: Manages the service menu, fixed durations, and colour palette.
 * Fix: Removed camelCase assumptions. DB uses snake_case.
 */

interface TreatmentState {
  treatments: Treatment[];
  colours: Colour[];
  isLoading: boolean;
  fetchTreatments: () => Promise<void>;
  fetchColours: () => Promise<void>;
  // Handles both Create and Update (Upsert)
  addTreatment: (data: NewTreatment) => Promise<void>;
  checkForSimilarTreatments: (
    name: string,
    shorthand: string,
    category: string | null,
    duration: number,
    price: number
  ) => TreatmentDuplicateCheckResult;
  toggleTreatmentActive: (id: string, status: boolean) => Promise<void>;
  clearTreatments: () => Promise<void>;
  
  // Colour Management
  addColour: (data: NewColour) => Promise<void>;
  deleteColour: (id: string) => Promise<void>;
}

export const useTreatmentStore = create<TreatmentState>()(
  immer((set, get) => ({
    treatments: [],
    colours: [],
    isLoading: false,

    fetchTreatments: async () => {
      set((state) => { state.isLoading = true; });
      try {
        const db = await getDb();
        if (!db) return;

        // Result returns what is in the DB: snake_case
        // Note: Per ADR-08, code column may not exist during migration failure
        // We select explicitly to handle missing column gracefully
        try {
          const result = await db.select({
            id: treatments.id,
            name: treatments.name,
            shorthand: treatments.shorthand,
            category: treatments.category,
            service_duration_minutes: treatments.service_duration_minutes,
            price_default: treatments.price_default,
            default_rebooking_interval_weeks: treatments.default_rebooking_interval_weeks,
            colour_ids: treatments.colour_ids,
            is_active: treatments.is_active,
            created_at: treatments.created_at,            
            code: treatments.code, // May fail if column doesn't exist
          }).from(treatments);
          
          set((state) => {
            // Type cast to Treatment[] which we've aligned to snake_case
            state.treatments = result as unknown as Treatment[];
          });
        } catch (selectError: any) {
          // Handle case where code column doesn't exist yet (during migration)
          // Fall back to selecting without code
          if (selectError.message?.includes('code') || 
              selectError.message?.includes('column') ||
              selectError.message?.doesNotExist) {
            console.warn('[TNR-WARN] treatments.code column not found. Migration may not have completed. Falling back to basic select.');
            
            const basicResult = await db.select({
              id: treatments.id,
              name: treatments.name,
              shorthand: treatments.shorthand,
              category: treatments.category,
              service_duration_minutes: treatments.service_duration_minutes,
              price_default: treatments.price_default,
              default_rebooking_interval_weeks: treatments.default_rebooking_interval_weeks,
              colour_ids: treatments.colour_ids,
              is_active: treatments.is_active,
              created_at: treatments.created_at,              
            }).from(treatments);
            
            // Add empty code field for compatibility
            const resultWithCode = basicResult.map(row => ({
              ...row,
              code: '',
            }));
            
            set((state) => {
              state.treatments = resultWithCode as unknown as Treatment[];
            });
          } else {
            throw selectError;
          }
        }
      } catch (error) {
        console.error('Treatment Domain Store Fetch Error:', error);
      } finally {
        set((state) => { state.isLoading = false; });
      }
    },

    fetchColours: async () => {
      const db = await getDb();
      if (!db) return;

      try {
        const result = await db.select().from(colours);
        set((state) => {
          state.colours = result as unknown as Colour[];
        });
      } catch (error) {
        console.error('Colour Fetch Error:', error);
      }
    },

    addTreatment: async (data: NewTreatment) => {
      const db = await getDb();
      if (!db) throw new Error('Local database unavailable');

      try {
        // Check if we are updating (id exists) or inserting
        if (data.id) {
          await db
            .update(treatments)
            .set(data)
            .where(eq(treatments.id, data.id));
        } else {
          await db.insert(treatments).values(data);
        }
        triggerPostWriteSync();
        await get().fetchTreatments();
      } catch (error) {
        console.error('Treatment Domain Store Add/Update Error:', error);
        throw error;
      }
    },

    checkForSimilarTreatments: (
      name: string,
      shorthand: string,
      category: string | null,
      duration: number,
      price: number
    ): TreatmentDuplicateCheckResult => {
      const state = get();
      return findTreatmentConflicts(state.treatments, name, shorthand, category, duration, price);
    },

    toggleTreatmentActive: async (id: string, status: boolean) => {
      const db = await getDb();
      if (!db) return;

      try {
        await db
          .update(treatments)
          .set({ is_active: status }) // Fixed: isActive -> is_active
          .where(eq(treatments.id, id));
        triggerPostWriteSync();
        await get().fetchTreatments();
      } catch (error) {
        console.error('Treatment Domain Store Update Error:', error);
      }
    },

    clearTreatments: async () => {
      const db = await getDb();
      if (!db) return;

      try {
        // Get all records before deletion for mutation tracking
        const treatmentsToDelete = await db.select().from(treatments);

        // Record mutations for all deletions
        for (const treatment of treatmentsToDelete) {
          await recordMutation({
            operation: 'delete',
            table: 'treatments',
            recordId: treatment.id,
            oldValues: treatment,
            newValues: null,
            checksum: await generateChecksum(null),
          });
        }

        // Perform deletions
        await db.update(appointmentTreatments).set({ treatment_id: null }).execute();
        await db.delete(treatments).execute();
        triggerPostWriteSync();
        set((state) => {
          state.treatments = [];
        });
      } catch (error) {
        console.error('Treatment Domain Store Clear Error:', error);
        throw error;
      }
    },

    addColour: async (data: NewColour) => {
      const db = await getDb();
      if (!db) throw new Error('Local database unavailable');

      try {
        if (data.id) {
          await db.update(colours).set(data).where(eq(colours.id, data.id));
        } else {
          await db.insert(colours).values(data);
        }
        triggerPostWriteSync();
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Add/Update Error:', error);
        throw error;
      }
    },

    deleteColour: async (id: string) => {
      const db = await getDb();
      if (!db) return;

      try {
        await db.delete(colours).where(eq(colours.id, id));
        triggerPostWriteSync();
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Delete Error:', error);
      }
    },
  }))
);
