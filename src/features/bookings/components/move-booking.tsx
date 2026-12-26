'use client';

import { useEffect, useMemo, useState } from 'react';
import { format, isValid, parse } from 'date-fns';
import { X } from 'lucide-react';
import { Portal } from '@/components/ui/portal';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';
import { generateSlotsForDay } from '@/features/bookings/utils/generate-slots';
import type { SchedulableAppointment } from '@/lib/types/appointment-types';
import type { Treatment } from '@/lib/types/treatment-types';
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';

const field = 'mt-1 w-full rounded-xl border border-neutral-300 bg-white p-3 text-base text-neutral-900';

interface MoveBookingProps {
  booking: BookingWithDetails;
  minutes: number;
  onMoved: (start: Date) => void;
  onClose: () => void;
}

/** Changes when a booking is. It stays the same booking, with its notes, colours and prices. */
export function MoveBooking({ booking, minutes, onMoved, onClose }: MoveBookingProps) {
  const current = new Date(booking.start_time as Date | string);
  const settings = useSettingsStore((state) => state.settings);
  const appointments = useCalendarStore((state) => state.appointments);
  const { moveAppointment } = useBookingMutations();

  const [day, setDay] = useState(format(current, 'yyyy-MM-dd'));
  const [time, setTime] = useState(format(current, 'HH:mm'));
  const [isClashAgreed, setIsClashAgreed] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Runs before the booking underneath hears the key, so Escape closes only this.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const others = useMemo(() => appointments.filter((a) => a.id !== booking.id), [appointments, booking.id]);
  const buffer = booking.buffer_duration_minutes ?? 0;

  const slots = useMemo(() => {
    const date = parse(day, 'yyyy-MM-dd', new Date());
    if (!isValid(date)) return [];
    const name = format(date, 'EEEE').toLowerCase() as (typeof settings.working_days)[number];
    if (!settings.working_days.includes(name)) return [];
    return generateSlotsForDay(
      date,
      { service_duration_minutes: minutes } as Treatment,
      others as unknown as SchedulableAppointment[],
      settings,
      buffer
    );
  }, [day, minutes, others, settings, buffer]);

  const start = parse(`${day} ${time}`, 'yyyy-MM-dd HH:mm', new Date());
  const isReady = isValid(start);
  const isSame = isReady && start.getTime() === current.getTime();
  const inTheWay = isReady
    ? others.find((a) => isSlotClashing(start, minutes, buffer, [a as unknown as SchedulableAppointment]))
    : undefined;

  const change = (update: () => void) => {
    update();
    setIsClashAgreed(false); // agreed for one time only
    setProblem(null);
  };

  const handleMove = async () => {
    setIsWorking(true);
    setProblem(null);
    try {
      await moveAppointment(booking.id, start, isClashAgreed);
      onMoved(start);
    } catch (error) {
      setProblem((error as Error).message || 'The booking wasn’t moved. Please try again.');
      setIsWorking(false);
    }
  };

  return (
    <Portal>
      <div
        className="sheet-backdrop fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget && !isWorking) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change date or time"
          className="sheet max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-2xl"
        >
          <div className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black tracking-tight text-neutral-900">Change date or time</h2>
              <button type="button" aria-label="Close" onClick={onClose} className="p-3 text-neutral-500">
                <X size={20} />
              </button>
            </div>
            <p className="text-base text-neutral-700">
              Now: {format(current, 'EEEE d MMMM')} at {format(current, 'h:mm a')}
            </p>

            <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
              <label className="block min-w-0 text-base font-bold text-neutral-900">
                New date
                <input type="date" value={day} onChange={(e) => change(() => setDay(e.target.value))} className={field} />
              </label>
              <label className="block min-w-0 text-base font-bold text-neutral-900">
                New time
                <input type="time" value={time} onChange={(e) => change(() => setTime(e.target.value))} className={field} />
              </label>
            </div>

            <div>
              <p className="mb-2 text-base font-bold text-neutral-900">
                {slots.length > 0 ? 'Free times that day' : 'No free times in your working hours that day'}
              </p>
              <div className="grid max-h-56 phone:max-h-44 grid-cols-3 gap-2 overflow-y-auto">
                {slots.map((slot) => {
                  const value = format(slot, 'HH:mm');
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={value === time}
                      onClick={() => change(() => setTime(value))}
                      className={`min-h-[2.75rem] rounded-xl border-2 text-base font-bold ${
                        value === time ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-900'
                      }`}
                    >
                      {format(slot, 'h:mm a')}
                    </button>
                  );
                })}
              </div>
            </div>

            {inTheWay && !isSame && (
              <div className="space-y-2 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
                <p role="alert" className="text-base font-bold text-neutral-900">
                  That runs into {inTheWay.is_personal ? 'your personal time' : `${inTheWay.client_name ?? 'another client'}’s booking`} at{' '}
                  {format(new Date(inTheWay.start_time as Date | string), 'h:mm a')}.
                </p>
                <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 text-base font-bold text-neutral-900">
                  <input type="checkbox" checked={isClashAgreed} onChange={(e) => setIsClashAgreed(e.target.checked)} className="h-6 w-6" />
                  Double book anyway
                </label>
              </div>
            )}
            {isReady && !isSame && start < new Date() && (
              <p className="text-base font-bold text-neutral-900">This time has already passed.</p>
            )}
            {problem && (
              <p role="alert" className="text-base font-bold text-red-700">
                {problem}
              </p>
            )}

            <button
              type="button"
              onClick={handleMove}
              disabled={!isReady || isSame || isWorking || (Boolean(inTheWay) && !isClashAgreed)}
              className="min-h-[3rem] w-full rounded-2xl bg-neutral-900 px-4 text-base font-bold text-white disabled:bg-neutral-200 disabled:text-neutral-600"
            >
              {isWorking
                ? 'Please wait…'
                : isReady && !isSame
                ? `Move to ${format(start, 'EEE d MMM')}, ${format(start, 'h:mm a')}`
                : 'Pick a new date or time'}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
