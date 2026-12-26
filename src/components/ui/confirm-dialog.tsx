'use client';

import { useEffect, useId, useState } from 'react';
import { Portal } from '@/components/ui/portal';
import { cn } from '@/lib/utils/cn';

interface ConfirmDialogProps {
  title: string;
  children: React.ReactNode;
  /** Say what will happen, e.g. "Yes, cancel booking". Never just "OK" or "Cancel". */
  confirmLabel: string;
  /** Say what stays the same, e.g. "Keep booking". */
  keepLabel: string;
  isDestructive?: boolean;
  /** If this throws, the dialog stays open and shows `failureMessage`. */
  onConfirm: () => void | Promise<void>;
  onKeep: () => void;
  failureMessage?: string;
}

/** Asks before anything that is hard to undo. The safe choice is focused, and tapping outside picks it. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  keepLabel,
  isDestructive = false,
  onConfirm,
  onKeep,
  failureMessage = 'That didn’t work. Nothing has been changed. Please try again.',
}: ConfirmDialogProps) {
  const [isWorking, setIsWorking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const titleId = useId();
  const textId = useId();

  // Runs before the pop-up underneath hears the key, so Escape closes only this dialog.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onKeep();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onKeep]);

  const handleConfirm = async () => {
    setIsWorking(true);
    setHasFailed(false);
    try {
      await onConfirm();
    } catch {
      setHasFailed(true);
      setIsWorking(false);
    }
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-6"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget && !isWorking) onKeep();
        }}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={textId}
          className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
        >
          <h2 id={titleId} className="text-xl font-black tracking-tight text-neutral-900">
            {title}
          </h2>
          <div id={textId} className="mt-3 space-y-2 text-base text-neutral-700">
            {children}
          </div>
          {hasFailed && (
            <p role="alert" className="mt-3 text-sm font-bold text-red-700">
              {failureMessage}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              autoFocus
              disabled={isWorking}
              onClick={onKeep}
              className="min-h-[3rem] rounded-2xl border-2 border-neutral-300 px-4 text-base font-bold text-neutral-900 active:bg-neutral-100"
            >
              {keepLabel}
            </button>
            <button
              type="button"
              disabled={isWorking}
              onClick={handleConfirm}
              className={cn(
                'min-h-[3rem] rounded-2xl px-4 text-base font-bold text-white disabled:opacity-60',
                isDestructive ? 'bg-red-700 active:bg-red-800' : 'bg-neutral-900 active:bg-black'
              )}
            >
              {isWorking ? 'Please wait…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
