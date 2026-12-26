'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, addMonths, format } from 'date-fns';

import { useAppStore } from '@/stores/app-store';
import { cn } from '@/lib/utils/cn';

interface CalendarHeaderProps {
  cursorDate: Date;
  setCursorDate: React.Dispatch<React.SetStateAction<Date>>;
  viewMode: 'week' | '2week' | '3week' | 'month';
  setViewMode: (mode: 'week' | '2week' | '3week' | 'month') => void;
}

export function CalendarHeader({
  cursorDate,
  setCursorDate,
  viewMode,
  setViewMode,
}: CalendarHeaderProps) {
  const { mode, setMode } = useAppStore();
  const isProfessional = mode === 'professional';

  // Logic to jump based on view mode
  const jumpDays = viewMode === 'week' ? 7 : viewMode === '2week' ? 14 : 21;

  // Mode-aware branding and accent colors
  const brandColor = isProfessional ? 'text-rose-400' : 'text-emerald-500';
  const accentHover = isProfessional ? 'hover:text-rose-500' : 'hover:text-emerald-500';
  const todayBg = isProfessional ? 'bg-neutral-900 hover:bg-rose-500' : 'bg-neutral-900 hover:bg-emerald-500';

  return (
    <header className="w-full bg-white border-b border-neutral-200 p-6 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col gap-4">
          {/* TOP ROW: BRAND & DATE */}
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            {/* BRAND */}
            <div className="hidden md:block">
              <span className={`text-[11px] font-black uppercase tracking-[0.3em] ${brandColor} block mb-1`}>
                The Nail Room
              </span>
              <span className="text-[11px] font-black uppercase tracking-[0.3em] text-neutral-400 block">
                at No4
              </span>
            </div>

            {/* SPACER WITH LOGO */}
            <div className="flex-1 flex items-center justify-center">
              <img 
                src="/nails4.png" 
                alt="Business Logo" 
                className="h-24 md:h-40 w-auto object-contain"
              />
            </div>

            {/* DATE DISPLAY - RIGHT SIDE */}
            <div className="text-center md:text-right">
              <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tighter text-neutral-900 leading-[0.8]">
                {viewMode === 'month' ? format(cursorDate, 'MMMM yyyy') : format(cursorDate, 'EEEE do')}
              </h1>
              <p className="text-3xl md:text-4xl font-black uppercase tracking-tight text-neutral-300">
                {viewMode === 'month' ? 'Monthly View' : format(cursorDate, 'MMMM')}
              </p>
            </div>
          </div>

          {/* BOTTOM ROW: CONTROLS */}
          <div className="flex flex-wrap justify-between items-center gap-4 w-full">
            <div className="flex items-center bg-neutral-100 p-1.5 rounded-2xl border border-neutral-200 shadow-inner">
              <button
                className={`p-3 rounded-xl hover:bg-white ${accentHover} active:scale-95 transition-all text-neutral-500`}
                onClick={() =>
                  setCursorDate((d) => (viewMode === 'month' ? addMonths(d, -1) : addDays(d, -jumpDays)))
                }
              >
                <ChevronLeft size={24} strokeWidth={2.5} />
              </button>

              <div className="w-px h-8 bg-neutral-200 mx-1" />

              <button
                className={`p-3 rounded-xl hover:bg-white ${accentHover} active:scale-95 transition-all text-neutral-500`}
                onClick={() =>
                  setCursorDate((d) => (viewMode === 'month' ? addMonths(d, 1) : addDays(d, jumpDays)))
                }
              >
                <ChevronRight size={24} strokeWidth={2.5} />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden md:flex items-center bg-neutral-100 p-1.5 rounded-2xl border border-neutral-200 shadow-inner">
                {(['week', '2week', '3week', 'month'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setViewMode(mode);
                      if (mode === 'month') {
                        setMode('personal');
                      } else {
                        setMode('professional');
                      }
                    }}
                    className={cn(
                      'px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                      viewMode === mode
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-400 hover:text-neutral-600'
                    )}
                  >
                    {mode === '2week' ? '2W' : mode === '3week' ? '3W' : mode === 'month' ? 'Month' : 'Week'}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setCursorDate(new Date())}
                className={`px-5 py-2 rounded-xl text-white font-black uppercase italic tracking-tight transition-all active:scale-95 ${todayBg}`}
              >
                Today
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
