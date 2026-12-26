'use client';

import { addDays, addMonths, format, isSameDay, isToday, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useAppStore } from '@/stores/app-store';

interface PhoneCalendarHeaderProps {
  date: Date;
  onDateChange: (date: Date) => void;
  isMonth: boolean;
  onViewChange: (view: 'week' | 'month') => void;
  /** Tells the week strip which days have bookings. */
  hasBookings: (day: Date) => boolean;
}

/** Month name, Day/Month switch and a week strip. Stays in view while the day scrolls. */
export function PhoneCalendarHeader({ date, onDateChange, isMonth, onViewChange, hasBookings }: PhoneCalendarHeaderProps) {
  const setMode = useAppStore((state) => state.setMode);
  const monday = startOfWeek(date, { weekStartsOn: 1 });
  const step = (direction: 1 | -1) => onDateChange(isMonth ? addMonths(date, direction) : addDays(date, 7 * direction));

  const changeView = (view: 'week' | 'month') => {
    onViewChange(view);
    setMode(view === 'month' ? 'personal' : 'professional'); // ADR-018: month view is the personal planner
  };

  const arrow = 'flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-neutral-500 active:bg-neutral-100';

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white pt-[env(safe-area-inset-top)]">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <h1 className="whitespace-nowrap text-xl font-black tracking-tight text-neutral-900">{format(date, 'MMM yyyy')}</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDateChange(new Date())}
            className="h-10 rounded-xl px-3 text-sm font-bold text-rose-600 active:bg-rose-50"
          >
            Today
          </button>
          <div className="flex rounded-xl bg-neutral-100 p-1">
            {(['week', 'month'] as const).map((view) => {
              const isActive = isMonth === (view === 'month');
              return (
                <button
                  key={view}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => changeView(view)}
                  className={cn(
                    'h-8 rounded-lg px-3 text-sm font-bold',
                    isActive ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'
                  )}
                >
                  {view === 'week' ? 'Day' : 'Month'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center px-1 py-2">
        <button type="button" onClick={() => step(-1)} aria-label={isMonth ? 'Previous month' : 'Previous week'} className={arrow}>
          <ChevronLeft size={22} />
        </button>
        {isMonth ? (
          <p className="flex-1 text-center text-sm font-bold text-neutral-500">Personal planner</p>
        ) : (
          <div className="grid flex-1 grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((day) => {
              const isSelected = isSameDay(day, date);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  aria-label={format(day, 'EEEE d MMMM')}
                  aria-current={isSelected ? 'date' : undefined}
                  onClick={() => onDateChange(day)}
                  className="flex flex-col items-center gap-1 py-1"
                >
                  <span className="text-[11px] font-bold text-neutral-500">{format(day, 'EEEEE')}</span>
                  <span
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full text-base font-black',
                      isSelected ? 'bg-neutral-900 text-white' : isToday(day) ? 'text-rose-600' : 'text-neutral-900'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  <span className={cn('h-1.5 w-1.5 rounded-full', hasBookings(day) ? 'bg-rose-500' : 'bg-transparent')} />
                </button>
              );
            })}
          </div>
        )}
        <button type="button" onClick={() => step(1)} aria-label={isMonth ? 'Next month' : 'Next week'} className={arrow}>
          <ChevronRight size={22} />
        </button>
      </div>
    </header>
  );
}
