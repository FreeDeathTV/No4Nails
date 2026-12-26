'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getLocalDb } from '@/db';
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
  deleteTreatment: (id: string) => Promise<void>;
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
        const db = getLocalDb();

        // Result returns what is in the DB: snake_case
        // Note: Per ADR-08, code column may not exist during migration failure
        // We select explicitly to handle missing column gracefully
        try {
          const result = await db.query(`
            SELECT 
              id,
              name,
              shorthand,
              category,
              service_duration_minutes,
              price_default,
              default_rebooking_interval_weeks,
              colour_ids,
              is_active,
              created_at,
              code
            FROM treatments
          `);
          
          set((state) => {
            // Type cast to Treatment[] which we've aligned to snake_case
            state.treatments = result.rows as unknown as Treatment[];
          });
        } catch (selectError: any) {
          // Handle case where code column doesn't exist yet (during migration)
          // Fall back to selecting without code
          if (selectError.message?.includes('code') || 
              selectError.message?.includes('column') ||
              selectError.message?.doesNotExist) {
            console.warn('[TNR-WARN] treatments.code column not found. Migration may not have completed. Falling back to basic select.');
            
            const basicResult = await db.query(`
              SELECT 
                id,
                name,
                shorthand,
                category,
                service_duration_minutes,
                price_default,
                default_rebooking_interval_weeks,
                colour_ids,
                is_active,
                created_at
              FROM treatments
            `);
            
            // Add empty code field for compatibility
            const resultWithCode = basicResult.rows.map((row: any) => ({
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
      const db = getLocalDb();

      try {
        const result = await db.query('SELECT * FROM colours ORDER BY name');
        set((state) => {
          state.colours = result.rows as unknown as Colour[];
        });
      } catch (error) {
        console.error('Colour Fetch Error:', error);
      }
    },

    addTreatment: async (data: NewTreatment) => {
      const db = getLocalDb();

      try {
        // Check if we are updating (id exists) or inserting
        if (data.id) {
          // Build UPDATE statement
          const setClause = Object.entries(data)
            .filter(([key]) => key !== 'id') // Don't update the ID
            .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value}`)
            .join(', ');
          
          await db.exec(`UPDATE treatments SET ${setClause} WHERE id = '${data.id}'`);
        } else {
          // Convert dates to ISO strings for SQL
          const dataWithDates = {
            ...data,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };

          // Build INSERT statement
          const columns = Object.keys(dataWithDates).join(', ');
          const values = Object.values(dataWithDates)
            .map(value => {
              if (value === null || value === undefined) return 'NULL';
              if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
              if (typeof value === 'number') return value;
              if (typeof value === 'boolean') return value ? 'true' : 'false';
              return `'${JSON.stringify(value)}'`;
            })
            .join(', ');

          await db.exec(`INSERT INTO treatments (${columns}) VALUES (${values})`);
        }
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
      const db = getLocalDb();

      try {
        await db.exec(`UPDATE treatments SET is_active = ${status ? 'true' : 'false'} WHERE id = '${id}'`);
        await get().fetchTreatments();
      } catch (error) {
        console.error('Treatment Domain Store Update Error:', error);
      }
    },

    // Bookings keep their own copy of the name, price and length, so none of them change.
    deleteTreatment: async (id: string) => {
      await getLocalDb().transaction(async (tx) => {
        await tx.query('UPDATE appointment_treatments SET treatment_id = NULL WHERE treatment_id = $1', [id]);
        await tx.query('UPDATE appointments SET treatment_id = NULL WHERE treatment_id = $1', [id]);
        await tx.query('DELETE FROM treatments WHERE id = $1', [id]);
      });
      await get().fetchTreatments();
    },

    clearTreatments: async () => {
      const db = getLocalDb();

      try {
        // Get all records before deletion for mutation tracking
        const treatmentsResult = await db.query('SELECT * FROM treatments');

        // Record mutations for all deletions
        for (const treatment of treatmentsResult.rows) {
        }

        // Perform deletions
        await db.exec('UPDATE appointment_treatments SET treatment_id = NULL');
        await db.exec('DELETE FROM treatments');
        set((state) => {
          state.treatments = [];
        });
      } catch (error) {
        console.error('Treatment Domain Store Clear Error:', error);
        throw error;
      }
    },

    addColour: async (data: NewColour) => {
      const db = getLocalDb();

      try {
        if (data.id) {
          // Build UPDATE statement
          const setClause = Object.entries(data)
            .filter(([key]) => key !== 'id') // Don't update the ID
            .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value}`)
            .join(', ');
          
          await db.exec(`UPDATE colours SET ${setClause} WHERE id = '${data.id}'`);
        } else {
          // Convert dates to ISO strings for SQL
          const dataWithDates = {
            ...data,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };

          // Build INSERT statement
          const columns = Object.keys(dataWithDates).join(', ');
          const values = Object.values(dataWithDates)
            .map(value => {
              if (value === null || value === undefined) return 'NULL';
              if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
              if (typeof value === 'number') return value;
              if (typeof value === 'boolean') return value ? 'true' : 'false';
              return `'${JSON.stringify(value)}'`;
            })
            .join(', ');

          await db.exec(`INSERT INTO colours (${columns}) VALUES (${values})`);
        }
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Add/Update Error:', error);
        throw error;
      }
    },

    deleteColour: async (id: string) => {
      const db = getLocalDb();

      try {
        await db.exec(`DELETE FROM colours WHERE id = '${id}'`);
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Delete Error:', error);
      }
    },
  }))
);
