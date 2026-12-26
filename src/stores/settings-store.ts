'use client';

import { create } from 'zustand';
import { getLocalDb } from '@/db';
import { logger } from '@/lib/logger';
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

/** Writes the single settings row, creating it the first time. */
async function writeSettings(data: Settings): Promise<void> {
  const db = getLocalDb();
  const values = [
    data.opening_time,
    data.closing_time,
    data.working_days,
    data.default_buffer,
    data.note_tags ?? DEFAULT_SETTINGS.note_tags,
  ];

  const updated = await db.query(
    `UPDATE settings
     SET opening_time = $1, closing_time = $2, working_days = $3,
         default_buffer = $4, note_tags = $5, updated_at = now()
     RETURNING id`,
    values
  );
  if (updated.rows.length > 0) return;

  await db.query(
    `INSERT INTO settings (opening_time, closing_time, working_days, default_buffer, note_tags)
     VALUES ($1, $2, $3, $4, $5)`,
    values
  );
}

let hydration: Promise<void> | null = null;

/** Business hours and preferences, stored on this device. */
export const useSettingsStore = create<SettingsState>((set) => ({
  settings: DEFAULT_SETTINGS,
  isHydrated: false,

  updateSettings: (data) =>
    set((state) => ({ settings: { ...state.settings, ...data } })),

  hydrate: () => {
    hydration ??= (async () => {
      const { rows } = await getLocalDb().query('SELECT * FROM settings LIMIT 1');
      if (rows.length === 0) await writeSettings(DEFAULT_SETTINGS);
      set({ settings: { ...DEFAULT_SETTINGS, ...rows[0] }, isHydrated: true });
    })();
    return hydration;
  },

  saveSettings: async (data) => {
    try {
      await writeSettings(data);
      set((state) => ({ settings: { ...state.settings, ...data } }));
    } catch (error) {
      logger.error('Settings save failed', { error });
      throw error;
    }
  },
}));
