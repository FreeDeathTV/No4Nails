'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/ui/button';
import type { Treatment } from '@/lib/types/treatment-types';

type DuplicateMode = 'exact' | 'similar';

interface TreatmentDuplicateModalProps {
  open: boolean;
  mode: DuplicateMode;
  existing: Treatment[];
  incoming: {
    name: string;
    shorthand: string;
    category?: string | null;
  };
  onKeepExisting: () => void;
  onUseNewInstead: () => void;
  onReplaceExisting: (targetId: string) => void;
  onClose: () => void;
}

export function TreatmentDuplicateModal(props: TreatmentDuplicateModalProps) {
  const {
    open,
    mode,
    existing,
    incoming,
    onKeepExisting,
    onUseNewInstead,
    onReplaceExisting,
    onClose,
  } = props;

  // ADR-020: Implement custom modal logic.
  // Handle Escape key to close modal
  React.useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!open || !mounted) {
    return null;
  }

  const title =
    mode === 'exact'
      ? 'Duplicate treatment detected'
      : 'Similar treatments found';

  const description =
    mode === 'exact'
      ? 'A treatment with this name or shorthand already exists. Choose how you want to proceed.'
      : 'We found treatments that look similar to the one you are creating. Choose which one you want to keep.';

  return createPortal(
    <div
      role="presentation"
      onClick={onClose}
      className="sheet-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby="modal-description"
        onClick={(e) => e.stopPropagation()}
        className="sheet bg-white rounded-lg shadow-xl w-full max-w-lg m-4 phone:m-0 p-6 space-y-4"
      >
        <div className="space-y-2 text-center sm:text-left">
          <h2 id="modal-title" className="text-lg font-semibold">
            {title}
          </h2>
          <p id="modal-description" className="text-sm text-neutral-500">
            {description}
          </p>
        </div>

        <div className="space-y-3 py-2">
          <div className="rounded-md border p-3">
            <div className="text-xs font-semibold uppercase text-neutral-500">
              New treatment
            </div>
            <div className="text-sm font-medium">{incoming.name}</div>
            <div className="text-xs text-neutral-500">
              {incoming.shorthand}
              {incoming.category ? ` • ${incoming.category}` : ''}
            </div>
          </div>

          {existing.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onReplaceExisting(t.id)}
              className="w-full rounded-md border p-3 text-left hover:bg-neutral-50"
            >
              <div className="text-xs font-semibold uppercase text-neutral-500">
                Existing treatment
              </div>
              <div className="text-sm font-medium">{t.name}</div>
              <div className="text-xs text-neutral-500">
                {t.shorthand}
                {t.category ? ` • ${t.category}` : ''}
              </div>
            </button>
          ))}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variant="outline" onClick={onKeepExisting}>
            Keep existing
          </Button>

          {mode !== 'exact' && (
            <Button onClick={onUseNewInstead}>
              Use new instead
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
