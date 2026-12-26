'use client';

import React, { useMemo, useState } from 'react';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
  format,
} from 'date-fns';
import { useCalendarStore } from '@/stores/calendar-store';
import { useAppStore } from '@/stores/app-store';
import { cn } from '@/lib/utils/cn';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';
import { DayTapModal } from '@/features/calendar/components/day-tap-modal';

interface MonthViewProps {
  cursorDate: Date;
}

export function MonthView({ cursorDate }: MonthViewProps) {
  const appointments = useCalendarStore((s) => s.appointments);
  const setSelectedDate = useCalendarStore((s) => s.setSelectedDate);
  const setViewMode = useCalendarStore((s) => s.setViewMode);
  const { setMode } = useAppStore();

  const [activeDay, setActiveDay] = useState<Date | null>(null);

  const monthStart = startOfMonth(cursorDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const appointmentsByDay = useMemo(() => {
    const map = new Map<string, BookingWithDetails[]>();
    appointments.forEach((appt) => {
      if (!appt.start_time) return;
      const key = format(new Date(appt.start_time), 'yyyy-MM-dd');
      const existing = map.get(key) || [];
      existing.push(appt);
      map.set(key, existing);
    });
    return map;
  }, [appointments]);

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const handleDayClick = (day: Date) => {
    setActiveDay(day);
  };

  const handleProfessionalFromModal = (day: Date) => {
    setSelectedDate(day);
    setViewMode('week');
    setMode('professional');
    setActiveDay(null);
  };

  return (
    <Card className="h-full bg-white border border-neutral-200">
      <div className="grid grid-cols-7 border-b border-neutral-200 bg-neutral-50">
        {weekDays.map((day) => (
          <div
            key={day}
            className="py-3 text-center text-[11px] font-black text-neutral-400 uppercase tracking-widest"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 auto-rows-[minmax(96px,1fr)] phone:auto-rows-[minmax(68px,1fr)]">
        {calendarDays.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const dayAppointments = appointmentsByDay.get(key) || [];
          const isCurrentMonth = isSameMonth(day, monthStart);
          const totalCount = dayAppointments.length;

          const personalAppointments = dayAppointments.filter((a) => a.is_personal);
          const professionalAppointments = dayAppointments.filter((a) => !a.is_personal);

          const hasPersonal = personalAppointments.length > 0;
          const hasConfirmed = professionalAppointments.some((a) => a.status === 'confirmed');
          const hasDeposit = professionalAppointments.some((a) => a.status === 'deposit_paid');
          const hasDraft = professionalAppointments.some((a) => a.status === 'draft');

          const indicators: { key: string; className: string }[] = [];
          if (hasPersonal) indicators.push({ key: 'personal', className: 'bg-emerald-500' });
          if (hasConfirmed) indicators.push({ key: 'confirmed', className: 'bg-indigo-500' });
          if (hasDeposit) indicators.push({ key: 'deposit_paid', className: 'bg-amber-400' });
          if (hasDraft) indicators.push({ key: 'draft', className: 'bg-neutral-400' });

          return (
            <button
              type="button"
              key={day.toISOString()}
              onClick={() => handleDayClick(day)}
              className={cn(
                'border border-neutral-100 p-2 md:p-3 phone:p-1.5 flex flex-col gap-2 items-stretch justify-between text-left hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900',
                !isCurrentMonth && 'bg-neutral-50 text-neutral-300',
                isToday(day) && 'ring-2 ring-neutral-900 ring-offset-2 ring-offset-white'
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    'text-xs font-bold w-7 h-7 flex items-center justify-center rounded-full',
                    isToday(day)
                      ? 'bg-neutral-900 text-white shadow-sm'
                      : isCurrentMonth
                      ? 'text-neutral-800'
                      : 'text-neutral-300'
                  )}
                >
                  {format(day, 'd')}
                </span>

                {totalCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="phone:hidden text-[9px] px-2 py-0.5 rounded-full leading-none"
                  >
                    {totalCount}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-1 flex-wrap min-h-[10px]">
                {indicators.map((indicator) => (
                  <span
                    key={indicator.key}
                    className={cn(
                      'w-2 h-2 rounded-full',
                      indicator.className
                    )}
                  />
                ))}
              </div>

              {personalAppointments.length > 0 && (
                <div className="phone:hidden mt-1 space-y-0.5">
                  {personalAppointments
                    .filter((a) => a.personal_title)
                    .slice(0, 2)
                    .map((a) => (
                      <div
                        key={a.id}
                        className="px-2 py-0.5 rounded-full bg-emerald-50 text-[10px] font-bold text-emerald-700 truncate border border-emerald-100"
                      >
                        {a.personal_title}
                      </div>
                    ))}
                  {personalAppointments.filter((a) => a.personal_title).length > 2 && (
                    <div className="text-[10px] font-medium text-neutral-400">
                      +
                      {personalAppointments.filter((a) => a.personal_title).length - 2}
                      {' '}more
                    </div>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
      {activeDay && (
        <DayTapModal
          date={activeDay as Date}
          onClose={() => setActiveDay(null)}
          onSelectProfessional={() => handleProfessionalFromModal(activeDay as Date)}
        />
      )}
    </Card>
  );
}
