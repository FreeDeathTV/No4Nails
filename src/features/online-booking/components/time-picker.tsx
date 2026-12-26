'use client';

import { useMemo, useState } from 'react';
import { startTimes } from '@/features/online-booking/utils/free-times';
import type { PublicMenu } from '@/features/online-booking/utils/postbox-client';
import { clock } from '@/features/online-booking/utils/show';

const DAYS_FIRST_SHOWN = 6;

interface TimePickerProps {
  menu: PublicMenu;
  /** Length of the treatments, without the gap after them. */
  minutes: number;
  value: Date | null;
  onChange: (start: Date) => void;
}

export function TimePicker({ menu, minutes, value, onChange }: TimePickerProps) {
  const [isAllShown, setIsAllShown] = useState(false);
  const show = useMemo(() => clock(menu.timezone), [menu.timezone]);

  const days = useMemo(() => {
    const earliest = new Date(Date.now() + menu.notice * 60_000);
    const byDay = new Map<string, Date[]>();
    for (const start of startTimes(menu.free, menu.taken, minutes + menu.gap, earliest)) {
      const key = show.dayKey(start);
      byDay.set(key, [...(byDay.get(key) ?? []), start]);
    }
    return Array.from(byDay.values());
  }, [menu, minutes, show]);

  const [openDay, setOpenDay] = useState<string | null>(null);

  if (days.length === 0) {
    return <p className="text-base text-neutral-900">There are no free times long enough right now. Please contact your nail tech.</p>;
  }
  const shown = isAllShown ? days : days.slice(0, DAYS_FIRST_SHOWN);
  const open = openDay ?? show.dayKey(days[0][0]);

  return (
    <div className="space-y-2">
      {shown.map((starts) => {
        const key = show.dayKey(starts[0]);
        const label = show.day(starts[0]);
        const isOpen = key === open;
        return (
          <section key={key} className="overflow-hidden rounded-2xl border border-neutral-300 bg-white">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenDay(isOpen ? '' : key)}
              className="flex min-h-[3.25rem] w-full items-center justify-between px-4 text-left text-base font-bold text-neutral-900"
            >
              <span>
                {label}
                {label === 'Today' && <span className="ml-2 rounded-full bg-emerald-700 px-2 py-0.5 text-sm text-white">Free today</span>}
              </span>
              <span className="text-sm font-normal text-neutral-600">
                {starts.length} {starts.length === 1 ? 'time' : 'times'}
              </span>
            </button>
            {isOpen && (
              <div className="grid grid-cols-3 gap-2 border-t border-neutral-200 p-3">
                {starts.map((start) => {
                  const isChosen = value?.getTime() === start.getTime();
                  return (
                    <button
                      key={start.toISOString()}
                      type="button"
                      aria-pressed={isChosen}
                      aria-label={`${label} at ${show.time(start)}`}
                      onClick={() => onChange(start)}
                      className={`min-h-[3rem] rounded-xl border-2 text-base font-bold ${
                        isChosen ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-900'
                      }`}
                    >
                      {show.time(start)}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {!isAllShown && days.length > DAYS_FIRST_SHOWN && (
        <button type="button" onClick={() => setIsAllShown(true)} className="min-h-[3rem] w-full text-base font-bold text-neutral-900 underline">
          Show later dates
        </button>
      )}
    </div>
  );
}
