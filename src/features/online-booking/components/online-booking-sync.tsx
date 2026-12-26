'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCalendarStore } from '@/stores/calendar-store';
import { useOnlineBookingStore } from '@/stores/online-booking-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTreatmentStore } from '@/stores/treatment-store';

const EVERY = 45_000;

/** Keeps free times up to date and collects requests while the app is on screen. */
export function OnlineBookingSync() {
  const pathname = usePathname();
  const router = useRouter();
  const isOn = useOnlineBookingStore((state) => state.config !== null);
  const count = useOnlineBookingStore((state) => state.requests.length);

  useEffect(() => {
    useOnlineBookingStore.getState().load();
  }, []);

  // She tapped an alert while the app was already open.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data !== 'show-requests') return;
      router.push('/bookings/');
      useOnlineBookingStore.getState().sync();
    };
    navigator.serviceWorker?.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', handleMessage);
  }, [router]);

  useEffect(() => {
    if (!isOn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      if (document.visibilityState === 'visible') useOnlineBookingStore.getState().sync();
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 1000);
    };

    // Every booking change passes through one of these. Compared by content, because syncing re-reads the diary.
    const diary = () => JSON.stringify(useCalendarStore.getState().appointments);
    let lastDiary = diary();
    const stopWatching = [
      useCalendarStore.subscribe((state, previous) => {
        if (state.appointments === previous.appointments) return;
        const next = diary();
        if (next !== lastDiary) soon();
        lastDiary = next;
      }),
      useTreatmentStore.subscribe((state, previous) => state.treatments !== previous.treatments && soon()),
      useSettingsStore.subscribe((state, previous) => state.settings !== previous.settings && soon()),
    ];

    sync();
    const interval = setInterval(sync, EVERY);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      stopWatching.forEach((stop) => stop());
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, [isOn]);

  if (count === 0 || pathname.startsWith('/bookings')) return null;

  return (
    <div role="status" className="m-4 ml-20 phone:ml-4">
      <Link
        href="/bookings/"
        className="flex min-h-[3rem] items-center justify-between gap-4 rounded-2xl bg-neutral-900 p-4 text-base font-bold text-white"
      >
        <span>{count === 1 ? '1 booking request needs an answer' : `${count} booking requests need an answer`}</span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
