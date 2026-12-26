'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { shareCalendarFile } from '@/features/bookings/utils/share-calendar-file';
import { TimePicker } from '@/features/online-booking/components/time-picker';
import { postbox, PostboxError, type PublicMenu, type RequestStatus } from '@/features/online-booking/utils/postbox-client';
import { hash, randomCode } from '@/features/online-booking/utils/seal';
import { clock, explain, pounds } from '@/features/online-booking/utils/show';

const EVERY = 30_000;
const main = 'min-h-[3rem] w-full rounded-2xl bg-neutral-900 px-4 text-base font-bold text-white disabled:opacity-60';
const other = 'min-h-[3rem] w-full rounded-2xl border-2 border-neutral-400 px-4 text-base font-bold text-neutral-900';

const STATUS: Record<RequestStatus, { title: string; text: string; style: string }> = {
  pending: { title: 'Waiting for an answer', text: 'Your nail tech has your request. Check back here for the answer.', style: 'border-amber-400 bg-amber-50' },
  confirmed: { title: 'You’re booked', text: 'See you then.', style: 'border-emerald-500 bg-emerald-50' },
  declined: { title: 'That time isn’t possible', text: 'Sorry about that. You can ask for another time.', style: 'border-neutral-400 bg-white' },
  withdrawn: { title: 'Request withdrawn', text: 'Nothing is booked.', style: 'border-neutral-400 bg-white' },
  cancel_requested: { title: 'Cancelling', text: 'Your nail tech has been told you can’t come.', style: 'border-amber-400 bg-amber-50' },
  cancelled: { title: 'Cancelled', text: 'This visit is no longer booked.', style: 'border-neutral-400 bg-white' },
};

interface VisitStatusProps {
  shop: string;
  id: string;
  secret: string;
  menu: PublicMenu;
  reloadMenu: () => Promise<void>;
}

export function VisitStatus({ shop, id, secret, menu, reloadMenu }: VisitStatusProps) {
  const [visit, setVisit] = useState<{ status: RequestStatus; start: string; treatments: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [newStart, setNewStart] = useState<Date | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  const show = useMemo(() => clock(menu.timezone), [menu.timezone]);

  const load = useCallback(async () => {
    try {
      setVisit(await postbox.getRequest(shop, id, secret));
      setProblem(null);
    } catch (error) {
      const code = error instanceof PostboxError ? error.code : 'failed';
      setProblem(code === 'not_found' ? 'These details have been cleared, or the link is incomplete.' : explain(code));
    }
  }, [shop, id, secret]);

  useEffect(() => {
    load();
    const refresh = () => document.visibilityState === 'visible' && load();
    const timer = setInterval(refresh, EVERY);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const bookAgain = (
    <a href={`#${shop}`} className={`${other} flex items-center justify-center`}>
      Book another time
    </a>
  );
  const alert = problem && (
    <p role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-4 text-base font-bold text-red-800">
      {problem}
    </p>
  );
  if (!visit) return <div className="space-y-4">{alert || <p role="status">Loading…</p>}{problem && bookAgain}</div>;

  const start = new Date(visit.start);
  const isPast = start < new Date();
  const treatments = menu.treatments.filter((t) => visit.treatments.includes(t.id));
  const minutes = treatments.reduce((sum, t) => sum + t.minutes, 0);
  const status =
    isPast && visit.status === 'pending'
      ? { title: 'Not answered in time', text: 'Nothing is booked. Please contact your nail tech.', style: STATUS.declined.style }
      : STATUS[visit.status];

  const handleCancel = async () => {
    await postbox.setStatus(shop, id, secret, visit.status === 'pending' ? 'withdrawn' : 'cancel_requested');
    setIsAsking(false);
    await load();
  };

  const handleMove = async () => {
    if (!newStart) return;
    setIsSending(true);
    setProblem(null);
    const newId = randomCode();
    const newSecret = randomCode();
    try {
      await postbox.ask(
        shop,
        { id: newId, linkHash: await hash(newSecret), treatments: visit.treatments, start: newStart.toISOString(), replaces: id },
        secret
      );
      window.location.hash = `${shop}/${newId}/${newSecret}`;
      window.scrollTo(0, 0);
    } catch (error) {
      setProblem(explain(error instanceof PostboxError ? error.code : 'failed'));
      setNewStart(null);
      await reloadMenu();
      setIsSending(false);
    }
  };

  const handleKeepLink = async () => {
    const { origin, pathname, hash } = window.location;
    const url = `${origin}${pathname}${hash}`; // without ?preview, which is only for the nail tech
    try {
      if (navigator.share) await navigator.share({ title: `Appointment at ${menu.name}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setIsLinkCopied(true);
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setProblem('The link couldn’t be shared. Copy it from the address bar.');
    }
  };

  return (
    <div className="space-y-4">
      <div role="status" className={`rounded-2xl border-2 p-5 text-neutral-900 ${status.style}`}>
        <h2 className="text-2xl font-black">{status.title}</h2>
        <p className="mt-1 text-base">{status.text}</p>
        <p className="mt-4 text-lg font-bold">
          {show.longDay(start)} at {show.time(start)}
        </p>
        {treatments.length > 0 && (
          <p className="text-base">
            {treatments.map((t) => t.name).join(', ')}, {pounds(treatments.reduce((sum, t) => sum + t.pence, 0))}
          </p>
        )}
      </div>
      {alert}

      {!isPast && (visit.status === 'pending' || visit.status === 'confirmed') && !isMoving && (
        <>
          <div className="rounded-2xl bg-neutral-100 p-4">
            <p className="mb-3 text-base text-neutral-900">
              <strong>Keep this link.</strong> It’s the only way back to this page, and anyone who has it can cancel for you.
            </p>
            <button type="button" onClick={handleKeepLink} className={main}>
              {isLinkCopied ? 'Link copied' : 'Save or send the link'}
            </button>
          </div>
          {visit.status === 'confirmed' && (
            <>
              <button
                type="button"
                className={other}
                onClick={() =>
                  shareCalendarFile({
                    id, clientName: '', start, minutes, treatments: treatments.map((t) => t.name), pricePence: 0,
                  }).catch(() => setProblem('The calendar file couldn’t be shared.'))
                }
              >
                Add to my calendar
              </button>
              {treatments.length === visit.treatments.length && (
                <button type="button" className={other} onClick={() => { setIsMoving(true); reloadMenu(); }}>
                  Change the time
                </button>
              )}
            </>
          )}
          <button type="button" className={`${other} border-red-300 text-red-800`} onClick={() => setIsAsking(true)}>
            {visit.status === 'pending' ? 'Withdraw this request' : 'I can’t come'}
          </button>
        </>
      )}

      {isMoving && (
        <section className="space-y-4">
          <h2 className="text-xl font-black text-neutral-900">Pick a new time</h2>
          <p className="text-base text-neutral-800">You keep your current time until your nail tech accepts the new one.</p>
          <TimePicker menu={menu} minutes={minutes} value={newStart} onChange={setNewStart} />
          <button type="button" onClick={handleMove} disabled={!newStart || isSending} className={main}>
            {newStart ? `Ask for ${show.day(newStart)} at ${show.time(newStart)}` : 'Pick a time'}
          </button>
          <button type="button" onClick={() => setIsMoving(false)} className={other}>
            Keep my current time
          </button>
        </section>
      )}

      {['declined', 'withdrawn', 'cancelled'].includes(visit.status) && bookAgain}

      {isAsking && (
        <ConfirmDialog
          title={visit.status === 'pending' ? 'Withdraw this request?' : 'Cancel your visit?'}
          confirmLabel={visit.status === 'pending' ? 'Yes, withdraw it' : 'Yes, I can’t come'}
          keepLabel={visit.status === 'pending' ? 'Keep my request' : 'Keep my visit'}
          isDestructive
          onConfirm={handleCancel}
          onKeep={() => setIsAsking(false)}
        >
          <p>
            {show.longDay(start)} at {show.time(start)} may go to someone else.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
