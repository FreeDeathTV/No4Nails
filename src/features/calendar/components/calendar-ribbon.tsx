'use client';

import React from 'react';
import { format, isToday } from 'date-fns';

import { useAppStore } from '@/stores/app-store';
import { cn } from '@/lib/utils/cn';

type WorkingDay = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

interface CalendarRibbonProps {
  weekDays: Date[];
  gridCols: string;
  workingDays: string[];
}

export function CalendarRibbon({ 
  weekDays, 
  gridCols, 
  workingDays 
}: CalendarRibbonProps) {
  const { mode } = useAppStore();
  const isProfessional = mode === 'professional';

  // Mode-aware styling logic
  const todayBg = isProfessional ? 'bg-rose-50/40' : 'bg-emerald-50/40';
  const todayLabelColor = isProfessional ? 'text-rose-400' : 'text-emerald-500';
  const todayNumberColor = isProfessional ? 'text-rose-500' : 'text-emerald-600';
  const weekendBg = isProfessional ? 'bg-neutral-100' : 'bg-violet-50/50';

  return (
    <div className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-neutral-200 shadow-sm">
      <div className="grid grid-cols-[70px_1fr]">
        {/* TIMEZONE / GMT GUTTER */}
        <div className="bg-neutral-50/50 border-r border-neutral-100 flex items-center justify-center">
          <span className="text-[10px] font-black text-neutral-300 transform -rotate-90">
            GMT
          </span>
        </div>

        {/* DAYS GRID */}
        <div className={cn('grid', gridCols)}>
          {weekDays.map((day) => {
            const dayName = format(day, 'eeee').toLowerCase() as WorkingDay;
            const isClosed = !workingDays.includes(dayName);
            const isWeekend = day.getDay() === 0 || day.getDay() === 6;
            const today = isToday(day);

            return (
              <div
                key={day.toISOString()}
                className={cn(
                  'py-5 text-center border-r border-neutral-100 last:border-0 transition-colors',
                  today ? todayBg : 'bg-white',
                  isWeekend && !today && weekendBg,
                  isClosed && 'opacity-40 pointer-events-none'
                )}
              >
                <span
                  className={cn(
                    'block text-[11px] font-black tracking-widest uppercase mb-1',
                    today ? todayLabelColor : 'text-neutral-400'
                  )}
                >
                  {format(day, 'EEE')}
                </span>
                <span
                  className={cn(
                    'text-2xl font-black leading-none',
                    today ? todayNumberColor : 'text-neutral-900'
                  )}
                >
                  {format(day, 'd')}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}