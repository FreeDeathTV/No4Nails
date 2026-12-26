'use client';

import { create } from 'zustand';
import { getDb } from '@/db';
import { settings as settingsSchema } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
import { supabase } from '@/lib/supabase/client';
import { isElectronEnvironment, hasLocalDatabase, isOnline } from '@/lib/environment';
import type { Settings } from '@/lib/types/settings-types';

interface SettingsState {
  settings: Settings;
  isHydrated: boolean;
  updateSettings: (data: Partial<Settings>) => void;
  hydrate: () => Promise<void>;
  saveSettings: (data: Settings) => Promise<void>;
}

const DEFAULT_SETTINGS: Settings = {
  opening_time: '09:00',
  closing_time: '17:00',
  working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  default_buffer: 15,
  note_tags: ['general', 'medical', 'tip'],
};

/**
 * Cache settings to local database for offline access
 */
async function cacheSettingsToLocal(settingsData: Settings) {
  try {
    const bridge = (window as any).dbBridge;
    if (!bridge) return;

    // Initialize schema first
    await (window as any).initializeSchema();

    // Check if settings already exist
    const result = await bridge.query('SELECT * FROM settings LIMIT 1');
    
    if (result.rows && result.rows.length > 0) {
      // Update existing settings
      const current = result.rows[0] as any;
      const dataToUpdate = { ...settingsData, id: current.id, updated_at: new Date() };
      
      // Build UPDATE statement with proper array handling
      const setClause = Object.entries(dataToUpdate)
        .map(([key, value]) => {
          if (Array.isArray(value)) {
            // Convert array to PostgreSQL array format
            const arrayString = `{${value.map(v => `"${v}"`).join(',')}}`;
            return `${key} = '${arrayString}'`;
          } else if (typeof value === 'string') {
            return `${key} = '${value.replace(/'/g, "''")}'`;
          } else {
            return `${key} = ${value}`;
          }
        })
        .join(', ');
      
      await bridge.exec(`UPDATE settings SET ${setClause}, updated_at = '${new Date().toISOString()}' WHERE id = '${current.id}'`);
    } else {
      // Insert new settings
      const dataWithDates = {
        ...settingsData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      // Build INSERT statement with proper array handling
      const columns = Object.keys(dataWithDates).join(', ');
      const values = Object.values(dataWithDates)
        .map(value => {
          if (value === null || value === undefined) return 'NULL';
          if (Array.isArray(value)) {
            // Convert array to PostgreSQL array format
            const arrayString = `{${value.map(v => `"${v}"`).join(',')}}`;
            return `'${arrayString}'`;
          } else if (typeof value === 'string') {
            return `'${value.replace(/'/g, "''")}'`;
          } else if (typeof value === 'number') {
            return value;
          } else if (typeof value === 'boolean') {
            return value ? 'true' : 'false';
          } else {
            return `'${JSON.stringify(value)}'`;
          }
        })
        .join(', ');

      await bridge.exec(`INSERT INTO settings (${columns}) VALUES (${values})`);
    }
    
    console.log('[TNR-DEBUG] Settings cached to local database successfully');
  } catch (error) {
    console.error('[TNR-ERROR] Failed to cache settings to local database:', error);
  }
}

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-002, ADR-014
 * Role: Manages global business hours and local PGlite persistence.
 */
export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  isHydrated: false,

  updateSettings: (data) =>
    set((state) => ({
      settings: { ...state.settings, ...data },
    })),

  hydrate: async () => {
    const state = get();
    if (state.isHydrated) return;

    // Prevent concurrent hydration calls (fixes double logging in Strict Mode)
    if ((state as any)._hydrationPromise) {
      return (state as any)._hydrationPromise;
    }

    const hydrationPromise = (async () => {
      try {
        // Cloud-first: Always try Supabase first
        try {
          const { data, error } = await supabase.from('settings').select('*').limit(1);
          
          if (error) {
            throw error;
          }

          if (data && data.length > 0) {
            set({
              settings: { ...DEFAULT_SETTINGS, ...data[0] },
              isHydrated: true,
            });
            logger.info('Settings: Hydrated from Supabase (primary)');
            
            // Cache to local database if available (Electron)
            if (hasLocalDatabase()) {
              await cacheSettingsToLocal(data[0]);
            }
            return;
          }
        } catch (supabaseError) {
          console.warn('[TNR-WARN] Supabase unavailable, trying local cache:', supabaseError);
        }

        // Fallback to local cache if Supabase is unavailable
        if (hasLocalDatabase()) {
          const bridge = (window as any).dbBridge;
          if (bridge) {
            // Initialize schema first
            await (window as any).initializeSchema();

            const result = await bridge.query('SELECT * FROM settings LIMIT 1');

            if (result.rows && result.rows.length > 0) {
              set({
                settings: { ...DEFAULT_SETTINGS, ...(result.rows[0] as Settings) },
                isHydrated: true,
              });
              logger.info('Settings: Hydrated from local cache');
              return;
            }
          }
        }

        // No data available, create default settings in Supabase
        const settingsData = {
          ...DEFAULT_SETTINGS,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        try {
          const { error: insertError } = await supabase.from('settings').insert([settingsData]);
          
          if (insertError) {
            throw insertError;
          }

          set({
            settings: DEFAULT_SETTINGS,
            isHydrated: true,
          });
          logger.info('Settings: Created default settings in Supabase');
          
          // Cache to local database if available
          if (hasLocalDatabase()) {
            await cacheSettingsToLocal(DEFAULT_SETTINGS);
          }
        } catch (createError) {
          console.error('[TNR-ERROR] Failed to create default settings:', createError);
          // Final fallback to local state only
          set({
            settings: DEFAULT_SETTINGS,
            isHydrated: true,
          });
          logger.warn('Settings: Using default settings due to database errors');
        }
      } catch (err) {
        logger.error('Settings hydration failed:', {
          message: err instanceof Error ? err.message : 'Unknown error',
          stack: err instanceof Error ? err.stack : undefined,
        });
        set({ isHydrated: true });
      } finally {
        // Clear promise so it can be retried if needed (though isHydrated handles that)
        set((state) => {
            const s = { ...state };
            delete (s as any)._hydrationPromise;
            return s;
        });
      }
    })();

    // Store the promise temporarily
    set({ _hydrationPromise: hydrationPromise } as any);
    
    return hydrationPromise;
  },

  saveSettings: async (data: Settings) => {
    try {
      console.log('[TNR-DEBUG] Settings store: saveSettings called with:', data);
      
      // Cloud-first: Always try Supabase first
      try {
        const { data: existingData, error: selectError } = await supabase.from('settings').select('*').limit(1);
        
        if (selectError) {
          throw selectError;
        }

        if (existingData && existingData.length > 0) {
          // Update existing settings in Supabase
          const { error: updateError } = await supabase.from('settings').update({
            ...data,
            updated_at: new Date().toISOString()
          }).eq('id', existingData[0].id);
          
          if (updateError) {
            throw updateError;
          }
          console.log('[TNR-DEBUG] Settings store: Settings updated in Supabase successfully');
        } else {
          // Insert new settings to Supabase
          const settingsData = {
            ...data,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };

          const { error: insertError } = await supabase.from('settings').insert([settingsData]);
          
          if (insertError) {
            throw insertError;
          }
          console.log('[TNR-DEBUG] Settings store: Settings inserted to Supabase successfully');
        }

        // Cache to local database if available (Electron)
        if (hasLocalDatabase()) {
          await cacheSettingsToLocal(data);
        }

        // Update local state
        set((state) => ({
          settings: {
            ...state.settings,
            ...data,
          },
        }));
        console.log('[TNR-DEBUG] Settings store: State updated successfully');
        
        logger.info('Settings: Saved to Supabase (primary)');
        console.log('[TNR-DEBUG] Settings store: saveSettings completed successfully');
        return;
      } catch (supabaseError) {
        console.warn('[TNR-WARN] Supabase save failed, trying local cache:', supabaseError);
      }

      // Fallback to local database if Supabase is unavailable
      if (hasLocalDatabase()) {
        const bridge = (window as any).dbBridge;
        if (bridge) {
          console.log('[TNR-DEBUG] Settings store: Using local database as fallback...');
          
          const existingResult = await bridge.query('SELECT * FROM settings LIMIT 1');

          if (existingResult.rows.length === 0) {
            console.log('[TNR-DEBUG] Settings store: No existing settings, performing insert...');
            
            // Generate a stable ID for the settings record
            const settingsId = crypto.randomUUID();
            const dataWithId = { ...data, id: settingsId, updated_at: new Date() };

            // Record insert mutation
            console.log('[TNR-DEBUG] Settings store: Recording insert mutation...');
            const checksum = await generateChecksum(dataWithId);
            console.log('[TNR-DEBUG] Settings store: Checksum generated:', checksum);
            
            try {
              await recordMutation({
                operation: 'insert',
                table: 'settings',
                recordId: settingsId,
                oldValues: null,
                newValues: dataWithId,
                checksum: checksum,
              });
              console.log('[TNR-DEBUG] Settings store: Insert mutation recorded successfully');
            } catch (mutationError) {
              console.error('[TNR-ERROR] Settings store: Mutation recording failed:', mutationError);
              throw new Error(`Mutation recording failed: ${mutationError instanceof Error ? mutationError.message : 'Unknown error'}`);
            }

            console.log('[TNR-DEBUG] Settings store: Performing database insert...');
            
            // Convert dates to ISO strings for SQL
            const dataWithDates = {
              ...dataWithId,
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

            await bridge.exec(`INSERT INTO settings (${columns}) VALUES (${values})`);
            console.log('[TNR-DEBUG] Settings store: Database insert completed successfully');
          } else {
            const current = existingResult.rows[0] as any;
            console.log('[TNR-DEBUG] Settings store: Existing settings found, performing update...');

            // Record update mutation
            console.log('[TNR-DEBUG] Settings store: Recording update mutation...');
            const dataToUpdate = { ...data, id: current.id, updated_at: new Date() };
            const checksum = await generateChecksum(dataToUpdate);
            console.log('[TNR-DEBUG] Settings store: Checksum generated:', checksum);
            
            try {
              await recordMutation({
                operation: 'update',
                table: 'settings',
                recordId: current.id,
                oldValues: current,
                newValues: dataToUpdate,
                checksum: checksum,
              });
              console.log('[TNR-DEBUG] Settings store: Update mutation recorded successfully');
            } catch (mutationError) {
              console.error('[TNR-ERROR] Settings store: Mutation recording failed:', mutationError);
              throw new Error(`Mutation recording failed: ${mutationError instanceof Error ? mutationError.message : 'Unknown error'}`);
            }

            console.log('[TNR-DEBUG] Settings store: Performing database update...');
            
            // Build UPDATE statement with proper array handling
            const setClause = Object.entries(data)
              .map(([key, value]) => {
                if (Array.isArray(value)) {
                  // Convert array to PostgreSQL array format
                  const arrayString = `{${value.map(v => `"${v}"`).join(',')}}`;
                  return `${key} = '${arrayString}'`;
                } else if (typeof value === 'string') {
                  return `${key} = '${value.replace(/'/g, "''")}'`;
                } else {
                  return `${key} = ${value}`;
                }
              })
              .join(', ');
            
            await bridge.exec(`UPDATE settings SET ${setClause}, updated_at = '${new Date().toISOString()}' WHERE id = '${current.id}'`);
            console.log('[TNR-DEBUG] Settings store: Database update completed successfully');
          }

          console.log('[TNR-DEBUG] Settings store: Calling triggerPostWriteSync...');
          triggerPostWriteSync();
          console.log('[TNR-DEBUG] Settings store: triggerPostWriteSync completed');

          // Update local state
          set((state) => ({
            settings: {
              ...state.settings,
              ...data,
            },
          }));
          console.log('[TNR-DEBUG] Settings store: State updated successfully');
          
          logger.info('Settings: Saved to local cache (fallback)');
          console.log('[TNR-DEBUG] Settings store: saveSettings completed successfully');
          return;
        }
      }

      // Final fallback: Update local state only
      console.warn('[TNR-WARN] All database operations failed, updating local state only');
      set((state) => ({
        settings: {
          ...state.settings,
          ...data,
        },
      }));
      logger.warn('Settings: Updated locally due to database errors');
    } catch (err) {
      console.error('[TNR-DEBUG] Settings store: saveSettings failed:', err);
      logger.error('Settings save failed:', { err });
      throw err;
    }
  },
}));
