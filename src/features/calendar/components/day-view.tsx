'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMinutes, format, isSameDay, isToday, startOfDay } from 'date-fns';
import { BookingCard } from '@/features/bookings/components/booking-card';
import { layoutDay } from '@/features/calendar/utils/day-layout';
import { cn } from '@/lib/utils/cn';
import { useSettingsStore } from '@/stores/settings-store';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

const HOUR_HEIGHT = 80;
const SWIPE_DISTANCE = 70;

interface DayViewProps {
  date: Date;
  bookings: BookingWithDetails[];
  /** The booking to point out, when arriving from the bookings list. */
  shownId?: string;
  onDateChange: (date: Date) => void;
  onSelectSlot: (slot: Date) => void;
}

const px = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;
const hourOf = (time: string | undefined, fallback: number) => parseInt(time ?? '', 10) || fallback;

/** One day as a timeline, with each booking drawn to its real length. For phones. */
export function DayView({ date, bookings, shownId, onDateChange, onSelectSlot }: DayViewProps) {
  const settings = useSettingsStore((state) => state.settings);
  const [openId, setOpenId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const today = useMemo(
    () => bookings.filter((b) => b.start_time && isSameDay(new Date(b.start_time as Date | string), date)),
    [bookings, date]
  );
  const allDay = today.filter((b) => b.is_all_day);
  const blocks = useMemo(() => layoutDay(today.filter((b) => !b.is_all_day)), [today]);

  // Opening hours, stretched so an early or late booking is never hidden.
  const firstHour = Math.min(hourOf(settings.opening_time, 9), ...blocks.map((b) => Math.floor(b.startMinute / 60)));
  const lastHour = Math.min(
    24,
    Math.max(
      hourOf(settings.closing_time, 17),
      ...blocks.map((b) => Math.ceil((b.startMinute + b.serviceMinutes + b.bufferMinutes) / 60))
    )
  );
  const hours = Array.from({ length: Math.max(1, lastHour - firstHour) }, (_, i) => firstHour + i);
  const isClosed = !settings.working_days?.some((day) => day === format(date, 'EEEE').toLowerCase());
  const open = today.find((b) => b.id === openId);
  const nowMinute = now.getHours() * 60 + now.getMinutes() - firstHour * 60;

  return (
    <div
      className="bg-white pb-6"
      onTouchStart={(e) => {
        touchStart.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      }}
      onTouchEnd={(e) => {
        if (!touchStart.current || openId) return;
        const dx = e.changedTouches[0].clientX - touchStart.current.x;
        const dy = e.changedTouches[0].clientY - touchStart.current.y;
        if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 2) onDateChange(addDays(date, dx < 0 ? 1 : -1));
      }}
    >
      <div className="flex items-baseline justify-between px-4 py-3">
        <h2 className="text-base font-black text-neutral-900">{format(date, 'EEEE d MMMM')}</h2>
        <p className="text-sm font-bold text-neutral-500">
          {isClosed ? 'Closed' : blocks.length === 0 ? 'Tap a time to book' : `${blocks.length} booked`}
        </p>
      </div>

      {allDay.map((booking) => (
        <button
          key={booking.id}
          type="button"
          data-booking-id={booking.id}
          onClick={() => setOpenId(booking.id)}
          className="mx-4 mb-2 block w-[calc(100%-2rem)] rounded-xl bg-neutral-800 px-4 py-3 text-left text-sm font-bold text-white"
        >
          PA · All day
        </button>
      ))}

      <div className="relative mt-2" style={{ height: hours.length * HOUR_HEIGHT }}>
        {hours.flatMap((hour, i) =>
          [0, 30].map((minute) => {
            const slot = addMinutes(startOfDay(date), hour * 60 + minute);
            return (
              <button
                key={`${hour}-${minute}`}
                type="button"
                aria-label={`Book ${format(slot, 'h:mm a')}`}
                onClick={() => onSelectSlot(slot)}
                className={cn(
                  'absolute inset-x-0 text-left active:bg-rose-50',
                  minute === 0 ? 'border-t border-neutral-200' : 'border-t border-dashed border-neutral-100',
                  isClosed && 'bg-neutral-50'
                )}
                style={{ top: i * HOUR_HEIGHT + px(minute), height: HOUR_HEIGHT / 2 }}
              >
                {minute === 0 && (
                  <span className="block w-14 pr-2 pt-1 text-right text-xs font-bold text-neutral-500">{format(slot, 'h a')}</span>
                )}
              </button>
            );
          })
        )}

        <div className="pointer-events-none absolute inset-y-0 left-16 right-3">
          {blocks.map((block) => {
            const { booking, start, serviceMinutes, bufferMinutes, column, columns } = block;
            const width = 100 / columns;
            const isPending = booking.status === 'deposit_paid';
            return (
              <div
                key={booking.id}
                data-booking-id={booking.id}
                className="absolute px-0.5"
                style={{
                  top: px(block.startMinute - firstHour * 60) + 1,
                  height: px(serviceMinutes + bufferMinutes) - 2,
                  left: `${column * width}%`,
                  width: `${width}%`,
                }}
              >
                <div className={cn('h-full overflow-hidden rounded-xl bg-neutral-200', booking.id === shownId && 'booking-shown')}>
                  <button
                    type="button"
                    onClick={() => setOpenId(booking.id)}
                    className={cn(
                      'pointer-events-auto flex w-full flex-col items-stretch justify-start overflow-hidden rounded-xl px-3 py-2 text-left',
                      booking.is_personal
                        ? 'bg-neutral-800 text-white'
                        : isPending
                        ? 'bg-amber-300 text-neutral-900'
                        : 'bg-rose-600 text-white'
                    )}
                    style={{ height: `${(serviceMinutes / (serviceMinutes + bufferMinutes)) * 100}%` }}
                  >
                    <span className="block truncate text-base font-black leading-tight">
                      {booking.is_personal ? 'PA' : booking.client_name ?? 'Client'}
                    </span>
                    <span className="block truncate text-xs font-bold">
                      {format(start, 'h:mm')}–{format(addMinutes(start, serviceMinutes), 'h:mm a')}
                    </span>
                    {!booking.is_personal && (
                      <span className="mt-0.5 block truncate text-xs font-medium">
                        {booking.treatments?.map((t) => t.name).join(', ')}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {isToday(date) && nowMinute >= 0 && nowMinute <= hours.length * 60 && (
          <div className="pointer-events-none absolute left-14 right-0 border-t-2 border-neutral-900" style={{ top: px(nowMinute) }}>
            <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-neutral-900" />
          </div>
        )}
      </div>

      {open && <BookingCard appointment={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
