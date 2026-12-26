'use client';

import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { importData, needsPassword, prepareBackup, saveBackup } from '@/features/settings/utils/backup-utils';
import { logger } from '@/lib/logger';

const MIN_LENGTH = 8;
const field = 'mt-1 w-full rounded-xl border border-neutral-300 bg-white p-3 text-base text-neutral-900';
const primary =
  'min-h-[3rem] rounded-2xl bg-neutral-900 px-5 text-base font-bold text-white disabled:bg-neutral-200 disabled:text-neutral-600';
const secondary = 'min-h-[3rem] rounded-2xl border-2 border-neutral-300 px-5 text-base font-bold text-neutral-900';

type Restore = { file: File; locked: boolean };

export function BackupSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [ready, setReady] = useState<Awaited<ReturnType<typeof prepareBackup>> | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [restore, setRestore] = useState<Restore | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  const canProtect = password.length >= MIN_LENGTH && password === repeat;

  const run = async (work: () => Promise<void>) => {
    setIsWorking(true);
    setMessage(null);
    try {
      await work();
    } catch (error) {
      logger.error('Backup failed', { error });
      setMessage({ text: (error as Error).message || 'That didn’t work. Please try again.', isError: true });
    } finally {
      setIsWorking(false);
    }
  };

  const handlePrepare = (withPassword: boolean) =>
    run(async () => {
      setReady(await prepareBackup(withPassword ? password : null));
      setPassword('');
      setRepeat('');
    });

  const handleSave = () =>
    run(async () => {
      if (!ready || !(await saveBackup(ready))) return;
      setReady(null);
      setMessage({ text: 'Backup saved. Keep a copy somewhere other than this device.', isError: false });
    });

  const handleChooseFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage(null);
    setRestorePassword('');
    const locked = await needsPassword(file);
    setRestore({ file, locked });
    if (!locked) setIsConfirming(true);
  };

  const handleRestore = async () => {
    if (!restore) return;
    try {
      await importData(restore.file, restore.locked ? restorePassword : undefined); // reloads the app when done
    } catch (error) {
      setIsConfirming(false);
      if (!restore.locked) setRestore(null);
      setMessage({ text: `Nothing was changed. ${(error as Error).message}`, isError: true });
    }
  };

  return (
    <section className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm phone:p-4">
      <div>
        <h2 className="text-lg font-black text-neutral-900">Back up your diary</h2>
        <p className="mt-1 text-base text-neutral-700">
          This makes one file with everything in it. Save it to iCloud, Files or a computer.
        </p>
      </div>

      {ready ? (
        <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-base font-bold text-emerald-900">Your backup is ready. Now choose where to keep it.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={handleSave} disabled={isWorking} className={primary}>
              Save backup file
            </button>
            <button type="button" onClick={() => setReady(null)} className={secondary}>
              Discard
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canProtect) handlePrepare(true);
          }}
        >
          <label className="block text-base font-bold text-neutral-900">
            Backup password (at least {MIN_LENGTH} characters)
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={field}
            />
          </label>
          <label className="block text-base font-bold text-neutral-900">
            Type it again
            <input
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              className={field}
            />
          </label>
          {repeat.length >= password.length && repeat !== password && (
            <p className="text-base font-bold text-red-700">The two passwords don’t match.</p>
          )}
          <p className="text-base text-neutral-700">
            <strong>Write the password down.</strong> Nobody can recover it, and without it the backup can’t be opened.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!canProtect || isWorking} className={primary}>
              {isWorking ? 'Please wait…' : 'Make protected backup'}
            </button>
            <button type="button" onClick={() => handlePrepare(false)} disabled={isWorking} className="min-h-[3rem] text-base font-bold text-neutral-700 underline">
              Make one without a password
            </button>
          </div>
          <p className="text-sm text-neutral-600">
            Without a password, anyone who gets the file can read your clients’ details and medical notes.
          </p>
        </form>
      )}

      <div className="space-y-4 border-t border-neutral-200 pt-6">
        <h3 className="text-base font-black text-neutral-900">Restore a backup</h3>
        <p className="text-base text-neutral-700">This replaces everything on this device with what’s in the file.</p>
        <input ref={fileInput} type="file" accept=".json,application/json" onChange={handleChooseFile} className="hidden" />
        {restore?.locked ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setIsConfirming(true);
            }}
          >
            <label className="block text-base font-bold text-neutral-900">
              Password for {restore.file.name}
              <input
                type="password"
                autoComplete="off"
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                className={field}
              />
            </label>
            <div className="flex gap-3">
              <button type="submit" disabled={!restorePassword} className={primary}>
                Restore
              </button>
              <button type="button" onClick={() => setRestore(null)} className={secondary}>
                Don’t restore
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => fileInput.current?.click()} className={secondary}>
            Choose a backup file
          </button>
        )}
      </div>

      {message && (
        <p role="alert" className={`text-base font-bold ${message.isError ? 'text-red-700' : 'text-emerald-800'}`}>
          {message.text}
        </p>
      )}

      {isConfirming && restore && (
        <ConfirmDialog
          title="Replace this diary?"
          confirmLabel="Yes, replace it"
          keepLabel="Keep what’s here"
          isDestructive
          onConfirm={handleRestore}
          onKeep={() => {
            setIsConfirming(false);
            if (!restore.locked) setRestore(null);
          }}
        >
          <p>
            Everything on this device now is replaced by <strong>{restore.file.name}</strong>. This can’t be undone.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
