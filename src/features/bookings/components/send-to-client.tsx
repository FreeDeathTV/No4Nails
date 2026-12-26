'use client';

import { useEffect, useState } from 'react';
import { CalendarPlus, MessageCircle, MessageSquare, X } from 'lucide-react';
import { Portal } from '@/components/ui/portal';
import {
  calendarFile,
  clientMessage,
  internationalNumber,
  type BookingDetails,
} from '@/features/bookings/utils/client-message';

interface SendToClientProps {
  booking: BookingDetails;
  phone: string | null | undefined;
  onClose: () => void;
}

const buttonStyle =
  'flex min-h-[3rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 active:bg-neutral-100';

/** Opens the tech's own WhatsApp or Messages with the details written. Nothing is sent until she presses send there. */
export function SendToClient({ booking, phone, onClose }: SendToClientProps) {
  const [message, setMessage] = useState(() => clientMessage(booking));
  const [hasFailed, setHasFailed] = useState(false);
  const number = internationalNumber(phone);
  const text = encodeURIComponent(message);

  // Runs before the booking underneath hears the key, so Escape closes only this.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const handleCalendarFile = async () => {
    setHasFailed(false);
    const file = new File([calendarFile(booking)], 'nail-appointment.ics', { type: 'text/calendar' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== 'AbortError') setHasFailed(true);
    }
  };

  return (
    <Portal>
      <div
        className="sheet-backdrop fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send to client"
          className="sheet max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-2xl"
        >
          <div className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black tracking-tight text-neutral-900">Send to client</h2>
              <button type="button" aria-label="Close" onClick={onClose} className="p-3 text-neutral-500">
                <X size={20} />
              </button>
            </div>
            <textarea
              aria-label="Message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={9}
              className="w-full rounded-2xl border border-neutral-300 bg-neutral-50 p-4 text-base text-neutral-900"
            />
            {!number && (
              <p className="text-sm font-bold text-neutral-700">
                There’s no usable phone number for this client, so you’ll need to pick them yourself.
              </p>
            )}
            <a
              href={`https://wa.me/${number ?? ''}?text=${text}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyle}
            >
              <MessageCircle size={18} /> WhatsApp
            </a>
            <a href={`sms:${number ? `+${number}` : ''}?&body=${text}`} className={buttonStyle}>
              <MessageSquare size={18} /> Text message
            </a>
            <button type="button" onClick={handleCalendarFile} className={buttonStyle}>
              <CalendarPlus size={18} /> Calendar file
            </button>
            <p className="text-sm text-neutral-600">
              WhatsApp and text open with this message ready. You press send. The calendar file is shared separately.
            </p>
            {hasFailed && (
              <p role="alert" className="text-sm font-bold text-red-700">
                The calendar file couldn’t be shared. Please try again.
              </p>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
