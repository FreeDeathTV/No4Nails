import { expect, it } from 'vitest';
import { findFreeSpans, startTimes } from '../../src/features/online-booking/utils/free-times';
import { generateSlotsForDay } from '../../src/features/bookings/utils/generate-slots';
import { makeKeys, seal, unseal } from '../../src/features/online-booking/utils/seal';

const settings: any = {
  opening_time: '09:00', closing_time: '17:00', default_buffer: 15,
  working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
};
const visit = (day: number, hour: number, minute: number, minutes: number, more = {}): any => ({
  start_time: new Date(2027, 2, day, hour, minute), buffer_duration_minutes: 15, status: 'confirmed',
  treatments: [{ duration_minutes: minutes }], ...more,
});

it('offers clients exactly the times the diary itself calls free', () => {
  // Includes odd minutes, overlaps, a cancelled visit, one before opening and one past closing.
  const diary = [
    visit(1, 10, 0, 45), visit(1, 10, 30, 60), visit(1, 13, 5, 20), visit(2, 8, 30, 50), visit(2, 16, 30, 60),
    visit(3, 9, 0, 465), visit(4, 12, 0, 60, { status: 'cancelled' }), visit(5, 11, 0, 30, { is_personal: true }),
  ];
  const now = new Date(2027, 2, 1, 0, 0);
  const spans = findFreeSpans(diary, settings, 28, now); // crosses the clock change on 28 March
  for (const minutes of [20, 45, 90, 180]) {
    const offered = startTimes(spans, [], minutes + 15, now).map((d) => d.toISOString());
    const expected = [];
    for (let i = 0; i < 28; i++) {
      const day = new Date(2027, 2, 1 + i);
      if (day.getDay() === 0 || day.getDay() === 6) continue;
      expected.push(...generateSlotsForDay(day, { service_duration_minutes: minutes } as any, diary, settings).map((d) => d.toISOString()));
    }
    expect(offered).toEqual(expected);
    expect(offered.length).toBeGreaterThan(50);
  }
});

it('leaves out times that are too soon or already asked for', () => {
  const now = new Date(2027, 2, 1, 14, 10);
  const spans = findFreeSpans([], settings, 1, now);
  const starts = startTimes(spans, [[new Date(2027, 2, 1, 15, 30).toISOString(), new Date(2027, 2, 1, 16, 0).toISOString()]], 30, new Date(2027, 2, 1, 15, 10));
  expect(starts.map((d) => `${d.getHours()}:${d.getMinutes()}`)).toEqual(['16:0', '16:15', '16:30']);
});

it('locks details so only the right key opens them', async () => {
  const [hers, other] = [await makeKeys(), await makeKeys()];
  const details = { name: 'Zoë O’Brien', phone: '07700 900123', message: 'x'.repeat(400) };
  const sealed = await seal(details, hers.publicKey);
  expect(await unseal(sealed, hers.privateKey)).toEqual(details);
  expect(await unseal(sealed, other.privateKey)).toBeNull();
  expect(await unseal('rubbish', hers.privateKey)).toBeNull();
});
