'use client';

import { useEffect, useState } from 'react';

/** Registers offline support, and offers new versions without interrupting an appointment. */
export function UpdateNotice() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        const offer = (worker: ServiceWorker | null) => {
          if (worker?.state === 'installed' && navigator.serviceWorker.controller) setWaiting(worker);
        };
        offer(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => offer(worker));
        });
      })
      .catch(() => {});
  }, []);

  if (!waiting) return null;

  const update = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting.postMessage('activate');
  };

  return (
    <div className="fixed bottom-4 right-4 phone:left-4 phone:justify-between phone:bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex items-center gap-4 rounded-2xl bg-neutral-900 p-4 text-sm text-white shadow-xl">
      A new version is ready.
      <button type="button" onClick={update} className="rounded-xl bg-white px-4 py-2 font-bold text-neutral-900">
        Update
      </button>
    </div>
  );
}
