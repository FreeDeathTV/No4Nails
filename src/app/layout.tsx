'use client';

import { useEffect } from 'react';
import { cn } from '@/lib/utils/cn';
import { useAppStore } from '@/stores/app-store';
import { useClientStore } from '@/stores/client-store';
import { useTreatmentStore } from '@/stores/treatment-store';
import { useSettingsStore } from '@/stores/settings-store';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { DebugDbTest } from '@/components/debug-db-test';
import { DbConnectionTest } from '@/components/db-connection-test';
import { MinimalDbTest } from '@/components/minimal-db-test';
import { seedTreatments } from '@/lib/constants/seed-treatments';
import { runAutomaticSync } from '@/features/settings/utils/auto-sync';
import '@/styles/globals.css';

interface RootLayoutProps {
  children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  const isSidebarOpen = useAppStore((state) => state.isSidebarOpen);

  useEffect(() => {
    /**
     * LOCAL-FIRST HYDRATION SEQUENCE
     * Authority: ADR 014 (OPFS), AI-CONTRACT (Phase 7 Sync)
     * Sequence: Seed -> Hydrate Settings -> Fetch Business Data
     */
    const initApp = async () => {
      // 1. Ensure core service data exists (idempotent)
      await seedTreatments();

      // 2. Hydrate global settings (Opening times, Working days)
      // This is critical for availability-utils to function
      await useSettingsStore.getState().hydrate();

      // 3. Load business entities from PGlite
      await Promise.all([
        useClientStore.getState().fetchClients(),
        useTreatmentStore.getState().fetchTreatments()
      ]);

      // 4. Automatic Cloud Sync
      runAutomaticSync();
    };

    initApp();
  }, []);

  return (
    <html lang="en">
      <body className="antialiased bg-neutral-50 text-neutral-900 overflow-x-hidden">
        <div className="flex min-h-screen">
          {/* Main Navigation Sidebar */}
          <AppSidebar />

          {/* Main Content Area with sidebar-aware transition */}
          <main
            className={cn(
              'flex-1 transition-all duration-500 ease-in-out min-w-0',
              isSidebarOpen ? 'ml-64' : 'ml-0'
            )}
          >
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}

// Add the debug component to the main layout
RootLayout.displayName = 'RootLayout';
