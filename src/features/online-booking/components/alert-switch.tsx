'use client';

import { useEffect, useState } from 'react';
import { alertsAreOn, turnAlertsOff, turnAlertsOn } from '@/features/online-booking/utils/alerts';
import { logger } from '@/lib/logger';
import { isAppleTouchDevice, isInstalled } from '@/lib/utils/device';

type State = 'checking' | 'on' | 'off' | 'blocked' | 'install-first' | 'unsupported';

async function readState(): Promise<State> {
  if (isAppleTouchDevice() && !isInstalled()) return 'install-first';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return (await alertsAreOn()) ? 'on' : 'off';
}

const TEXT: Partial<Record<State, string>> = {
  on: 'This device gets an alert when a client asks for a time or can’t come, even with the app closed.',
  off: 'Requests only show while the app is open. Turn on alerts so you don’t miss one.',
  blocked: 'Alerts are blocked for this app. Allow notifications for it in your device’s settings, then come back.',
  'install-first': 'To get alerts, add this app to your Home Screen first and open it from there.',
  unsupported: 'This browser can’t show alerts, so check the app for new requests.',
};

/** Alerts are per device, so a phone can have them on while an iPad stays quiet. */
export function AlertSwitch() {
  const [state, setState] = useState<State>('checking');
  const [isWorking, setIsWorking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    readState().then(setState).catch(() => setState('unsupported'));
  }, []);

  if (state === 'checking') return null;

  const handleChange = async () => {
    setIsWorking(true);
    setHasFailed(false);
    try {
      if (state === 'on') await turnAlertsOff();
      else await turnAlertsOn();
    } catch (error) {
      logger.error('Alerts could not be changed', { error });
      setHasFailed(Notification.permission !== 'denied');
    }
    setState(await readState());
    setIsWorking(false);
  };

  return (
    <div className="space-y-2 rounded-2xl border border-neutral-300 p-4">
      <p className="text-base font-bold text-neutral-900">{state === 'on' ? 'Alerts are on' : 'Alerts for new requests'}</p>
      <p className="text-base text-neutral-700">{TEXT[state]}</p>
      {(state === 'on' || state === 'off') && (
        <button
          type="button"
          onClick={handleChange}
          disabled={isWorking}
          className={`min-h-[3rem] rounded-2xl px-5 text-base font-bold ${
            state === 'on' ? 'border-2 border-neutral-300 text-neutral-900' : 'bg-neutral-900 text-white'
          }`}
        >
          {isWorking ? 'Please wait…' : state === 'on' ? 'Turn off alerts' : 'Turn on alerts'}
        </button>
      )}
      {hasFailed && (
        <p role="alert" className="text-base font-bold text-red-700">
          Alerts weren’t changed. Check you’re online and try again.
        </p>
      )}
    </div>
  );
}
