'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatTime } from '@/lib/utils/date-format-utils';
import { logger } from '@/lib/logger';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { useClientStore } from '@/stores/client-store';
import { useTreatmentStore } from '@/stores/treatment-store';
import { useAppStore } from '@/stores/app-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { ClientCard } from '@/features/clients/components/client-card';
import { Portal } from '@/components/ui/portal';
import { SendToClient } from '@/features/bookings/components/send-to-client';
import { Send, X, Clock, Calendar, CheckCircle, Trash2, Plus } from 'lucide-react';
import { MoveBooking } from '@/features/bookings/components/move-booking';
import { clientMessage, type BookingDetails } from '@/features/bookings/utils/client-message';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { format } from 'date-fns';
import type { AppointmentTreatment, PaymentMethod } from '@/lib/types/appointment-types';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

interface BookingCardProps {
  appointment: BookingWithDetails;
  onClose: () => void;
  /** Given where the calendar is not already on screen. */
  onViewInCalendar?: () => void;
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
];

/**
 * Authority: Master Alignment Protocol (v2.0)
 * Logic: Preserved Cancellation Saga (ADR-011) & Success Routing.
 * Visual: High-contrast WOW palette, Rose-tinted shadows, and Glassmorphism.
 */
export function BookingCard({ appointment, onClose, onViewInCalendar }: BookingCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [showClientProfile, setShowClientProfile] = useState(false);
  const [notes, setNotes] = useState(appointment.notes ?? '');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isAddingTreatment, setIsAddingTreatment] = useState(false);
  const [selectedTreatmentId, setSelectedTreatmentId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [viewStep, setViewStep] = useState<'workspace' | 'checkout' | 'receipt'>('workspace');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [movedTo, setMovedTo] = useState<Date | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [isTakingPayment, setIsTakingPayment] = useState(false);
  const [checkoutFailed, setCheckoutFailed] = useState(false);
  const [isReminderSet, setIsReminderSet] = useState(false);
  const [confirming, setConfirming] = useState<'cancel' | 'complete' | 'undo' | { treatment: AppointmentTreatment } | null>(null);
  
  const { 
    updateAppointment, 
    setCheckout,
    addTreatmentToAppointment,
    removeTreatmentFromAppointment
  } = useBookingMutations();
  const { clients } = useClientStore();
  const { treatments: allTreatments } = useTreatmentStore();
  const addReminder = useAppStore((state) => state.addReminder);
  const setSelectedDate = useCalendarStore((state) => state.setSelectedDate);
  const fetchAppointments = useCalendarStore((state) => state.fetchAppointments);
  const fullClient = appointment.client_id
    ? clients.find((c) => c.id === appointment.client_id)
    : null;

  // Handle Click Outside & Escape Key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showClientProfile) {
          setShowClientProfile(false);
          return;
        }
        onClose();
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (showClientProfile) return;
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose, showClientProfile]);

  // Marks the booking as cancelled rather than deleting it: it leaves the diary but stays in the client's history.
  const handleCancel = async () => {
    await updateAppointment(appointment.id, { status: 'cancelled' });
    onClose();
  };

  const handleStatusChange = async (newStatus: 'confirmed', options?: { closeAfter?: boolean }) => {
    try {
      await updateAppointment(appointment.id, { status: newStatus });
      if (options?.closeAfter !== false) {
        onClose();
      }
    } catch (err) {
      logger.error('Status update failed', { err });
    }
  };

  const handleComplete = () => {
    setConfirming(null);
    setViewStep('checkout');
  };

  const bookingName = appointment.is_personal ? 'this personal event' : `${fullClient?.name ?? 'this client'}’s booking`;
  const bookingWhen = appointment.start_time
    ? `${format(new Date(appointment.start_time as Date), 'EEEE d MMMM')} at ${formatTime(appointment.start_time as Date)}`
    : null;

  const handleSaveNotes = async () => {
    if (isSavingNotes) return;
    try {
      setIsSavingNotes(true);
      await updateAppointment(appointment.id, { notes: notes.trim() ? notes.trim() : null });
    } catch (err) {
      logger.error('Notes update failed', { err });
    } finally {
      setIsSavingNotes(false);
    }
  };

  const duration =
    typeof appointment.total_duration_minutes === 'number'
      ? appointment.total_duration_minutes
      : appointment.treatment?.service_duration_minutes || 0;

  const subtotal =
    typeof appointment.total_price === 'number'
      ? appointment.total_price
      : Number(appointment.total_price || 0);

  const finalTotal = Math.min(subtotal, Math.max(subtotal - Math.round(discountAmount * 100), 0));

  const preferredIntervalWeeks =
    typeof (fullClient as any)?.preferred_rebooking_interval_weeks === 'number'
      ? (fullClient as any).preferred_rebooking_interval_weeks
      : 4;

  const baseDate = appointment.start_time ? new Date(appointment.start_time as Date) : new Date();
  const recommendedDate = new Date(
    baseDate.getTime() + preferredIntervalWeeks * 7 * 24 * 60 * 60 * 1000
  );
  const reminderDate = new Date(
    recommendedDate.getTime() - 3 * 24 * 60 * 60 * 1000
  );

  const isPaid = Boolean(appointment.completed_at);

  const bookingDetails = (start: Date): BookingDetails => ({
    id: appointment.id,
    clientName: fullClient?.name ?? '',
    start,
    minutes: duration,
    treatments: appointment.treatments?.map((t) => t.name) ?? [],
    pricePence: subtotal,
  });

  // Only now is the calendar refreshed: the booking leaves this day, and this pop-up with it.
  const finishMove = async () => {
    setMovedTo(null);
    onClose();
    await fetchAppointments();
  };

  const handleConfirmPayment = async () => {
    if (!paymentMethod || isTakingPayment) return;
    setIsTakingPayment(true);
    setCheckoutFailed(false);
    try {
      await setCheckout(appointment.id, {
        amount_paid: finalTotal,
        discount: subtotal - finalTotal,
        payment_method: paymentMethod,
      });
      setViewStep('receipt');
    } catch {
      setCheckoutFailed(true);
    } finally {
      setIsTakingPayment(false);
    }
  };

  const handleRebook = () => {
    setSelectedDate(recommendedDate);
    router.push('/');
    onClose();
  };

  const handleSetReminder = () => {
    try {
      addReminder({
        id: crypto.randomUUID(),
        client_id: appointment.client_id ?? null,
        client_name: fullClient?.name ?? null,
        appointment_id: appointment.id,
        due_at: reminderDate.toISOString(),
        message: `Time to rebook ${fullClient?.name || 'client'} on ${recommendedDate.toLocaleDateString('en-GB')}`,
      });
      setIsReminderSet(true);
    } catch (err) {
      logger.error('Set reminder failed', { err });
    }
  };

  return (
    <Portal>
      <div
        className="sheet-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-md p-4 animate-in fade-in duration-200"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div 
          ref={cardRef}
          className="sheet w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-[2.5rem] shadow-[0_32px_64px_rgba(225,29,72,0.25)] border border-rose-100"
        >
        {/* Header: Navigation Rose Palette */}
        <div className="bg-[#FFF1F2] p-8 phone:p-5 relative border-b border-rose-100">
          <button 
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-full bg-white shadow-sm text-rose-500 hover:scale-110 transition-transform"
          >
            <X size={20} />
          </button>

          <div className="flex items-center gap-3 mb-2">
             <span className="px-3 py-1 bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest rounded-full shadow-lg shadow-rose-200">
               {isPaid ? 'Paid' : appointment.status}
             </span>
             
             {/* Client First Name - Quick Identification */}
             {appointment.is_personal || !fullClient ? (
               <h2 className="text-3xl font-black italic uppercase tracking-tighter text-neutral-900 leading-none">
                 {appointment.is_personal ? 'Personal Block' : (appointment.client?.name || 'Client Record')}
               </h2>
             ) : (
               <button
                 type="button"
                 onClick={() => setShowClientProfile(true)}
                 className="text-left group"
                 aria-label={`Open history for ${fullClient.name}`}
               >
                 <span className="block text-3xl font-black italic uppercase tracking-tighter text-neutral-900 leading-none group-hover:text-rose-500 transition-colors">
                   {fullClient.name.split(' ')[0]} {/* First name only for quick ID */}
                 </span>
                 <span className="mt-1 inline-flex items-center text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">
                   View History
                 </span>
               </button>
             )}
          </div>

          {/* Treatment Shorthands - Quick Service Reference */}
          <div className="flex items-center gap-2 mb-3">
            <Calendar size={14} className="text-[#E11D48] flex-shrink-0" />
            <div className="flex items-center gap-2">
              {appointment.treatments?.length ? (
                appointment.treatments.map((t, index) => {
                  // Find the treatment details from the store to get shorthand
                  const treatmentDetails = allTreatments.find(tr => tr.id === t.treatment_id);
                  const shorthand = treatmentDetails?.shorthand || t.name.substring(0, 3).toUpperCase();
                  
                  return (
                    <span
                      key={t.id}
                      className="px-2 py-1 bg-[#FFF1F2] text-[#E11D48] text-xs font-black uppercase tracking-widest rounded-full border border-rose-100 shadow-sm"
                    >
                      {shorthand}
                      {index < appointment.treatments.length - 1 && ' • '}
                    </span>
                  );
                })
              ) : appointment.personal_title ? (
                <span className="px-2 py-1 bg-neutral-100 text-neutral-600 text-xs font-black uppercase tracking-widest rounded-full">
                  {appointment.personal_title}
                </span>
              ) : (
                <span className="px-2 py-1 bg-neutral-100 text-neutral-400 text-xs font-black uppercase tracking-widest rounded-full">
                  No Services
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-8 phone:p-5 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
              <p className="text-[10px] font-black uppercase text-neutral-400 tracking-widest mb-1 flex items-center gap-1">
                <Calendar size={12} /> Date
              </p>
              <p className="text-lg font-bold text-neutral-900">
                {appointment.start_time ? format(new Date(appointment.start_time as Date), 'EEEE d MMMM yyyy') : 'TBC'}
              </p>
            </div>
            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
              <p className="text-[10px] font-black uppercase text-neutral-400 tracking-widest mb-1 flex items-center gap-1">
                <Clock size={12} /> Time
              </p>
              <p className="text-lg font-bold text-neutral-900">
                {appointment.start_time ? formatTime(appointment.start_time as Date) : 'TBC'}
              </p>
            </div>
            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
              <p className="text-[10px] font-black uppercase text-neutral-400 tracking-widest mb-1">Duration</p>
              <p className="text-lg font-bold text-neutral-900">{duration}m</p>
            </div>
          </div>

          {appointment.start_time && !appointment.is_all_day && !isPaid && (
            <button
              type="button"
              onClick={() => setIsMoving(true)}
              className="flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 active:bg-neutral-100"
            >
              <Clock size={18} />
              Change date or time
            </button>
          )}

          {onViewInCalendar && (
            <button
              type="button"
              onClick={onViewInCalendar}
              className="flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 active:bg-neutral-100"
            >
              <Calendar size={18} />
              View in calendar
            </button>
          )}

          {!appointment.is_personal && fullClient && appointment.start_time && (
            <button
              type="button"
              onClick={() => setIsSending(true)}
              className="flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 active:bg-neutral-100"
            >
              <Send size={18} />
              Send to client
            </button>
          )}

          {/* Treatments List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                Treatments
              </label>
              <button 
                onClick={() => setIsAddingTreatment(!isAddingTreatment)}
                className="text-[10px] font-black uppercase tracking-widest text-rose-500 hover:text-rose-600 flex items-center gap-1"
              >
                <Plus size={12} /> Add
              </button>
            </div>
            
            {isAddingTreatment && (
              <div className="flex flex-col gap-2 mb-2 animate-in fade-in slide-in-from-top-2">
                <div className="flex gap-2">
                <select 
                  value={selectedTreatmentId}
                  onChange={(e) => setSelectedTreatmentId(e.target.value)}
                  className="flex-1 p-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-bold"
                >
                  <option value="">Select Treatment...</option>
                  {allTreatments.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.service_duration_minutes}m - £{(Number(t.price_default) / 100).toFixed(2)})</option>
                  ))}
                </select>
                <button
                  onClick={async () => {
                    if (!selectedTreatmentId) return;
                    setError(null);
                    try {
                      await addTreatmentToAppointment(appointment.id, selectedTreatmentId);
                      setIsAddingTreatment(false);
                      setSelectedTreatmentId('');
                    } catch (err: any) {
                      setError(err.message || 'Failed to add treatment');
                    }
                  }}
                  disabled={!selectedTreatmentId}
                  className="px-3 py-1 bg-rose-500 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  Add
                </button>
                </div>
                {error && <p className="text-[10px] font-bold text-red-500">{error}</p>}
              </div>
            )}

            <div className="space-y-2">
              {appointment.treatments?.map((t) => (
                <div key={t.id} className="flex items-center justify-between p-3 bg-neutral-50 rounded-2xl border border-neutral-100">
                   <div>
                     <p className="text-sm font-bold text-neutral-900">{t.name}</p>
                     <p className="text-xs text-neutral-500 font-medium">{t.duration_minutes}m • £{(Number(t.price) / 100).toFixed(2)}</p>
                   </div>
                   <button
                     onClick={() => setConfirming({ treatment: t })}
                     aria-label={`Remove ${t.name}`}
                     className="p-3 text-neutral-400 hover:text-red-500 transition-colors"
                   >
                     <Trash2 size={14} />
                   </button>
                </div>
              ))}
              {(!appointment.treatments || appointment.treatments.length === 0) && (
                 <div className="p-3 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200 text-center text-xs text-neutral-400 font-medium">
                   No treatments added
                 </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
              Session Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={handleSaveNotes}
              placeholder="Add notes for this treatment..."
              className="w-full min-h-[110px] p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-semibold text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNotes}
                className="px-4 py-2 text-[10px] font-black uppercase tracking-widest rounded-full border border-neutral-200 text-neutral-500 hover:border-rose-300 hover:text-rose-500 transition-colors"
              >
                {isSavingNotes ? 'Saving...' : 'Save Notes'}
              </button>
            </div>
          </div>

          {viewStep === 'workspace' && (
            <div className="flex flex-col gap-3 pt-2">
              {appointment.status === 'deposit_paid' && (
                <button
                  onClick={() => handleStatusChange('confirmed', { closeAfter: true })}
                  className="w-full py-5 bg-indigo-500 text-white rounded-3xl font-black uppercase tracking-tighter shadow-xl shadow-indigo-100 hover:bg-indigo-600 transition-all active:scale-95"
                >
                  Confirm Booking
                </button>
              )}

              {isPaid ? (
                <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                  <p className="text-base font-bold text-emerald-900">
                    Paid £{((appointment.amount_paid ?? 0) / 100).toFixed(2)}
                    {appointment.payment_method &&
                      ` by ${PAYMENT_METHODS.find((m) => m.value === appointment.payment_method)?.label.toLowerCase()}`}{' '}
                    on {format(new Date(appointment.completed_at as Date), 'd MMMM yyyy')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirming('undo')}
                    className="min-h-[2.75rem] text-base font-bold text-emerald-900 underline"
                  >
                    Undo payment
                  </button>
                </div>
              ) : (
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirming('cancel')}
                  className="flex-1 py-5 border-2 border-neutral-200 text-red-700 rounded-3xl px-2 font-black uppercase leading-tight tracking-tighter hover:border-red-200 hover:text-red-500 hover:bg-red-50 transition-all flex items-center justify-center gap-2"
                >
                  {appointment.is_personal ? 'Remove event' : 'Cancel booking'}
                </button>

                {!appointment.is_personal && (
                  <button
                    onClick={() => setConfirming('complete')}
                    className="flex-1 py-5 bg-neutral-900 text-white rounded-3xl font-black uppercase tracking-tighter shadow-2xl hover:bg-black transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    <CheckCircle size={18} />
                    Complete
                  </button>
                )}
              </div>
              )}
            </div>
          )}

          {viewStep === 'checkout' && (
            <div className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-neutral-500">
                  Checkout
                </span>
                <span className="text-xs font-semibold text-neutral-500">
                  {appointment.treatments?.length || 0} items
                </span>
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto">
                {appointment.treatments?.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between text-sm text-neutral-800"
                  >
                    <span className="font-semibold">{t.name}</span>
                    <span className="text-neutral-600">
                      {t.duration_minutes}m • £{(Number(t.price) / 100).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-600">Discount (£)</span>
                <input
                  type="number"
                  value={discountAmount || ''}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setDiscountAmount(Number.isNaN(value) ? 0 : value);
                  }}
                  min="0"
                  step="0.01"
                  aria-label="Discount in pounds"
                  className="w-24 px-2 py-1 text-right text-sm font-semibold bg-neutral-50 border border-neutral-200 rounded-xl"
                />
              </div>

              <fieldset className="pt-1">
                <legend className="mb-2 text-xs font-semibold text-neutral-600">How did they pay?</legend>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={paymentMethod === value}
                      onClick={() => setPaymentMethod(value)}
                      className={`min-h-[2.75rem] rounded-xl border-2 text-sm font-bold ${
                        paymentMethod === value
                          ? 'border-neutral-900 bg-neutral-900 text-white'
                          : 'border-neutral-300 text-neutral-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-black uppercase tracking-widest text-neutral-800">
                  Total
                </span>
                <span className="text-lg font-black text-neutral-900">
                  £{(finalTotal / 100).toFixed(2)}
                </span>
              </div>

              {checkoutFailed && (
                <p role="alert" className="text-sm font-bold text-red-700">
                  The payment wasn’t saved. Please try again.
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setViewStep('workspace')}
                  className="flex-1 py-3 border-2 border-neutral-200 text-neutral-500 rounded-2xl text-xs font-black uppercase tracking-widest hover:border-neutral-300 hover:bg-neutral-50 transition-all"
                >
                  Back
                </button>
                <button
                  onClick={handleConfirmPayment}
                  disabled={!paymentMethod || isTakingPayment}
                  className="flex-1 py-3 bg-neutral-900 text-white disabled:bg-neutral-200 disabled:text-neutral-600 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-black transition-all"
                >
                  Payment Received
                </button>
              </div>
            </div>
          )}

          {viewStep === 'receipt' && (
            <div className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-neutral-900">
                  Payment recorded for {fullClient?.name || appointment.client?.name || 'Client'}.
                </p>
                <p className="text-xs text-neutral-500">
                  Total paid £{((appointment.amount_paid ?? finalTotal) / 100).toFixed(2)} on{' '}
                  {new Date().toLocaleDateString('en-GB')}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-neutral-700">
                  Recommended rebook date:{' '}
                  {recommendedDate.toLocaleDateString('en-GB')}
                </p>
                <p className="text-xs text-neutral-500">
                  A reminder would show in the calendar from {reminderDate.toLocaleDateString('en-GB')}.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={handleRebook}
                  className="flex-1 py-3 bg-neutral-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-black transition-all"
                >
                  Rebook Now
                </button>
                <button
                  onClick={handleSetReminder}
                  disabled={isReminderSet}
                  className="flex-1 py-3 border-2 border-rose-200 text-rose-500 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-rose-50 transition-all"
                >
                  {isReminderSet ? 'Reminder set' : 'Set Reminder'}
                </button>
              </div>

              <button
                onClick={onClose}
                className="w-full mt-1 py-3 border border-neutral-200 text-neutral-500 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-neutral-50 transition-all"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
        {isMoving && (
          <MoveBooking
            booking={appointment}
            minutes={duration}
            onClose={() => setIsMoving(false)}
            onMoved={(start) => {
              setIsMoving(false);
              if (appointment.is_personal || !fullClient) finishMove();
              else setMovedTo(start);
            }}
          />
        )}
        {movedTo && fullClient && (
          <SendToClient
            title="Moved. Let them know?"
            text={clientMessage({ ...bookingDetails(movedTo) }).replace(
              'here are your appointment details:',
              'your appointment has moved. The new details are:'
            )}
            booking={bookingDetails(movedTo)}
            phone={fullClient.phone}
            onClose={finishMove}
          />
        )}
        {isSending && fullClient && (
          <SendToClient
            booking={bookingDetails(new Date(appointment.start_time as Date))}
            phone={fullClient.phone}
            onClose={() => setIsSending(false)}
          />
        )}
        {confirming === 'cancel' && (
          <ConfirmDialog
            title={appointment.is_personal ? 'Remove this event?' : 'Cancel this booking?'}
            confirmLabel={appointment.is_personal ? 'Yes, remove event' : 'Yes, cancel booking'}
            keepLabel={appointment.is_personal ? 'Keep event' : 'Keep booking'}
            isDestructive
            onConfirm={handleCancel}
            onKeep={() => setConfirming(null)}
          >
            <p>
              This takes <strong>{bookingName}</strong>
              {bookingWhen && ` on ${bookingWhen}`} off the calendar and frees the time.
            </p>
          </ConfirmDialog>
        )}
        {confirming === 'undo' && (
          <ConfirmDialog
            title="Undo this payment?"
            confirmLabel="Yes, undo payment"
            keepLabel="Keep payment"
            isDestructive
            onConfirm={async () => {
              await setCheckout(appointment.id, null);
              setConfirming(null);
              setViewStep('workspace');
            }}
            onKeep={() => setConfirming(null)}
          >
            <p>
              £{((appointment.amount_paid ?? 0) / 100).toFixed(2)} comes off your takings and the visit goes back to not
              finished. This doesn’t refund the client.
            </p>
          </ConfirmDialog>
        )}
        {confirming === 'complete' && (
          <ConfirmDialog
            title="Is this appointment finished?"
            confirmLabel="Yes, go to checkout"
            keepLabel="Not finished yet"
            onConfirm={handleComplete}
            onKeep={() => setConfirming(null)}
          >
            <p>Check that every treatment is listed for {fullClient?.name ?? 'this client'}:</p>
            <ul className="list-disc pl-5 font-bold">
              {appointment.treatments?.map((t) => <li key={t.id}>{t.name}</li>)}
            </ul>
            <p>Total £{(subtotal / 100).toFixed(2)}</p>
          </ConfirmDialog>
        )}
        {confirming !== null && typeof confirming === 'object' && (
          <ConfirmDialog
            title="Remove this treatment?"
            confirmLabel="Yes, remove it"
            keepLabel="Keep it"
            isDestructive
            onConfirm={async () => {
              await removeTreatmentFromAppointment(confirming.treatment.id, appointment.id);
              setConfirming(null);
            }}
            onKeep={() => setConfirming(null)}
          >
            <p>
              <strong>{confirming.treatment.name}</strong> will come off this booking. The booking itself stays.
            </p>
          </ConfirmDialog>
        )}
        {showClientProfile && fullClient ? (
          <div
            className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
            onClick={() => setShowClientProfile(false)}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sheet-wrap" onClick={(e) => e.stopPropagation()}>
              <ClientCard
                client={fullClient}
                onClose={() => setShowClientProfile(false)}
                onEdit={() => {}}
                onDelete={() => {}}
                initialTab="history"
                showActions={false}
              />
            </div>
          </div>
        ) : null}
      </div>
    </Portal>
  );
}
