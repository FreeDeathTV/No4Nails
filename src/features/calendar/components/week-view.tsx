'use client';

import React, { useRef, useState, useMemo, useEffect } from 'react';
import { cn } from '@/lib/utils/cn';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { formatTime } from '@/lib/utils/date-format-utils';
import { CalendarHeader } from './calendar-header';
import { CalendarRibbon } from './calendar-ribbon';
import { AppointmentCard } from '@/features/bookings/components/appointment-card'; 
import { BookingForm } from '@/features/bookings/components/booking-form';
import { MonthView } from './month-view';
import { DayView } from './day-view';
import { PhoneCalendarHeader } from './phone-calendar-header';
import { useIsPhone } from '@/lib/utils/use-is-phone';
import { Eye, EyeOff } from 'lucide-react';
import {
  startOfWeek,
  addDays,
  isSameDay,
  isToday,
  setHours,
  setMinutes,
} from 'date-fns';

/**
 * Authority: Master Alignment Protocol (v2.0) 
 * Logic: ADR-013 (12h Display) 
 * Fix: Resolved Prop Error 2741 (missing onClose).
 */
export function WeekView() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const appointments = useCalendarStore((s) => s.appointments);
  const viewMode = useCalendarStore((s) => s.viewMode);
  const setViewMode = useCalendarStore((s) => s.setViewMode);
  const fetchAppointments = useCalendarStore((s) => s.fetchAppointments);
  const selectedDate = useCalendarStore((s) => s.selectedDate);
  const { settings } = useSettingsStore();
  const isPhone = useIsPhone();

  // Taken once on arrival, so coming back to the calendar later starts afresh.
  const [shown] = useState(() => useCalendarStore.getState().bookingToShow);
  const hasScrolledFor = useRef<boolean | null>(null);
  const lastSelectedDate = useRef(selectedDate);
  const [cursorDate, setCursorDate] = useState(shown?.start ?? selectedDate);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Date | null>(null);
  const [bossMode, setBossMode] = useState(false);

  const timeSlots = useMemo(() => {
    let startHour = parseInt(settings.opening_time?.split(':')[0] || '11');
    let endHour = parseInt(settings.closing_time?.split(':')[0] || '16');

    if (bossMode) {
      startHour = Math.min(startHour, 8); 
      endHour = Math.max(endHour, 21);
    }

    // Never hide the booking we were asked to show, even if it is outside opening hours.
    if (shown) {
      startHour = Math.min(startHour, shown.start.getHours());
      endHour = Math.max(endHour, shown.start.getHours());
    }

    const length = Math.max(1, endHour - startHour + 1);
    return Array.from({ length }, (_, i) => i + startHour);
  }, [settings.opening_time, settings.closing_time, bossMode, shown]);

  const daysToRender = viewMode === 'week' ? 7 : viewMode === '2week' ? 14 : 21;

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
    return Array.from({ length: daysToRender }, (_, i) => addDays(start, i));
  }, [cursorDate, daysToRender]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  useEffect(() => {
    if (lastSelectedDate.current === selectedDate) return;
    lastSelectedDate.current = selectedDate;
    setCursorDate(selectedDate);
  }, [selectedDate]);

  const gridCols = useMemo(() => {
    if (viewMode === 'week') return 'grid-cols-7';
    if (viewMode === '2week') return 'grid-cols-[repeat(10,1fr)_repeat(4,0.5fr)]';
    return 'grid-cols-[repeat(15,1fr)_repeat(6,0.5fr)]';
  }, [viewMode]);

  // Phones scroll the whole page, so a new view must start at its top.
  useEffect(() => {
    if (isPhone) window.scrollTo(0, 0);
  }, [isPhone, viewMode]);

  useEffect(() => {
    useCalendarStore.getState().setBookingToShow(null);
  }, []);

  // Once per layout: bring the booking into view as soon as it has loaded.
  useEffect(() => {
    if (!shown || hasScrolledFor.current === isPhone) return;
    const element = document.querySelector(`[data-booking-id="${shown.id}"]`);
    if (!element) return;
    hasScrolledFor.current = isPhone;
    element.scrollIntoView({ block: 'center', inline: 'center' });
  }, [shown, isPhone, appointments]);

  // FIXED: Consolidated Close logic to satisfy BookingForm onClose prop requirement
  const handleCloseBooking = () => {
    setShowBooking(false);
    setSelectedSlot(null);
  };

  const bookingForm = viewMode !== 'month' && showBooking && selectedSlot && (
      <BookingForm
        selectedSlot={selectedSlot}
        onClose={handleCloseBooking}
        onSuccess={() => {
          handleCloseBooking();
          fetchAppointments();
        }}
      />
    );

  if (isPhone) {
    const isMonth = viewMode === 'month';
    return (
      <div className="bg-white">
        <PhoneCalendarHeader
          date={cursorDate}
          onDateChange={setCursorDate}
          isMonth={isMonth}
          onViewChange={setViewMode}
          hasBookings={(day) =>
            appointments.some((a) => a.start_time && isSameDay(new Date(a.start_time as Date | string), day))
          }
        />
        {isMonth ? (
          <MonthView cursorDate={cursorDate} />
        ) : (
          <DayView
            date={cursorDate}
            bookings={appointments}
            shownId={shown?.id}
            onDateChange={setCursorDate}
            onSelectSlot={(slot) => {
              setSelectedSlot(slot);
              setShowBooking(true);
            }}
          />
        )}
        {bookingForm}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-neutral-50 overflow-hidden">
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-auto touch-pan-y"
      >
        <CalendarHeader
          cursorDate={cursorDate}
          setCursorDate={setCursorDate}
          viewMode={viewMode as any}
          setViewMode={setViewMode}
        />

        {viewMode === 'month' ? (
          <div className="max-w-7xl mx-auto px-4 pb-8">
            <MonthView cursorDate={cursorDate} />
          </div>
        ) : (
          <>
            <CalendarRibbon 
              weekDays={weekDays} 
              gridCols={gridCols} 
              workingDays={settings.working_days || []} 
            />

            <div className="relative z-0 w-full bg-white">
              <div className="grid grid-cols-[70px_1fr] min-h-max">
                <div className="bg-neutral-50/50 border-r border-neutral-100 select-none">
                  {timeSlots.map((hour) => (
                    <div key={hour} className="h-32 border-b border-neutral-100 text-right pr-4 pt-4">
                      <span className="text-[11px] font-black text-neutral-400 uppercase tracking-tighter">
                        {formatTime(setMinutes(setHours(new Date(), hour), 0).toISOString())}
                      </span>
                    </div>
                  ))}
                </div>

                <div className={cn('relative grid', gridCols)}>
                  {weekDays.map((day) => {
                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                    return (
                      <div
                        key={day.toISOString()}
                        className={cn(
                          'relative border-r border-neutral-100 last:border-0 min-h-full',
                          isToday(day) && 'bg-rose-50/10',
                          isWeekend && 'bg-neutral-200 opacity-60'
                        )}
                      >
                        {timeSlots.map((hour) => {
                          const slot = setMinutes(setHours(day, hour), 0);
                          return (
                            <div
                              key={`${day.toISOString()}-${hour}`}
                              className="h-32 border-b border-neutral-50 active:bg-rose-100/40 transition-colors cursor-pointer relative group"
                              onClick={() => {
                                setSelectedSlot(slot);
                                setShowBooking(true);
                              }}
                            >
                              <div className="absolute inset-0 p-1 flex flex-col gap-1 overflow-hidden">
                                {appointments
                                  .filter((a) => {
                                    if (!a.start_time) return false;
                                    const start = new Date(a.start_time as string | number | Date);
                                    
                                    // Check if this appointment should appear in this time slot
                                    // An appointment appears in a time slot if the appointment overlaps with that hour
                                    
                                    const isSameDay = (
                                      start.getDate() === day.getDate() &&
                                      start.getMonth() === day.getMonth() &&
                                      start.getFullYear() === day.getFullYear()
                                    );
                                    
                                    if (!isSameDay) return false;
                                    
                                    // Calculate total duration including buffer
                                    const serviceDuration = a.treatments?.reduce((sum, t) => sum + t.duration_minutes, 0) || a.treatment?.service_duration_minutes || 60;
                                    const bufferDuration = a.buffer_duration_minutes || 0;
                                    const totalMinutes = serviceDuration + bufferDuration;
                                    
                                    // Calculate appointment end time
                                    const appointmentEnd = new Date(start.getTime() + totalMinutes * 60000);
                                    
                                    // Calculate the time slot boundaries for this hour
                                    const slotStart = setHours(setMinutes(day, 0), hour);
                                    const slotEnd = setHours(setMinutes(day, 59), hour);
                                    
                                    // Check if appointment overlaps with this time slot
                                    // Appointment overlaps if:
                                    // - Appointment starts before the slot ends AND
                                    // - Appointment ends after the slot starts
                                    const overlaps = start < slotEnd && appointmentEnd > slotStart;
                                    
                                    return overlaps;
                                  })
                                  .map((a) => (
                                    <AppointmentCard key={a.id} appointment={a} isShown={a.id === shown?.id} />
                                  ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="h-20 bg-white" />
            </div>
          </>
        )}
      </div>

      {bookingForm}
    </div>
  );
}
