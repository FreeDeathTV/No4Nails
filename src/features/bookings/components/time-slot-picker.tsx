'use client';

import React from 'react';
import { format, parse, isValid } from 'date-fns';
import { formatTime } from '@/lib/utils/date-format-utils';
import { useSettingsStore } from '@/stores/settings-store';
import { logger } from '@/lib/logger';

import type { Treatment } from '@/lib/types/treatment-types';

interface TimeSlotPickerProps {
  selectedDate: Date;
  treatment: Treatment | null;
  slots: Date[]; // ALIGNMENT: Prefer Date objects to ensure utility-based formatting
  onSelectSlot: (isoString: string) => void;
  selectedSlot?: string;
}

/**
 * Authority: Master Alignment Protocol (v2.0)
 * Logic: ADR-013 (12h Display Gatekeeper)
 * Standard: Renders available intervals and returns ISO strings for DB-ready state.
 */
export function TimeSlotPicker({
  selectedDate,
  treatment,
  slots,
  onSelectSlot,
  selectedSlot
}: TimeSlotPickerProps) {
  const { settings } = useSettingsStore();

  if (!settings) return null;

  const workingDays = settings.working_days ?? [];
  const dayName = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
  })
    .format(selectedDate)
    .toLowerCase();

  const isClosedDay = !workingDays.includes(dayName as any);

  /**
   * FIX: Standardizes the transition from UI click to Form State.
   * Logic: Form requires yyyy-MM-dd'T'HH:mm for datetime-local sync.
   */
  const handleSlotClick = (slotDate: Date) => {
    if (!isValid(slotDate)) {
      logger.error('[TNR-ERROR] Invalid date passed to slot picker');
      return;
    }
    
    const isoString = format(slotDate, "yyyy-MM-dd'T'HH:mm");
    onSelectSlot(isoString);
  };

  if (isClosedDay) {
    return (
      <div className="p-6 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
        <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">
          Salon Closed
        </p>
      </div>
    );
  }

  if (!treatment) {
    return (
      <div className="p-6 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
        <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">
          Select Service First
        </p>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className="p-6 text-center bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
        <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">
          No Slots Available
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <span className="text-[10px] font-black uppercase text-neutral-400 tracking-widest px-1">
        Available Times
      </span>
      <div className="grid grid-cols-3 gap-2">
        {slots.map((slotDate: Date, index) => (
          <button
            key={`${slotDate.toISOString()}-${index}`}
            type="button"
            onClick={() => handleSlotClick(slotDate)}
            className={
              format(slotDate, "yyyy-MM-dd'T'HH:mm") === selectedSlot
                ? "py-3 px-2 rounded-xl bg-rose-50 border-2 border-rose-400 text-sm font-black text-rose-600 transition-all active:scale-95 shadow-sm"
                : "py-3 px-2 rounded-xl bg-white border-2 border-neutral-100 text-sm font-black text-neutral-900 hover:border-rose-400 hover:text-rose-500 transition-all active:scale-95 shadow-sm"
            }
          >
            {/* ALIGNMENT: ADR-013 Gatekeeper Usage */}
            {formatTime(slotDate.toISOString())}
          </button>
        ))}
      </div>
    </div>
  );
}
