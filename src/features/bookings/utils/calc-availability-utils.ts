import type { SchedulableAppointment } from '@/lib/types/appointment-types';
import type { Settings } from '@/lib/types/settings-types';
import type { WorkingDay } from '@/lib/types/settings-types';

/**
 * Authority: ADR 012 (Smart Buffer) & Master Alignment Protocol
 * Purpose: Centralized interval logic to prevent scheduling drift and handle overlaps.
 */
export interface CalcAvailabilityInput {
  selected_start: Date;
  duration_minutes: number;
  new_buffer_minutes: number;
  override_enabled: boolean;
  appointments: SchedulableAppointment[];
  settings: Settings;
  previous_buffer_override?: number;
  next_buffer_override?: number;
}

interface BlockWindow {
  start: Date;
  end: Date;
  buffer: number;
}

export interface CalcAvailabilityOutput {
  previous_appointment: SchedulableAppointment | null;
  next_appointment: SchedulableAppointment | null;
  previous_block: BlockWindow | null;
  new_block: BlockWindow;
  next_block: BlockWindow | null;
  earliest_safe_start: Date;
  latest_safe_start: Date | null;
  clash: boolean;
  out_of_hours: boolean;
  closed_day: boolean;
  override_required: boolean;
  adjusted_start: Date;
}

/**
 * Guarded date utility to prevent 'getTime' undefined errors.
 * Complies with the drift prevention rules in CONTRIBUTING.docx.
 */
function addMinutes(date: Date | string | number | undefined | null, minutes: number): Date {
  if (!date) return new Date();
  const d = new Date(date);
  if (isNaN(d.getTime())) return new Date();
  return new Date(d.getTime() + minutes * 60_000);
}

function getAppointmentEndTime(appt: SchedulableAppointment): Date {
  const start = appt.start_time ? new Date(appt.start_time) : new Date();
  const totalDuration = appt.treatments.reduce((sum, t) => sum + t.duration_minutes, 0);
  return addMinutes(start, totalDuration + appt.buffer_duration_minutes);
}

/**
 * Finds appointments immediately before and after the selected start time.
 */
function findAdjacentAppointments(
  selected_start: Date,
  appointments: SchedulableAppointment[]
) {
  const validAppointments = (appointments || []).filter(a => a && a.start_time);
  
  const sorted = [...validAppointments].sort((a, b) => {
    const aStart = new Date(a.start_time as string | number | Date);
    const bStart = new Date(b.start_time as string | number | Date);
    return aStart.getTime() - bStart.getTime();
  });

  let previous: SchedulableAppointment | null = null;
  let next: SchedulableAppointment | null = null;

  for (const appt of sorted) {
    const start = new Date(appt.start_time as string | number | Date);
    if (start <= selected_start) {
      previous = appt;
    } else {
      next = appt;
      break;
    }
  }

  return { previous, next };
}

/**
 * Main calculation engine for booking availability.
 * Enforces ADR 012: $Total Block = Service Duration + Buffer$.
 */
export function calcAvailability({
  selected_start,
  duration_minutes,
  new_buffer_minutes,
  override_enabled,
  appointments,
  settings,
  previous_buffer_override,
  next_buffer_override,
}: CalcAvailabilityInput): CalcAvailabilityOutput {
  
  const start_date = new Date(selected_start);
  
  // Guard for invalid dates to prevent logic drift or crashes
  if (!selected_start || isNaN(start_date.getTime())) {
    const now = new Date();
    return {
      previous_appointment: null,
      next_appointment: null,
      previous_block: null,
      new_block: { start: now, end: now, buffer: 0 },
      next_block: null,
      earliest_safe_start: now,
      latest_safe_start: null,
      clash: false,
      out_of_hours: false,
      closed_day: false,
      override_required: false,
      adjusted_start: now
    };
  }

  const { previous, next } = findAdjacentAppointments(start_date, appointments);

  // 1. Day/Time Validation (Business Hours)
  const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
    .format(start_date)
    .toLowerCase() as WorkingDay;

  const closed_day = !settings?.working_days?.includes(dayName);
  const [openH, openM] = (settings?.opening_time || '09:00').split(':').map(Number);
  const [closeH, closeM] = (settings?.closing_time || '17:00').split(':').map(Number);

  const business_start = new Date(start_date);
  business_start.setHours(openH, openM, 0, 0);

  const business_end = new Date(start_date);
  business_end.setHours(closeH, closeM, 0, 0);

  const out_of_hours =
    start_date < business_start ||
    addMinutes(start_date, duration_minutes) > business_end;

  // 2. Buffer & Block Logic (ADR 012 Alignment)
  let previous_block: BlockWindow | null = null;
  if (previous) {
    const prev_start = new Date(previous.start_time as string | number | Date);
    const buffer = typeof previous_buffer_override === 'number'
      ? previous_buffer_override
      : (previous.buffer_duration_minutes ?? settings?.default_buffer ?? 15);

    previous_block = {
      start: prev_start,
      end: getAppointmentEndTime(previous), 
      buffer,
    };
  }

  const new_block_start = start_date;
  const new_block_end = addMinutes(start_date, duration_minutes + new_buffer_minutes);
  const new_block: BlockWindow = {
    start: new_block_start,
    end: new_block_end,
    buffer: new_buffer_minutes,
  };

  let next_block: BlockWindow | null = null;
  if (next) {
    const next_start = new Date(next.start_time as string | number | Date);
    const buffer = typeof next_buffer_override === 'number'
      ? next_buffer_override
      : (next.buffer_duration_minutes ?? settings?.default_buffer ?? 15);

    next_block = {
      start: next_start,
      end: getAppointmentEndTime(next),
      buffer,
    };
  }


  // 3. Clash Detection & Adjustment Logic
  let earliest_safe_start = start_date;
  if (previous_block && previous_block.end > earliest_safe_start) {
    // If we clash with previous, the earliest we can start is the end of the previous block
    earliest_safe_start = previous_block.end;
  }

  let latest_safe_start: Date | null = null;
  if (next_block) {
    // The latest we can start is the next appointment's start minus our total block duration
    latest_safe_start = addMinutes(next_block.start, -(duration_minutes + new_buffer_minutes));
  }

  let clash = false;
  // A clash occurs if our start time is before a previous block ends, 
  // or our end time (including buffer) extends into the next appointment's start.
  if (previous_block && new_block.start < previous_block.end) clash = true;
  if (next_block && new_block.end > next_block.start) clash = true;

  const override_required = clash || out_of_hours || closed_day;
  
  // If a clash is detected and manual override isn't enabled, we suggest/force the adjusted start
  const adjusted_start = (clash && !override_enabled) ? earliest_safe_start : start_date;

  return {
    previous_appointment: previous,
    next_appointment: next,
    previous_block,
    new_block,
    next_block,
    earliest_safe_start,
    latest_safe_start,
    clash,
    out_of_hours,
    closed_day,
    override_required,
    adjusted_start,
  };
}
