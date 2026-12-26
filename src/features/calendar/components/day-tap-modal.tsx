'use client';

import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/cn';
import { useAppStore } from '@/stores/app-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { PersonalEventForm } from '@/features/bookings/components/personal-event-form';

interface DayTapModalProps {
  date: Date;
  onClose: () => void;
  onSelectProfessional: () => void;
}

export function DayTapModal({ date, onClose, onSelectProfessional }: DayTapModalProps) {
  const { setMode } = useAppStore();
  const setSelectedDate = useCalendarStore((s) => s.setSelectedDate);

  const [step, setStep] = React.useState<'choice' | 'personal'>('choice');

  const handlePersonal = () => {
    setMode('personal');
    setSelectedDate(date);
    setStep('personal');
  };

  const handleProfessional = () => {
    onSelectProfessional();
  };

  return (
    <div className="sheet-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <Card className="sheet w-full max-w-md bg-white border border-neutral-200 rounded-3xl overflow-hidden">
        {step === 'choice' ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-500">
                  Day options
                </p>
                <h2 className="text-xl font-black tracking-tight text-neutral-900">
                  What do you want to add?
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-black uppercase tracking-[0.2em] text-neutral-400 hover:text-neutral-600"
              >
                Close
              </button>
            </div>

            <div className="grid gap-3">
              <button
                type="button"
                onClick={handlePersonal}
                className={cn(
                  'w-full text-left p-4 rounded-2xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-500">
                    Personal
                  </span>
                  <Badge variant="outline" className="text-[9px] uppercase tracking-[0.2em]">
                    Month View
                  </Badge>
                </div>
                <p className="text-sm font-bold text-neutral-900">
                  Add a personal entry, note, or all-day reminder.
                </p>
              </button>

              <button
                type="button"
                onClick={handleProfessional}
                className={cn(
                  'w-full text-left p-4 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 transition-colors'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-500">
                    Professional
                  </span>
                  <Badge variant="outline" className="text-[9px] uppercase tracking-[0.2em]">
                    Week View
                  </Badge>
                </div>
                <p className="text-sm font-bold text-neutral-900">
                  Switch to professional mode and open the booking card.
                </p>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4">
            <PersonalEventForm
              initialStart={date}
              onSuccess={onClose}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
