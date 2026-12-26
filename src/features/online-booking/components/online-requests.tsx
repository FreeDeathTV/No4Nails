'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { getLocalDb } from '@/db';
import { SendToClient } from '@/features/bookings/components/send-to-client';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { clientMessage, internationalNumber, type BookingDetails } from '@/features/bookings/utils/client-message';
import { PostboxError } from '@/features/online-booking/utils/postbox-client';
import { pounds } from '@/features/online-booking/utils/show';
import { logger } from '@/lib/logger';
import { useClientStore } from '@/stores/client-store';
import { useOnlineBookingStore, type BookingRequest } from '@/stores/online-booking-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTreatmentStore } from '@/stores/treatment-store';

const main = 'min-h-[3rem] flex-1 rounded-2xl bg-neutral-900 px-4 text-base font-bold text-white disabled:opacity-60';
const other = 'min-h-[3rem] flex-1 rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 disabled:opacity-60';

type Tell = { booking: BookingDetails; phone: string; message: string; hasVisit: boolean };

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((word) => word[0]).join('').slice(0, 3).toUpperCase() || '?';

async function findVisit(requestId: string): Promise<string | undefined> {
  const { rows } = await getLocalDb().query(
    `SELECT id FROM appointments WHERE online_request_id = $1 AND booking_status <> 'cancelled'`,
    [requestId]
  );
  return rows[0]?.id;
}

/** Requests from the client booking page. Nothing reaches the diary until she accepts it. */
export function OnlineRequests({ onChange }: { onChange: () => void }) {
  const { config, requests, lastSync, problem, answer, sync } = useOnlineBookingStore();
  const { clients, fetchClients, addClient } = useClientStore();
  const treatments = useTreatmentStore((state) => state.treatments);
  const settings = useSettingsStore((state) => state.settings);
  const { createAppointment, updateAppointment } = useBookingMutations();

  const [workingOn, setWorkingOn] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [clash, setClash] = useState<BookingRequest | null>(null);
  const [declining, setDeclining] = useState<BookingRequest | null>(null);
  const [tell, setTell] = useState<Tell | null>(null);
  const isOn = config !== null;

  useEffect(() => {
    if (isOn) sync();
  }, [isOn, sync]);

  if (!config) return null;

  const link = `${window.location.origin}/book/#${config.shop_id}`;
  const chosenFor = (request: BookingRequest) => treatments.filter((t) => request.treatments.includes(t.id));
  const knownClient = (request: BookingRequest) => {
    const number = internationalNumber(request.details?.phone);
    return number ? clients.find((c) => internationalNumber(c.phone) === number) : undefined;
  };
  const describe = (request: BookingRequest): BookingDetails => ({
    id: request.id,
    clientName: request.details?.name ?? '',
    start: new Date(request.start_time),
    minutes: chosenFor(request).reduce((sum, t) => sum + t.service_duration_minutes, 0),
    treatments: chosenFor(request).map((t) => t.name),
    pricePence: chosenFor(request).reduce((sum, t) => sum + Number(t.price_default), 0),
  });

  const work = async (request: BookingRequest, job: () => Promise<void>) => {
    setWorkingOn(request.id);
    setMessage(null);
    try {
      await job();
    } catch (error) {
      logger.error('Booking request failed', { error });
      setMessage(
        error instanceof PostboxError && error.code === 'offline'
          ? 'You’re offline. Please try again when you’re connected.'
          : (error as Error).message || 'That didn’t work. Please try again.'
      );
    } finally {
      setWorkingOn(null);
      onChange();
    }
  };

  const handleAccept = (request: BookingRequest, allowClash = false) =>
    work(request, async () => {
      const { details } = request;
      if (!details) return;
      if (chosenFor(request).length !== request.treatments.length) {
        throw new Error('One of these treatments is no longer on your price list, so please contact the client.');
      }
      const movedFrom = request.replaces ? await findVisit(request.replaces) : undefined;

      if (!knownClient(request)) {
        await addClient({ name: details.name, initials: initialsOf(details.name), phone: details.phone } as Parameters<typeof addClient>[0]);
      }
      const number = internationalNumber(details.phone);
      const client = useClientStore.getState().clients.find((c) => internationalNumber(c.phone) === number);
      if (!client) throw new Error('The client couldn’t be saved. Please try again.');

      try {
        await createAppointment({
          client_id: client.id,
          treatment_ids: request.treatments,
          start_time: request.start_time,
          buffer_duration_minutes: settings.default_buffer,
          status: 'confirmed',
          notes: details.message || undefined,
          online_request_id: request.id,
          moved_from_id: movedFrom,
          allow_clash: allowClash,
        });
      } catch (error) {
        if (!allowClash && (error as Error).message.startsWith('That time is already taken')) return setClash(request);
        throw error;
      }

      try {
        await answer(request.id, 'confirmed');
      } catch (error) {
        // It is safely in the diary. The next sync tells the postbox, unless the client has just changed their mind.
        if (error instanceof PostboxError && error.code === 'not_now') {
          setMessage(`${details.name} withdrew just before you accepted. The booking is in your diary, so cancel it if it isn’t needed.`);
          return;
        }
      }
      const booking = describe(request);
      setTell({ booking, phone: details.phone, message: clientMessage(booking), hasVisit: true });
    });

  const handleDecline = async (request: BookingRequest) => {
    await answer(request.id, 'declined');
    setDeclining(null);
    const booking = describe(request);
    if (!request.details) return;
    setTell({
      booking,
      phone: request.details.phone,
      hasVisit: false,
      message: `Hi ${request.details.name.split(/\s+/)[0]}, sorry, I can’t do ${format(booking.start, 'EEEE d MMMM')} at ${format(
        booking.start,
        'h:mm a'
      )}. You can pick another time here: ${link}`,
    });
  };

  const handleTakeOff = (request: BookingRequest) =>
    work(request, async () => {
      const visit = await findVisit(request.id);
      if (visit) await updateAppointment(visit, { status: 'cancelled' });
      await answer(request.id, 'cancelled').catch((error) => {
        if (!visit) throw error; // otherwise the next sync passes it on
      });
    });

  return (
    <section aria-label="Online booking requests" className="space-y-3">
      <h2 className="text-lg font-black text-neutral-900">
        {requests.length === 0 ? 'No booking requests waiting' : `Booking requests (${requests.length})`}
      </h2>

      {(problem || message) && (
        <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base font-bold text-neutral-900">
          {message ??
            (problem === 'offline'
              ? `Can’t reach online booking right now, so new requests may be missing.${lastSync ? ` Last checked ${format(lastSync, 'h:mm a')}.` : ''}`
              : problem === 'not_found'
              ? 'Your booking page is no longer online. Switch it off and on again in Settings.'
              : 'Online booking hit a problem, so new requests may be missing. It will try again by itself.')}
        </p>
      )}

      {requests.map((request) => {
        const { details, status } = request;
        const known = knownClient(request);
        const booking = describe(request);
        const isWorking = workingOn === request.id;
        const isCancelling = status === 'cancel_requested';
        return (
          <article key={request.id} className="space-y-3 rounded-3xl border-2 border-neutral-900 bg-white p-5">
            <div>
              <p className="text-sm font-bold text-neutral-600">
                {isCancelling ? 'Can’t come' : request.replaces ? 'Wants to change the time' : 'New request'}
              </p>
              <h3 className="text-xl font-black text-neutral-900">{details?.name ?? 'Can’t be read on this device'}</h3>
              <p className="text-base font-bold text-neutral-900">
                {format(booking.start, 'EEEE d MMMM')} at {format(booking.start, 'h:mm a')}
              </p>
              <p className="text-base text-neutral-700">
                {booking.treatments.join(', ')} ({booking.minutes} mins, {pounds(booking.pricePence)})
              </p>
            </div>
            {details ? (
              <div className="space-y-1 text-base text-neutral-900">
                <p>
                  <a href={`tel:${details.phone.replace(/[^\d+]/g, '')}`} className="font-bold underline">
                    {details.phone}
                  </a>{' '}
                  {known ? `(already a client: ${known.name})` : '(new client)'}
                </p>
                {details.message && <p className="whitespace-pre-wrap rounded-xl bg-neutral-100 p-3">{details.message}</p>}
              </div>
            ) : (
              <p className="text-base text-neutral-900">It was locked for a different device, so you can only decline it.</p>
            )}
            <div className="flex flex-wrap gap-3">
              {isCancelling ? (
                <>
                  <button type="button" disabled={isWorking} onClick={() => work(request, () => answer(request.id, 'confirmed'))} className={other}>
                    Keep it booked
                  </button>
                  <button type="button" disabled={isWorking} onClick={() => handleTakeOff(request)} className={main}>
                    Take off the diary
                  </button>
                </>
              ) : (
                <>
                  <button type="button" disabled={isWorking} onClick={() => setDeclining(request)} className={other}>
                    Decline
                  </button>
                  {details && (
                    <button type="button" disabled={isWorking} onClick={() => handleAccept(request)} className={main}>
                      {isWorking ? 'Please wait…' : 'Accept'}
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        );
      })}

      {declining && (
        <ConfirmDialog
          title="Decline this request?"
          confirmLabel="Yes, decline it"
          keepLabel="Go back"
          isDestructive
          onConfirm={() => handleDecline(declining)}
          onKeep={() => setDeclining(null)}
        >
          <p>
            {declining.details?.name ?? 'The client'} will see that this time isn’t possible, and the time is free again.
            {declining.replaces && ' Their current booking stays as it is.'}
          </p>
        </ConfirmDialog>
      )}

      {clash && (
        <ConfirmDialog
          title="That time has gone"
          confirmLabel="Double book anyway"
          keepLabel="Go back"
          onConfirm={async () => {
            setClash(null);
            await handleAccept(clash, true);
          }}
          onKeep={() => setClash(null)}
        >
          <p>Something else is in your diary then. Go back and decline, or double book.</p>
        </ConfirmDialog>
      )}

      {tell && (
        <SendToClient
          booking={tell.booking}
          phone={tell.phone}
          text={tell.message}
          title={tell.hasVisit ? 'Booked. Let them know?' : 'Declined. Let them know?'}
          hasCalendarFile={tell.hasVisit}
          onClose={() => {
            setTell(null);
            fetchClients();
          }}
        />
      )}
    </section>
  );
}
