'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { POSTBOX_URL, PostboxError } from '@/features/online-booking/utils/postbox-client';
import { AlertSwitch } from '@/features/online-booking/components/alert-switch';
import { turnAlertsOff } from '@/features/online-booking/utils/alerts';
import { logger } from '@/lib/logger';
import { useOnlineBookingStore } from '@/stores/online-booking-store';

const field = 'mt-1 w-full rounded-xl border border-neutral-300 bg-white p-3 text-base text-neutral-900';
const main = 'min-h-[3rem] rounded-2xl bg-neutral-900 px-5 text-base font-bold text-white disabled:bg-neutral-200 disabled:text-neutral-600';
const other = 'flex min-h-[3rem] items-center rounded-2xl border-2 border-neutral-300 px-5 text-base font-bold text-neutral-900';

const NOTICE = [
  { minutes: 30, label: '30 minutes' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 240, label: '4 hours' },
  { minutes: 1440, label: '24 hours (no same-day bookings)' },
];
const WEEKS = [2, 4, 8, 12];

/** Switches the client booking page on and off (ADR-029). Hidden in copies built without a postbox. */
export function OnlineBookingSettings() {
  const { config, turnOn, turnOff, saveChoices } = useOnlineBookingStore();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [notice, setNotice] = useState(60);
  const [weeks, setWeeks] = useState(8);
  const [setupCode, setSetupCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!config) return;
    setName(config.shop_name);
    setContact(config.contact);
    setNotice(config.notice_minutes);
    setWeeks(config.weeks_ahead);
  }, [config]);

  if (!POSTBOX_URL) return null;

  const link = config ? `${window.location.origin}/book/#${config.shop_id}` : '';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsWorking(true);
    setMessage(null);
    const choices = { shop_name: name.trim(), contact: contact.trim(), notice_minutes: notice, weeks_ahead: weeks };
    try {
      if (config) await saveChoices(choices);
      else await turnOn(choices, setupCode.trim() || undefined);
      setMessage({ text: config ? 'Saved.' : 'Your booking page is on. Share the link with your clients.', isError: false });
    } catch (error) {
      const code = error instanceof PostboxError ? error.code : 'failed';
      logger.error('Online booking settings failed', { error });
      if (code === 'setup_code') setNeedsCode(true);
      setMessage({
        isError: true,
        text:
          code === 'offline'
            ? 'You’re offline. Connect and try again.'
            : code === 'setup_code'
            ? 'You need a setup code to switch this on. Check it and try again.'
            : 'That didn’t work. Please try again.',
      });
    } finally {
      setIsWorking(false);
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `Book with ${config?.shop_name}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setMessage({ text: 'Link copied.', isError: false });
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage({ text: 'The link couldn’t be shared.', isError: true });
    }
  };

  return (
    <section className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm phone:p-4">
      <div>
        <h2 className="text-lg font-black text-neutral-900">Let clients book online</h2>
        <p className="mt-1 text-base text-neutral-700">
          Clients pick a free time from your link, and you accept or decline each one. Only your free times, treatments and
          prices go online. Your diary and client list stay on this device.
        </p>
      </div>

      {config && (
        <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-base font-bold text-emerald-900">Your booking page is on</p>
          <p className="break-all text-base text-neutral-900">{link}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={handleShare} className={main}>
              Share the link
            </button>
            <a href={link} target="_blank" rel="noopener noreferrer" className={other}>
              See your page
            </a>
          </div>
        </div>
      )}

      {config && !config.contact && (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base font-bold text-neutral-900">
          Clients can’t see how to contact you yet. Add a phone number or email below and save.
        </p>
      )}
      {config && <AlertSwitch />}

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-base font-bold text-neutral-900">
          Name clients will see
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
        <label className="block text-base font-bold text-neutral-900">
          Phone or email clients can contact you on
          <input required maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} className={field} />
          <span className="text-sm font-normal text-neutral-600">Anyone with your booking link can see this.</span>
        </label>
        <label className="block text-base font-bold text-neutral-900">
          Least warning you need
          <select value={notice} onChange={(e) => setNotice(Number(e.target.value))} className={field}>
            {NOTICE.map((n) => (
              <option key={n.minutes} value={n.minutes}>
                {n.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-base font-bold text-neutral-900">
          How far ahead clients can book
          <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className={field}>
            {WEEKS.map((n) => (
              <option key={n} value={n}>
                {n} weeks
              </option>
            ))}
          </select>
        </label>
        {needsCode && !config && (
          <label className="block text-base font-bold text-neutral-900">
            Setup code
            <input required value={setupCode} onChange={(e) => setSetupCode(e.target.value)} className={field} />
          </label>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={isWorking || !name.trim() || !contact.trim()} className={main}>
            {isWorking ? 'Please wait…' : config ? 'Save changes' : 'Switch on online booking'}
          </button>
          {config && (
            <button type="button" onClick={() => setIsClosing(true)} className={`${other} text-red-700`}>
              Switch off
            </button>
          )}
        </div>
      </form>

      {message && (
        <p role="alert" className={`text-base font-bold ${message.isError ? 'text-red-700' : 'text-emerald-800'}`}>
          {message.text}
        </p>
      )}

      {isClosing && (
        <ConfirmDialog
          title="Switch off online booking?"
          confirmLabel="Yes, switch it off"
          keepLabel="Keep it on"
          isDestructive
          failureMessage="Your page is still on. Check you’re online and try again."
          onConfirm={async () => {
            await turnAlertsOff().catch(() => {}); // alerts come back when it is switched on again
            await turnOff();
            setIsClosing(false);
            setMessage({ text: 'Online booking is off.', isError: false });
          }}
          onKeep={() => setIsClosing(false)}
        >
          <p>Your link and any links clients have stop working for good. Requests you haven’t answered are deleted.</p>
          <p>Bookings already in your diary stay. Switching on again makes a new link.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
