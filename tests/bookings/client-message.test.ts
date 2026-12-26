import { describe, expect, it } from 'vitest';
import { calendarFile, clientMessage, internationalNumber } from '../../src/features/bookings/utils/client-message';

const booking = {
  id: 'abc',
  clientName: "Sue O'Brien",
  start: new Date(2027, 6, 3, 13, 30),
  minutes: 90,
  treatments: ['Builder with gel polish', 'Nail art, set of 10; mixed designs and a long name'],
  pricePence: 3500,
};

describe('details sent to a client', () => {
  it('writes the message in plain words', () => {
    const text = clientMessage(booking);
    expect(text).toContain('Hi Sue,');
    expect(text).toContain('Saturday 3 July 2027 at 1:30 PM');
    expect(text).toContain('(1 hr 30 min)');
    expect(text).toContain('£35.00');
  });

  it('understands the ways a UK number gets typed', () => {
    for (const typed of ['07700 900123', '+44 7700 900123', '0044 7700 900123', '+44 (0)7700 900123', '447700900123']) {
      expect(internationalNumber(typed)).toBe('447700900123');
    }
    for (const typed of [null, '', 'ask her', '12345']) expect(internationalNumber(typed)).toBeNull();
  });

  it('makes a calendar file with the right instant, safe text and short lines', () => {
    const file = calendarFile(booking);
    const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
    expect(file).toContain(`DTSTART:${stamp(booking.start)}`);
    expect(file).toContain(`DTEND:${stamp(new Date(2027, 6, 3, 15, 0))}`);
    expect(file.replace(/\r\n /g, '')).toContain('Nail art\\, set of 10\\; mixed');
    expect(Math.max(...file.split('\r\n').map((line) => line.length))).toBeLessThanOrEqual(75);
  });
});
