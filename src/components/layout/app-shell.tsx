'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { PhoneTabBar } from '@/components/layout/phone-tab-bar';
import { BackupNotice } from '@/components/layout/backup-notice';
import { InstallNotice } from '@/components/layout/install-notice';
import { UpdateNotice } from '@/components/layout/update-notice';
import { OnlineBookingSync } from '@/features/online-booking/components/online-booking-sync';
import { DatabaseInUseError, openLocalDb } from '@/db';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils/cn';
import { useAppStore } from '@/stores/app-store';
import { useClientStore } from '@/stores/client-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTreatmentStore } from '@/stores/treatment-store';

type BootState = 'opening' | 'ready' | 'in-use' | 'failed';

export function AppShell({ children }: { children: React.ReactNode }) {
  // Clients open /book on their own phones. They must never get a diary, or its offline files.
  const isClientPage = /^\/book\/?$/.test(usePathname());
  return isClientPage ? <>{children}</> : <Diary>{children}</Diary>;
}

/** Opens the diary, then shows the app. Never shows an empty diary if opening failed. */
function Diary({ children }: { children: React.ReactNode }) {
  const isSidebarOpen = useAppStore((state) => state.isSidebarOpen);
  const [boot, setBoot] = useState<BootState>('opening');

  useEffect(() => {
    const start = async () => {
      try {
        await openLocalDb();
        await useSettingsStore.getState().hydrate();
        await Promise.all([
          useClientStore.getState().fetchClients(),
          useTreatmentStore.getState().fetchTreatments(),
        ]);
        setBoot('ready');
        // Ask the browser not to clear the diary when the device is short of space.
        navigator.storage?.persist?.().catch(() => {});
      } catch (error) {
        logger.error('The diary could not be opened', { error });
        setBoot(error instanceof DatabaseInUseError ? 'in-use' : 'failed');
      }
    };
    start();
  }, []);

  if (boot === 'opening') {
    return <Message title="Opening your diary" text="The first time can take a few seconds." />;
  }
  if (boot === 'in-use') {
    return (
      <Message
        title="Already open"
        text="Your diary is open in another tab or window. Close that one, then try again."
        action="Try again"
      />
    );
  }
  if (boot === 'failed') {
    return (
      <Message
        title="Your diary didn’t open"
        text="Nothing has been deleted. Close the app fully and open it again. Don’t clear your browser data."
        action="Try again"
      />
    );
  }

  return (
    <div className="flex min-h-dvh">
      <div className="phone:hidden">
        <AppSidebar />
      </div>
      <main
        className={cn(
          'flex-1 transition-all duration-500 ease-in-out min-w-0',
          'phone:ml-0 phone:pb-[calc(4rem+env(safe-area-inset-bottom))]',
          isSidebarOpen ? 'ml-64' : 'ml-0'
        )}
      >
        <InstallNotice />
        <OnlineBookingSync />
        <BackupNotice />
        {children}
      </main>
      <UpdateNotice />
      <PhoneTabBar />
    </div>
  );
}

function Message({ title, text, action }: { title: string; text: string; action?: string }) {
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-black tracking-tight text-neutral-900">{title}</h1>
      <p className="max-w-sm text-sm text-neutral-600">{text}</p>
      {action && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 rounded-2xl bg-neutral-900 px-6 py-3 text-sm font-bold text-white"
        >
          {action}
        </button>
      )}
    </div>
  );
}
