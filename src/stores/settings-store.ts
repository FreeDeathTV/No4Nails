'use client';

import { create } from 'zustand';
import { getDb } from '@/db';
import { settings as settingsSchema } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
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
        const db = await getDb();
        if (!db) return;

        const result = await db.select().from(settingsSchema).limit(1);

        if (result && result.length > 0) {
          set({
            settings: { ...DEFAULT_SETTINGS, ...(result[0] as Settings) },
            isHydrated: true,
          });
          logger.info('Settings: Hydrated from local PGlite');
        } else {
          await db.insert(settingsSchema).values(DEFAULT_SETTINGS);
          triggerPostWriteSync();
          set({ isHydrated: true });
          logger.info('Settings: Seeded initial defaults to PGlite');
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
      
      // Add timeout to prevent hanging
      const db = await Promise.race([
        getDb(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DB init timeout')), 5000))
      ]);
      
      if (!db) throw new Error('Database not initialized');

      console.log('[TNR-DEBUG] Settings store: Database connection successful');
      console.log('[TNR-DEBUG] Settings store: Checking for existing settings...');

      const existing = await db.select().from(settingsSchema).limit(1);

      console.log('[TNR-DEBUG] Settings store: Existing settings check completed, count:', existing.length);

      if (existing.length === 0) {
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
        await db.insert(settingsSchema).values(dataWithId);
        console.log('[TNR-DEBUG] Settings store: Database insert completed successfully');
      } else {
        const current = existing[0] as any;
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
        await db
          .update(settingsSchema)
          .set({
            ...data,
            id: current.id,
            updated_at: new Date(),
          })
          .where(eq(settingsSchema.id, current.id));
        console.log('[TNR-DEBUG] Settings store: Database update completed successfully');
      }

      console.log('[TNR-DEBUG] Settings store: Calling triggerPostWriteSync...');
      triggerPostWriteSync();
      console.log('[TNR-DEBUG] Settings store: triggerPostWriteSync completed');

      set((state) => ({
        settings: {
          ...state.settings,
          ...data,
        },
      }));
      console.log('[TNR-DEBUG] Settings store: State updated successfully');
      
      logger.info('Settings: Saved to PGlite');
      console.log('[TNR-DEBUG] Settings store: saveSettings completed successfully');
    } catch (err) {
      console.error('[TNR-DEBUG] Settings store: saveSettings failed:', err);
      logger.error('Settings save failed:', { err });
      throw err;
    }
  },
}));
