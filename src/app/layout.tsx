'use client';

import { useEffect } from 'react';
import { cn } from '@/lib/utils/cn';
import { useAppStore } from '@/stores/app-store';
import { useClientStore } from '@/stores/client-store';
import { useTreatmentStore } from '@/stores/treatment-store';
import { useSettingsStore } from '@/stores/settings-store';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { DevelopmentModeToggle } from '@/components/DevelopmentModeToggle';
import { DebugDbTest } from '@/components/debug-db-test';
import { DbConnectionTest } from '@/components/db-connection-test';
import { MinimalDbTest } from '@/components/minimal-db-test';
import { DbSchemaDiagnostic } from '@/components/db-schema-diagnostic';
import { seedTreatments } from '@/lib/constants/seed-treatments';
import { runAutomaticSync } from '@/features/settings/utils/auto-sync';
import { initializeSchema } from '@/db';
import { isDevelopmentEnvironment } from '@/lib/environment';
import '@/styles/globals.css';
import '@/scripts/console-diagnostic';
import '@/scripts/fix-sync-audit-table';
import '@/scripts/immediate-fix';
import '@/scripts/apply-sync-audit-fix';

interface RootLayoutProps {
  children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  const isSidebarOpen = useAppStore((state) => state.isSidebarOpen);

  useEffect(() => {
    /**
     * LOCAL-FIRST HYDRATION SEQUENCE
     * Authority: ADR 014 (OPFS), AI-CONTRACT (Phase 7 Sync)
     * Sequence: Initialize Schema -> Seed -> Hydrate Settings -> Fetch Business Data
     */
    const initApp = async () => {
      try {
        // 0. Initialize database schema first (critical for all operations)
        // Skip for localhost environments that use Supabase directly
        if (!isDevelopmentEnvironment()) {
          console.log('[TNR-DEBUG] Initializing database schema...');
          await initializeSchema();
          console.log('[TNR-DEBUG] Database schema initialized successfully');
        } else {
          console.log('[TNR-DEBUG] Skipping database schema initialization for localhost environment');
        }

        // 1. Ensure core service data exists (idempotent)
        // Skip seeding for localhost as it uses Supabase
        if (!isDevelopmentEnvironment()) {
          await seedTreatments();
        } else {
          console.log('[TNR-DEBUG] Skipping treatment seeding for localhost environment');
        }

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
      } catch (error) {
        console.error('[TNR-ERROR] App initialization failed:', error);
        // Don't throw here - let the app continue with fallback behavior
      }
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
          
          {/* Database Schema Diagnostic */}
          <div className="p-6 border-t border-gray-200">
            <DbSchemaDiagnostic />
          </div>
          </main>
        </div>
      </body>
    </html>
  );
}

// Add the debug component to the main layout
RootLayout.displayName = 'RootLayout';
