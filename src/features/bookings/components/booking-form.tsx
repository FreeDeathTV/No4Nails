'use client';

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { format, isValid, parseISO, isBefore, startOfToday } from 'date-fns';

import { TimeSlotPicker } from '@/features/bookings/components/time-slot-picker';
import { ColourPicker } from '@/features/colours/components/colour-picker';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { calcAvailability } from '@/features/bookings/utils/calc-availability-utils';
import { generateSlotsForDay } from '@/features/bookings/utils/generate-slots';
import { formatTime } from '@/lib/utils/date-format-utils';
import { logger } from '@/lib/logger';
import { useCalendarStore } from '@/stores/calendar-store';
import { useClientStore } from '@/stores/client-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTreatmentStore } from '@/stores/treatment-store';

import type { Appointment, SchedulableAppointment } from '@/lib/types/appointment-types';
import type { Client } from '@/lib/types/client-types';
import type { Treatment } from '@/lib/types/treatment-types';

interface BookingFormProps {
  selectedSlot?: Date;
  onClose: () => void;
  onSuccess?: () => void;
}

const HTML_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";

/**
 * Authority: Master Alignment Protocol (v2.0)
 * Logic: ADR-012 (Smart Buffer Override) & ADR-013 (Utility-First Formatting)
 * Standards: Named exports, Absolute imports, Zero 'any' types.
 */
export function BookingForm({ selectedSlot, onClose, onSuccess }: BookingFormProps) {
  const formRef = useRef<HTMLDivElement>(null);
  
  const { treatments } = useTreatmentStore();
  const { clients } = useClientStore();
  const { appointments } = useCalendarStore();
  const { settings } = useSettingsStore();
  const { createAppointment } = useBookingMutations();

  const [clientId, setClientId] = useState('');
  const [treatmentIds, setTreatmentIds] = useState<string[]>([]);
  const [colourId, setColourId] = useState<string | null>(null);
  const [startTime, setStartTime] = useState(
    selectedSlot && isValid(selectedSlot) 
      ? format(selectedSlot, HTML_INPUT_FORMAT) 
      : ''
  );
  
  // Logic: Hydrate default buffer from Global Settings per ADR 012
  const [bufferMinutes, setBufferMinutes] = useState<number>(
    settings?.default_buffer ?? 15
  );
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (formRef.current && !formRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose]);

  useEffect(() => {
    if (selectedSlot && isValid(selectedSlot)) {
      setStartTime(format(selectedSlot, HTML_INPUT_FORMAT));
    }
  }, [selectedSlot]);

  const selectedTreatments = useMemo(
    () => treatments.filter((t) => treatmentIds.includes(t.id)),
    [treatments, treatmentIds]
  );

  const totalDuration = useMemo(
    () => selectedTreatments.reduce((acc, t) => acc + t.service_duration_minutes, 0),
    [selectedTreatments]
  );

  // Create a virtual treatment for availability calculation that represents the sum
  const virtualTreatment = useMemo(() => {
     if (selectedTreatments.length === 0) return null;
     return {
        ...selectedTreatments[0],
        service_duration_minutes: totalDuration,
     };
  }, [selectedTreatments, totalDuration]);

  const startAsDate = useMemo(() => {
    if (!startTime) return selectedSlot && isValid(selectedSlot) ? selectedSlot : new Date();
    const parsed = parseISO(startTime);
    return isValid(parsed) ? parsed : (selectedSlot ?? new Date());
  }, [startTime, selectedSlot]);

  const isPastDate = useMemo(() => isBefore(startAsDate, startOfToday()), [startAsDate]);

  /**
   * Authority: ADR 012 Smart Buffer Logic
   * Note: Duration must include the dynamic buffer override.
   */
  const availability = useMemo(() => {
    if (!startAsDate || !isValid(startAsDate) || !virtualTreatment || !settings) return null;

    return calcAvailability({
      selected_start: startAsDate,
      duration_minutes: virtualTreatment.service_duration_minutes,
      new_buffer_minutes: bufferMinutes,
      override_enabled: overrideEnabled,
      appointments: appointments as unknown as SchedulableAppointment[],
      settings,
    });
  }, [appointments, bufferMinutes, overrideEnabled, virtualTreatment, startAsDate, settings]);

  /**
   * FIX: Corrected signature for generateSlotsForDay (ADR 012)
   * Result: Returns Date[] to satisfy TimeSlotPicker strict prop type.
   */
  const slots = useMemo((): Date[] => {
    if (!virtualTreatment || !isValid(startAsDate) || !settings) return [];
    return generateSlotsForDay(
      startAsDate, 
      virtualTreatment, 
      appointments as unknown as SchedulableAppointment[], 
      settings,
      bufferMinutes // 5th Argument added for Buffer alignment
    );
  }, [startAsDate, virtualTreatment, appointments, settings, bufferMinutes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedTreatments.length === 0) {
      setError('Please select at least one treatment');
      return;
    }

    try {
      await createAppointment({
        client_id: clientId,
        treatment_ids: treatmentIds,
        start_time: startAsDate.toISOString(),
        // service_duration_minutes: totalDuration, // Removed from CreateAppointmentInput
        buffer_duration_minutes: bufferMinutes,
        status: 'confirmed',
        is_personal: false,
        colour_id: colourId,
        notes: notes.trim() ? notes.trim() : undefined,
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      logger.error('[TNR-ERROR] Booking submission failed', { err });
      setError(err.message || 'Failed to create appointment');
    }
  };

  if (!settings) return null;

  return (
    <div className="sheet-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div 
        ref={formRef}
        className="sheet w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-neutral-200 max-h-[90dvh] flex flex-col"
      >
        <form onSubmit={handleSubmit} className="p-8 phone:p-5 phone:pb-0 space-y-6 overflow-y-auto">
          <div className="flex justify-between items-center">
            <h3 className="text-2xl font-black italic uppercase tracking-tighter text-neutral-900 leading-none">
              New Booking
            </h3>
            <button type="button" onClick={onClose} className="p-2 hover:bg-neutral-100 rounded-full transition-colors">
               <svg className="w-6 h-6 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {availability?.clash && (
            <div className={`p-4 border text-xs font-bold rounded-2xl ${
              overrideEnabled ? 'bg-red-50 border-red-200 text-red-600' : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}>
              {overrideEnabled 
                ? 'Manual Override Active: Overlapping bookings permitted.' 
                : `Clash detected. Suggested: ${formatTime(availability.earliest_safe_start.toISOString())}`}
            </div>
          )}

          <div className="space-y-4">
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} required className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl outline-none focus:ring-2 focus:ring-rose-400 font-bold">
              <option value="">Select Client</option>
              {clients.map((c: Client) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl max-h-48 overflow-y-auto">
              <div className="text-xs font-bold text-neutral-400 mb-2 uppercase tracking-widest">Select Services</div>
              {treatments.map((t: Treatment) => (
                <label key={t.id} className="flex items-center gap-3 py-2 cursor-pointer hover:bg-neutral-100 rounded px-2 -mx-2">
                  <input 
                    type="checkbox" 
                    checked={treatmentIds.includes(t.id)}
                    onChange={(e) => {
                      if (e.target.checked) setTreatmentIds([...treatmentIds, t.id]);
                      else setTreatmentIds(treatmentIds.filter(id => id !== t.id));
                    }}
                    className="w-5 h-5 rounded text-rose-500 focus:ring-rose-400 border-neutral-300"
                  />
                  <div className="flex-1">
                    <span className="text-sm font-bold text-neutral-800 block">{t.name}</span>
                    <span className="text-xs text-neutral-500 font-medium">{t.service_duration_minutes} mins</span>
                  </div>
                </label>
              ))}
            </div>

            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl">
               <div className="text-xs font-bold text-neutral-400 mb-2 uppercase tracking-widest">Select Colour</div>
               <ColourPicker selectedColourId={colourId} onSelect={(id) => setColourId(id === colourId ? null : id)} />
            </div>

            <div className="flex items-center gap-2 p-1 text-[10px] font-black uppercase text-neutral-400 tracking-widest">
              <label className="flex-1">Smart Buffer (mins)</label>
              <input 
                type="number" 
                value={bufferMinutes} 
                onChange={(e) => setBufferMinutes(Number(e.target.value))} 
                className="w-20 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-center font-black text-neutral-900"
              />
            </div>

            <label className="flex items-center gap-3 p-3 bg-neutral-50 rounded-2xl border border-neutral-200 cursor-pointer">
              <input type="checkbox" checked={overrideEnabled} onChange={(e) => setOverrideEnabled(e.target.checked)} className="w-5 h-5 rounded border-neutral-300 text-rose-400 focus:ring-rose-400" />
              <span className="text-xs font-black uppercase text-neutral-700">Manual Override</span>
            </label>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">
                Visit Notes
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:border-rose-400 focus:bg-white outline-none min-h-[90px] font-medium text-sm"
                placeholder="Carry-forward details like infections, damage, or preferences..."
              />
            </div>
          </div>

          {/* ALIGNMENT: TimeSlotPicker now strictly receives Date[] for ADR-013 Gatekeeping */}
          <TimeSlotPicker 
            selectedDate={startAsDate} 
            treatment={virtualTreatment} 
            slots={slots} 
            onSelectSlot={(isoString) => setStartTime(isoString)} 
            selectedSlot={startTime}
          />

          {error && <p className="text-red-500 text-xs font-bold">{error}</p>}

          <div className="flex gap-4 pt-4 phone:sticky phone:bottom-0 phone:-mx-5 phone:border-t phone:border-neutral-200 phone:bg-white phone:p-4">
            <button type="button" onClick={onClose} className="flex-1 py-4 border-2 border-neutral-900 text-neutral-900 rounded-2xl font-black uppercase tracking-tighter hover:bg-neutral-50 transition-all">
              Back
            </button>
            <button 
              type="submit" 
              disabled={isPastDate && !overrideEnabled} 
              className="flex-[2] py-4 bg-rose-400 text-white rounded-2xl font-black uppercase tracking-tighter shadow-lg hover:bg-rose-500 disabled:bg-neutral-200 transition-all"
            >
              {isPastDate && !overrideEnabled ? 'Past Date' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
