import { addMinutes, format } from 'date-fns';

export interface BookingDetails {
  id: string;
  clientName: string;
  start: Date;
  minutes: number;
  treatments: string[];
  pricePence: number;
}

function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ');
}

/** What the client is sent. Never add notes here: they can hold medical details. */
export function clientMessage({ clientName, start, minutes, treatments, pricePence }: BookingDetails): string {
  const firstName = clientName.trim().split(/\s+/)[0];
  return [
    `Hi ${firstName}, here are your appointment details:`,
    '',
    `${format(start, 'EEEE d MMMM yyyy')} at ${format(start, 'h:mm a')}`,
    ...(treatments.length > 0 ? [`${treatments.join(', ')} (${duration(minutes)})`] : []),
    `Price: £${(pricePence / 100).toFixed(2)}`,
    '',
    'Please let me know if you need to change it.',
  ].join('\n');
}

/** Digits with a country code, as WhatsApp needs. Numbers starting with 0 are taken to be from the UK. */
export function internationalNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  const full = digits.startsWith('+')
    ? digits.slice(1)
    : digits.startsWith('00')
    ? digits.slice(2)
    : digits.startsWith('0')
    ? `44${digits.slice(1)}`
    : digits;
  return /^\d{10,15}$/.test(full) ? full : null;
}

const calendarTime = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
const calendarText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** An .ics file, which every phone calendar can add. */
export function calendarFile({ id, start, minutes, treatments }: BookingDetails, now = new Date()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//No4Nails//Diary//EN',
    'BEGIN:VEVENT',
    `UID:${id}@no4nails`,
    `DTSTAMP:${calendarTime(now)}`,
    `DTSTART:${calendarTime(start)}`,
    `DTEND:${calendarTime(addMinutes(start, minutes))}`,
    'SUMMARY:Nail appointment',
    // Long lines are folded, as the format requires.
    `DESCRIPTION:${calendarText(treatments.join(', '))}`.replace(/.{60}(?=.)/gu, '$&\r\n '),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
