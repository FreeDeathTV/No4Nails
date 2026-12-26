'use client';

import { useEffect, useState } from 'react';
import { getLastBackup } from '@/features/settings/utils/backup-utils';
import { isAppleTouchDevice, isInstalled } from '@/lib/utils/device';

interface Status {
  installed: boolean;
  offlineReady: boolean;
  protectedStorage: boolean;
  lastBackup: Date | null;
}

/** Shows whether this device is set up to keep the diary safe. */
export function DeviceStatus() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    const check = async () => {
      setStatus({
        installed: isInstalled(),
        offlineReady: Boolean(navigator.serviceWorker?.controller),
        protectedStorage: (await navigator.storage?.persisted?.()) ?? false,
        lastBackup: getLastBackup(),
      });
    };
    check();
  }, []);

  if (!status) return null;

  const rows = [
    { label: 'Added to Home Screen', ok: status.installed, text: status.installed ? 'Yes' : 'Not yet' },
    { label: 'Works offline', ok: status.offlineReady, text: status.offlineReady ? 'Yes' : 'Not yet. Close and reopen the app' },
    { label: 'Protected from automatic clearing', ok: status.protectedStorage, text: status.protectedStorage ? 'Yes' : 'No. Keep regular backups' },
    {
      label: 'Last backup from this device',
      ok: status.lastBackup !== null,
      text: status.lastBackup ? status.lastBackup.toLocaleDateString('en-GB') : 'Never',
    },
  ];

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
      <div>
        <h2 className="font-black uppercase italic tracking-tight text-neutral-800">This Device</h2>
        <p className="text-xs text-neutral-500 mt-1">
          Your diary is stored on this device only. If it is lost without a backup, the diary is gone.
        </p>
      </div>
      <dl className="divide-y divide-neutral-100">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 py-3 text-sm">
            <dt className="font-bold text-neutral-700">{row.label}</dt>
            <dd className={row.ok ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold text-right'}>{row.text}</dd>
          </div>
        ))}
      </dl>
      {isAppleTouchDevice() && !status.installed && (
        <p className="text-sm text-neutral-600">
          To install: open this page in Safari, tap Share, then Add to Home Screen.
        </p>
      )}
    </section>
  );
}
