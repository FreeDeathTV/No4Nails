'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { getLocalDb } from '@/db';
import { useAppStore } from '@/stores/app-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { useClientStore } from '@/stores/client-store';
import { useOnlineBookingStore } from '@/stores/online-booking-store';

const WORD = 'DELETE';

/** For clearing out practice bookings before using the diary for real. */
export function StartAgain() {
  const [isAsking, setIsAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [isDone, setIsDone] = useState(false);

  const handleErase = async () => {
    const { rows } = await getLocalDb().query('SELECT online_request_id AS id FROM appointments WHERE online_request_id IS NOT NULL');
    await getLocalDb().transaction(async (tx) => {
      for (const table of ['client_notes', 'appointment_notes', 'appointment_colours', 'appointment_treatments', 'appointments', 'clients']) {
        await tx.exec(`DELETE FROM ${table}`);
      }
    });
    useAppStore.getState().forgetAllClients();
    void useOnlineBookingStore.getState().forget(rows.map((row) => row.id));
    await Promise.all([useClientStore.getState().fetchClients(), useCalendarStore.getState().fetchAppointments()]);
    setIsAsking(false);
    setTyped('');
    setIsDone(true);
  };

  return (
    <details className="rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <summary className="min-h-[3.25rem] cursor-pointer p-6 text-lg font-black text-neutral-900 phone:p-4">Start again</summary>
      <div className="space-y-4 px-6 pb-6 phone:px-4">
        <p className="text-base text-neutral-700">
          Deletes every client, booking, note and payment on this device. Your treatments, prices, colours and settings stay.
          Make a backup first if you might want any of it.
        </p>
        <label className="block text-base font-bold text-neutral-900">
          Type {WORD} to unlock the button
          <input
            value={typed}
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
            className="mt-1 w-full rounded-xl border border-neutral-300 p-3 text-base"
          />
        </label>
        <button
          type="button"
          disabled={typed.trim().toUpperCase() !== WORD}
          onClick={() => setIsAsking(true)}
          className="min-h-[3rem] rounded-2xl bg-red-700 px-5 text-base font-bold text-white disabled:bg-neutral-200 disabled:text-neutral-600"
        >
          Delete all clients and bookings
        </button>
        {isDone && (
          <p role="status" className="text-base font-bold text-emerald-800">
            Done. Your diary is empty.
          </p>
        )}
      </div>
      {isAsking && (
        <ConfirmDialog
          title="Delete everything?"
          confirmLabel="Yes, delete it all"
          keepLabel="Keep my diary"
          isDestructive
          onConfirm={handleErase}
          onKeep={() => setIsAsking(false)}
        >
          <p>All clients, bookings, notes and takings on this device go for good. This can’t be undone.</p>
        </ConfirmDialog>
      )}
    </details>
  );
}
