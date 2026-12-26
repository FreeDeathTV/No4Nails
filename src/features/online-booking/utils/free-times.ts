import { addDays, addMinutes, startOfDay } from 'date-fns';
import { getAppointmentInterval } from '@/lib/utils/clash-detection-utils';
import type { SchedulableAppointment } from '@/lib/types/appointment-types';
import type { Settings } from '@/lib/types/settings-types';

const STEP = 15;
const MINUTE = 60_000;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

export type Span = [string, string];

const at = (day: Date, time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date(day);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

/**
 * The empty stretches of her working hours, starting today. Follows the same rules as the diary's own
 * time picker: quarter-hour starts counted from opening time, and everything finished by closing.
 */
export function findFreeSpans(
  appointments: SchedulableAppointment[],
  settings: Pick<Settings, 'opening_time' | 'closing_time' | 'working_days'>,
  days: number,
  now: Date
): Span[] {
  const busy = appointments
    .filter((a) => a.start_time && a.status !== 'cancelled' && a.status !== 'rejected' && !(a.is_personal && a.is_all_day))
    .map((a) =>
      getAppointmentInterval(
        new Date(a.start_time as Date | string),
        a.treatments.reduce((sum, t) => sum + t.duration_minutes, 0),
        a.buffer_duration_minutes
      )
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const spans: Span[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDay(now), i);
    if (!settings.working_days.includes(DAYS[day.getDay()])) continue;
    const opens = at(day, settings.opening_time);
    const closes = at(day, settings.closing_time);

    const add = (from: Date, to: Date) => {
      const steps = Math.ceil((from.getTime() - opens.getTime()) / (STEP * MINUTE));
      const start = addMinutes(opens, Math.max(0, steps) * STEP);
      if (start < to && to > now) spans.push([start.toISOString(), to.toISOString()]);
    };

    let cursor = opens;
    for (const { start, end } of busy) {
      if (end <= cursor || start >= closes) continue;
      if (start > cursor) add(cursor, start);
      cursor = end;
    }
    if (cursor < closes) add(cursor, closes);
  }
  return spans;
}

/** Every start time that fits a visit of this length, gap included. */
export function startTimes(free: Span[], taken: Span[], minutes: number, earliest: Date): Date[] {
  const starts: Date[] = [];
  const held = taken.map(([from, to]) => [Date.parse(from), Date.parse(to)]);
  for (const [from, to] of free) {
    const last = Date.parse(to) - minutes * MINUTE;
    for (let start = Date.parse(from); start <= last; start += STEP * MINUTE) {
      const end = start + minutes * MINUTE;
      if (start >= earliest.getTime() && !held.some(([a, b]) => start < b && end > a)) starts.push(new Date(start));
    }
  }
  return starts;
}
