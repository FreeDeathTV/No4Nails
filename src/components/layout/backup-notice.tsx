'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getLastBackup } from '@/features/settings/utils/backup-utils';
import { useClientStore } from '@/stores/client-store';

const DAY = 24 * 60 * 60 * 1000;
const SNOOZE_KEY = 'no4nails-backup-snooze';

/** Nags when the only copy of the diary is on this device: after a day if never backed up, then weekly. */
export function BackupNotice() {
  const clients = useClientStore((state) => state.clients);
  const pathname = usePathname();
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    const check = () => {
      let snoozedUntil = 0;
      try {
        snoozedUntil = Number(localStorage.getItem(SNOOZE_KEY));
      } catch {
        // Storage blocked: show the notice.
      }
      const now = Date.now();
      if (clients.length === 0 || pathname.startsWith('/settings') || now < snoozedUntil) return null;

      const last = getLastBackup();
      if (last) {
        const days = Math.floor((now - last.getTime()) / DAY);
        return days >= 7 ? `Your last backup was ${days} days ago.` : null;
      }
      const oldest = Math.min(...clients.map((client) => new Date(client.created_at).getTime()));
      return now - oldest > DAY ? 'Your diary has never been backed up.' : null;
    };
    setText(check());
  }, [clients, pathname]);

  if (!text) return null;

  const handleLater = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + DAY));
    } catch {
      // It will simply ask again.
    }
    setText(null);
  };

  return (
    <div role="status" className="m-4 ml-20 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-neutral-900 phone:ml-4">
      <p>
        <strong>{text}</strong> If this device is lost, everything since then is gone.
      </p>
      <div className="mt-2 flex gap-6 font-bold">
        <Link href="/settings/" className="flex min-h-[2.75rem] items-center underline">
          Back up now
        </Link>
        <button type="button" onClick={handleLater} className="min-h-[2.75rem]">
          Later
        </button>
      </div>
    </div>
  );
}
