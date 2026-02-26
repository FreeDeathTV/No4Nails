'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { generateDeviceFingerprint } from '@/lib/licensing/generate-device-fingerprint';
import { verifyActivationKey } from '@/lib/licensing/verify-activation-key';
import { activationStorage } from '@/lib/licensing/activation-storage';

/**
 * LICENSING STORE
 * Authority: AI-TRUTH-TABLE.md (Section 10)
 * Role: Holds activation state, device identity, and key entry.
 */

interface LicensingState {
  deviceId: string;
  activationKey: string;
  isActivated: boolean;

  setActivationKey: (key: string) => void;
  activate: (key: string, submit: boolean) => Promise<void>;
  loadFromStorage: () => void;
}

export const useLicensingStore = create<LicensingState>()(
  immer((set, get) => ({
    deviceId: generateDeviceFingerprint(),
    activationKey: '',
    isActivated: false,

    loadFromStorage: () => {
      const stored = activationStorage.get();
      if (!stored) return;

      set((state) => {
        state.activationKey = stored.key;
        state.isActivated = stored.activated;
      });
    },

    setActivationKey: (key: string) => {
      set((state) => {
        state.activationKey = key;
      });
    },

    activate: async (key: string, submit: boolean) => {
      // Update local state as user types
      if (!submit) {
        set((state) => {
          state.activationKey = key;
        });
        return;
      }

      // Full activation attempt
      const deviceId = get().deviceId;
      const valid = await verifyActivationKey(key, deviceId);

      set((state) => {
        state.isActivated = valid;
        state.activationKey = key;
      });

      activationStorage.set({
        key,
        activated: valid,
      });
    },
  }))
);
