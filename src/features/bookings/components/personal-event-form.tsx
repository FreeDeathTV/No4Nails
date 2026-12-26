'use client';

import { useState, useMemo } from 'react';
import { addMinutes, addDays, differenceInMinutes, setHours, setMinutes, format, parseISO, isValid } from 'date-fns';

import { useSettingsStore } from '@/stores/settings-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { formatTimeForInput } from '@/lib/utils/date-format-utils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { isSlotClashing } from '@/lib/utils/clash-detection-utils';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';
import { cn } from '@/lib/utils/cn';
import { ColourPicker } from '@/features/colours/components/colour-picker';

type DurationKind = 'minutes' | 'full_day' | 'day_off' | 'five_days';

interface DurationOption {
  id: string;
  kind: DurationKind;
  minutes?: number;
  label: string;
}

const DURATION_OPTIONS: DurationOption[] = [
  { id: '30', kind: 'minutes', minutes: 30, label: '30 minutes' },
  { id: '60', kind: 'minutes', minutes: 60, label: '1 hour' },
  { id: '90', kind: 'minutes', minutes: 90, label: '1 hour 30 minutes' },
  { id: '120', kind: 'minutes', minutes: 120, label: '2 hours' },
  { id: '150', kind: 'minutes', minutes: 150, label: '2 hours 30 minutes' },
  { id: '180', kind: 'minutes', minutes: 180, label: '3 hours' },
  { id: '210', kind: 'minutes', minutes: 210, label: '3 hours 30 minutes' },
  { id: '240', kind: 'minutes', minutes: 240, label: '4 hours' },
  { id: 'full_day', kind: 'full_day', label: 'Full day (working hours)' },
  { id: 'day_off', kind: 'day_off', label: 'Day off (24 hours)' },
  { id: 'five_days', kind: 'five_days', label: '5 days (work days)' },
];

interface PersonalEventFormProps {
  initialStart: Date;
  onSuccess?: () => void;
}

export function PersonalEventForm({ initialStart, onSuccess }: PersonalEventFormProps) {
  const { settings } = useSettingsStore();
  const { appointments, fetchAppointments } = useCalendarStore();
  const { createAppointment } = useBookingMutations();

  const [title, setTitle] = useState('');
  // Use the utility for HTML5 input compatibility
  const [startTime, setStartTime] = useState(formatTimeForInput(initialStart));
  const [durationId, setDurationId] = useState<string>('60');
  const [notes, setNotes] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [colourId, setColourId] = useState<string | null>(null);
  const [showColourPicker, setShowColourPicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [clientsInTheWay, setClientsInTheWay] = useState<BookingWithDetails[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedDuration = useMemo(
    () => DURATION_OPTIONS.find((d) => d.id === durationId) ?? DURATION_OPTIONS[1],
    [durationId]
  );

  if (!settings) return null;

  const getWorkingDayBounds = (date: Date) => {
    const opening = settings.opening_time ?? '09:00';
    const closing = settings.closing_time ?? '17:00';

    const [openHour, openMinute] = opening.split(':').map((v: string) => Number(v) || 0);
    const [closeHour, closeMinute] = closing.split(':').map((v: string) => Number(v) || 0);

    const startOfDay = setMinutes(setHours(date, openHour), openMinute);
    const endOfDay = setMinutes(setHours(date, closeHour), closeMinute);

    return { startOfDay, endOfDay };
  };

  const computeSingleEventRange = (baseStart: Date) => {
    const kind = selectedDuration.kind;

    if (kind === 'minutes' && selectedDuration.minutes) {
      const end = addMinutes(baseStart, selectedDuration.minutes);
      return { start: baseStart, end };
    }

    if (kind === 'full_day') {
      const { startOfDay, endOfDay } = getWorkingDayBounds(baseStart);
      const start = baseStart < startOfDay ? startOfDay : baseStart;
      const end = endOfDay;
      return { start, end };
    }

    if (kind === 'day_off') {
      const end = addMinutes(baseStart, 24 * 60);
      return { start: baseStart, end };
    }

    const end = addMinutes(baseStart, 60);
    return { start: baseStart, end };
  };

const isWorkingDay = (date: Date) => {
  // 1. Get the lowercase day name (e.g., "monday")
  const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
    .format(date)
    .toLowerCase();

  // 2. Define the strict type required by the settings store
  type WorkingDay = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

  // 3. Cast the string to the WorkingDay union to satisfy TypeScript
  const workingDays = (settings.working_days || []) as WorkingDay[];
  
  return workingDays.includes(dayName as WorkingDay);
};

  const computeFiveDayRanges = (baseStart: Date) => {
    const ranges: { start: Date; end: Date }[] = [];
    let cursor = baseStart;
    let count = 0;

    while (ranges.length < 5 && count < 14) {
      cursor = addDays(cursor, 1);
      count += 1;

      if (!isWorkingDay(cursor)) continue;

      const { start, end } = computeSingleEventRange(cursor);
      ranges.push({ start, end });
    }

    return ranges;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    save(false);
  };

  const save = async (overClients: boolean) => {
    setError(null);

    if (!title.trim()) {
      setError('Please enter a title for this entry.');
      return;
    }

    const hasStartTime = Boolean(startTime);
    const baseStart = hasStartTime ? parseISO(startTime) : null;

    if (hasStartTime && (!baseStart || !isValid(baseStart))) {
      setError('Please select a valid start time.');
      return;
    }

    setIsSaving(true);
    try {
      const kind = selectedDuration.kind;

      if (!hasStartTime && (kind === 'five_days' || kind === 'full_day' || kind === 'day_off') && !isAllDay) {
        setError('Please select a start time for multi-day or full-day ranges.');
        return;
      }

      if (isAllDay) {
        await createAppointment({
          client_id: null,
          treatment_ids: [],
          start_time: baseStart ?? initialStart,
          custom_duration_minutes: 0,
          buffer_duration_minutes: 0,
          status: 'confirmed',
          is_personal: true,
          is_all_day: true,
          personal_title: title.trim(),
          notes: notes.trim() || undefined,
          colour_id: colourId || undefined,
        });
      } else {
        if (!baseStart) {
          // Untimed personal note: attach to the selected day, non-blocking
          await createAppointment({
            client_id: null,
            treatment_ids: [],
            start_time: initialStart,
            custom_duration_minutes: 0,
            buffer_duration_minutes: 0,
            status: 'confirmed',
            is_personal: true,
            is_all_day: true,
            personal_title: title.trim(),
            notes: notes.trim() || undefined,
            colour_id: colourId || undefined,
          });
        } else {
          const itemsToCreate = kind === 'five_days'
            ? computeFiveDayRanges(baseStart)
            : [computeSingleEventRange(baseStart)];

          const inTheWay = appointments.filter(
            (a) =>
              !a.is_personal &&
              itemsToCreate.some((range) =>
                isSlotClashing(range.start, differenceInMinutes(range.end, range.start), 0, [a])
              )
          );
          if (inTheWay.length > 0 && !overClients) {
            setClientsInTheWay(inTheWay);
            return;
          }

          for (const range of itemsToCreate) {
            await createAppointment({
              client_id: null,
              treatment_ids: [],
              start_time: range.start,
              custom_duration_minutes: Math.round(
                (range.end.getTime() - range.start.getTime()) / 60000
              ),
              buffer_duration_minutes: 0,
              status: 'confirmed',
              is_personal: true,
              personal_title: title.trim(),
              notes: notes.trim() || undefined,
              colour_id: colourId || undefined,
            });
          }
        }
      }

      await fetchAppointments();
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to save entry.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 bg-emerald-50 border border-neutral-200 rounded-2xl p-6"
    >
      <div className="space-y-1">
        <h3 className="text-sm font-black uppercase tracking-[0.2em] text-emerald-500">
          Personal
        </h3>
        <h2 className="text-xl font-black tracking-tight text-neutral-900">
          New Personal Entry
        </h2>
        <p className="text-xs text-neutral-600 font-medium">
          Personal entries appear as "PA" in Professional mode and are hidden from the client portal.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-lg">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-1">
          <label className="text-xs font-bold uppercase text-neutral-500">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
            placeholder="Dentist, school run, hair appointment..."
          />
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase text-neutral-500">
              Start time
            </label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsAllDay((prev) => !prev)}
            className={cn(
              'w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold uppercase tracking-[0.16em]',
              isAllDay
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-white border-neutral-200 text-neutral-700'
            )}
          >
            <span>All-day</span>
            <span className="text-[10px]">
              {isAllDay ? 'On' : 'Off'}
            </span>
          </button>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold uppercase text-neutral-500">
            Duration
          </label>
          <select
            value={durationId}
            onChange={(e) => setDurationId(e.target.value)}
            className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-bold appearance-none"
          >
            {DURATION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase text-neutral-500">
              Colour (optional)
            </label>
            <button
              type="button"
              onClick={() => setShowColourPicker((prev) => !prev)}
              className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-600"
            >
              {showColourPicker ? 'Hide' : 'Choose'}
            </button>
          </div>
          {showColourPicker && (
            <div className="border border-neutral-200 rounded-2xl bg-white">
              <ColourPicker
                selectedColourId={colourId || undefined}
                onSelect={(id) => {
                  setColourId(id);
                  setShowColourPicker(false);
                }}
              />
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold uppercase text-neutral-500">
            Notes (optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 min-h-[80px]"
            placeholder="Anything you want to remember..."
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className="w-full py-4 rounded-xl bg-emerald-500 text-white text-sm font-black uppercase tracking-[0.2em] shadow-lg shadow-emerald-100 transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        {isSaving ? 'Saving…' : 'Save Personal Entry'}
      </button>

      {clientsInTheWay.length > 0 && (
        <ConfirmDialog
          title="You have clients booked then"
          confirmLabel="Yes, block it anyway"
          keepLabel="Go back"
          onConfirm={() => {
            setClientsInTheWay([]);
            return save(true);
          }}
          onKeep={() => setClientsInTheWay([])}
        >
          <ul className="list-disc pl-5 font-bold">
            {clientsInTheWay.map((a) => (
              <li key={a.id}>
                {a.client_name ?? 'Client'}, {format(new Date(a.start_time as Date), 'EEE d MMM, h:mm a')}
              </li>
            ))}
          </ul>
          <p>Their bookings stay in the diary. Nobody is told or cancelled.</p>
        </ConfirmDialog>
      )}
    </form>
  );
}
