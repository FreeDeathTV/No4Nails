'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getDb } from '@/db';
import { treatments, colours, appointmentTreatments } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';
import { supabase } from '@/lib/supabase/client';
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
        // Use bridge for database operations in Electron, Supabase for localhost
        const bridge = (window as any).dbBridge;
        
        if (bridge) {
          // Electron environment - use local PGLite
          try {
            const result = await bridge.query(`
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
              state.treatments = result.rows as unknown as Treatment[];
            });
          } catch (selectError: any) {
            if (selectError.message?.includes('code') || 
                selectError.message?.includes('column') ||
                selectError.message?.doesNotExist) {
              console.warn('[TNR-WARN] treatments.code column not found. Migration may not have completed. Falling back to basic select.');
              
              const basicResult = await bridge.query(`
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
        } else {
          // Localhost development - use Supabase
          const { data, error } = await supabase.from('treatments').select('*').order('name');
          if (error) {
            throw error;
          }
          set((state) => {
            state.treatments = data as Treatment[];
          });
        }
      } catch (error) {
        console.error('Treatment Domain Store Fetch Error:', error);
      } finally {
        set((state) => { state.isLoading = false; });
      }
    },

    fetchColours: async () => {
      // Use bridge for database operations in Electron, Supabase for localhost
      const bridge = (window as any).dbBridge;
      
      try {
        if (bridge) {
          // Electron environment - use local PGLite
          const result = await bridge.query('SELECT * FROM colours ORDER BY name');
          set((state) => {
            state.colours = result.rows as unknown as Colour[];
          });
        } else {
          // Localhost development - use Supabase
          const { data, error } = await supabase.from('colours').select('*').order('name');
          if (error) {
            throw error;
          }
          set((state) => {
            state.colours = data as Colour[];
          });
        }
      } catch (error) {
        console.error('Colour Fetch Error:', error);
      }
    },

    addTreatment: async (data: NewTreatment) => {
      // Use bridge for database operations in Electron, Supabase for localhost
      const bridge = (window as any).dbBridge;
      
      try {
        if (bridge) {
          // Electron environment - use local PGLite
          if (data.id) {
            // Build UPDATE statement
            const setClause = Object.entries(data)
              .filter(([key]) => key !== 'id') // Don't update the ID
              .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value}'` : value}`)
              .join(', ');
            
            await bridge.exec(`UPDATE treatments SET ${setClause} WHERE id = '${data.id}'`);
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

            await bridge.exec(`INSERT INTO treatments (${columns}) VALUES (${values})`);
          }
          triggerPostWriteSync();
        } else {
          // Localhost development - use Supabase
          if (data.id) {
            const { error } = await supabase.from('treatments').update(data).eq('id', data.id);
            if (error) {
              throw error;
            }
          } else {
            const { error } = await supabase.from('treatments').insert([{
              ...data,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }]);
            if (error) {
              throw error;
            }
          }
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
      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) return;

      try {
        await bridge.exec(`UPDATE treatments SET is_active = ${status ? 'true' : 'false'} WHERE id = '${id}'`);
        triggerPostWriteSync();
        await get().fetchTreatments();
      } catch (error) {
        console.error('Treatment Domain Store Update Error:', error);
      }
    },

    clearTreatments: async () => {
      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) return;

      try {
        // Get all records before deletion for mutation tracking
        const treatmentsResult = await bridge.query('SELECT * FROM treatments');

        // Record mutations for all deletions
        for (const treatment of treatmentsResult.rows) {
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
        await bridge.exec('UPDATE appointment_treatments SET treatment_id = NULL');
        await bridge.exec('DELETE FROM treatments');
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
      // Use bridge for database operations in Electron, Supabase for localhost
      const bridge = (window as any).dbBridge;
      
      try {
        if (bridge) {
          // Electron environment - use local PGLite
          if (data.id) {
            // Build UPDATE statement
            const setClause = Object.entries(data)
              .filter(([key]) => key !== 'id') // Don't update the ID
              .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value}'` : value}`)
              .join(', ');
            
            await bridge.exec(`UPDATE colours SET ${setClause} WHERE id = '${data.id}'`);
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

            await bridge.exec(`INSERT INTO colours (${columns}) VALUES (${values})`);
          }
          triggerPostWriteSync();
        } else {
          // Localhost development - use Supabase
          if (data.id) {
            const { error } = await supabase.from('colours').update(data).eq('id', data.id);
            if (error) {
              throw error;
            }
          } else {
            const { error } = await supabase.from('colours').insert([{
              ...data,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }]);
            if (error) {
              throw error;
            }
          }
        }
        
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Add/Update Error:', error);
        throw error;
      }
    },

    deleteColour: async (id: string) => {
      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) return;

      try {
        await bridge.exec(`DELETE FROM colours WHERE id = '${id}'`);
        triggerPostWriteSync();
        await get().fetchColours();
      } catch (error) {
        console.error('Colour Store Delete Error:', error);
      }
    },
  }))
);
