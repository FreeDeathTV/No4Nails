import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

export interface DayBlock {
  booking: BookingWithDetails;
  start: Date;
  /** Minutes after midnight. */
  startMinute: number;
  serviceMinutes: number;
  bufferMinutes: number;
  /** Overlapping bookings sit side by side: this one's position, and how many share the row. */
  column: number;
  columns: number;
}

const DEFAULT_MINUTES = 60;

/** Works out where each timed booking sits on a single day's timeline. */
export function layoutDay(bookings: BookingWithDetails[]): DayBlock[] {
  const blocks = bookings
    .map((booking): DayBlock => {
      const start = new Date(booking.start_time as Date | string);
      return {
        booking,
        start,
        startMinute: start.getHours() * 60 + start.getMinutes(),
        serviceMinutes: booking.treatments?.reduce((sum, t) => sum + t.duration_minutes, 0) || DEFAULT_MINUTES,
        bufferMinutes: booking.buffer_duration_minutes || 0,
        column: 0,
        columns: 1,
      };
    })
    .sort((a, b) => a.startMinute - b.startMinute);

  const endOf = (block: DayBlock) => block.startMinute + block.serviceMinutes + block.bufferMinutes;

  let group: DayBlock[] = [];
  let groupEnd = 0;
  const closeGroup = () => {
    const columns = Math.max(1, ...group.map((block) => block.column + 1));
    group.forEach((block) => (block.columns = columns));
    group = [];
    groupEnd = 0;
  };

  for (const block of blocks) {
    if (block.startMinute >= groupEnd) closeGroup();
    const taken = new Set(group.filter((other) => endOf(other) > block.startMinute).map((other) => other.column));
    while (taken.has(block.column)) block.column += 1;
    group.push(block);
    groupEnd = Math.max(groupEnd, endOf(block));
  }
  closeGroup();

  return blocks;
}
