'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { persist } from 'zustand/middleware';

/**
 * APP DOMAIN STORE
 * Authority: AI-TRUTH-TABLE.md, ADR-008
 * Role: Global UI state and Mode (Professional vs Personal) distinction.
 */

interface AppReminder {
  id: string;
  client_id: string | null;
  client_name: string | null;
  appointment_id: string;
  due_at: string;
  message: string;
}

interface AppState {
  mode: 'professional' | 'personal';
  isLoading: boolean;
  isSidebarOpen: boolean;
  reminders: AppReminder[];
  setMode: (mode: 'professional' | 'personal') => void;
  setLoading: (loading: boolean) => void;
  // Standardized for Developer Tools "Nuclear Option"
  setGlobalLoading: (loading: boolean) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  addReminder: (reminder: AppReminder) => void;
  dismissReminder: (id: string) => void;
  /** Reminders hold the client's name, so they go when the client is erased. */
  forgetClient: (clientId: string) => void;
  forgetAllClients: () => void;
}

/**
 * Named Export: useAppStore
 * Rule: No default exports.
 */
export const useAppStore = create<AppState>()(
  persist(
    immer((set) => ({
      mode: 'professional',
      isLoading: false,
      isSidebarOpen: true,
      reminders: [],

      setMode: (mode) =>
        set((state) => {
          state.mode = mode;
        }),

      setLoading: (loading) =>
        set((state) => {
          state.isLoading = loading;
        }),

      setGlobalLoading: (loading) =>
        set((state) => {
          state.isLoading = loading;
        }),

      toggleSidebar: () =>
        set((state) => {
          state.isSidebarOpen = !state.isSidebarOpen;
        }),

      setSidebarOpen: (open) =>
        set((state) => {
          state.isSidebarOpen = open;
        }),

      addReminder: (reminder) =>
        set((state) => {
          state.reminders.push(reminder);
        }),

      dismissReminder: (id) =>
        set((state) => {
          state.reminders = state.reminders.filter((r) => r.id !== id);
        }),

      forgetAllClients: () =>
        set((state) => {
          state.reminders = [];
        }),

      forgetClient: (clientId) =>
        set((state) => {
          state.reminders = state.reminders.filter((r) => r.client_id !== clientId);
        }),
    })),
    {
      name: 'tnr-app-storage', // ADR-006: Manual persistence key with brand prefix
    }
  )
);
