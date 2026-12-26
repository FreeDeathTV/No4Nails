'use client';

import React, { useState } from 'react';
import { X, Save, Clock, PoundSterling, Hash, Info } from 'lucide-react';
import { useTreatmentStore } from '@/stores/treatment-store';
import { TreatmentDuplicateModal } from './treatment-duplicate-modal';
import type { Treatment, NewTreatment } from '@/lib/types/treatment-types';

interface TreatmentFormProps {
  treatment?: Treatment;
  onClose: () => void;
}

export function TreatmentForm({ treatment, onClose }: TreatmentFormProps) {
  const { addTreatment, checkForSimilarTreatments } = useTreatmentStore();
  const [isLoading, setIsLoading] = useState(false);
  
  const [duplicateState, setDuplicateState] = useState<{
    open: boolean;
    mode: 'exact' | 'similar';
    existing: Treatment[];
    incoming: { name: string; shorthand: string; category?: string | null };
  }>({
    open: false,
    mode: 'exact',
    existing: [],
    incoming: { name: '', shorthand: '', category: '' },
  });
  const [pendingData, setPendingData] = useState<NewTreatment | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const shorthand = (formData.get('shorthand') as string).toUpperCase();

    const data: NewTreatment = {
      name: formData.get('name') as string,
      shorthand,
      category: formData.get('category') as string,
      service_duration_minutes: Number(formData.get('duration')),
      price_default: String(Math.round(Number(formData.get('price')) * 100)),
      is_active: true,
      ...(treatment?.id && { id: treatment.id }),
      code: treatment?.code ?? shorthand
    };

    // ADR-019: Duplicate Guard
    // Only run guard if we are creating a new treatment or if name/shorthand changed significantly
    const conflict = checkForSimilarTreatments(
      data.name,
      data.shorthand,
      data.category,
      data.service_duration_minutes,
      Number(data.price_default)
    );
    
    // If conflict found AND it's not the item we are currently editing (if editing)
    if (conflict && (!treatment || (conflict.type === 'exact' && conflict.existing.id !== treatment.id) || conflict.type === 'similar')) {
      setPendingData(data);
      setDuplicateState({
        open: true,
        mode: conflict.type,
        existing: conflict.type === 'exact' ? [conflict.existing] : conflict.existing,
        incoming: { name: data.name, shorthand: data.shorthand, category: data.category },
      });
      setIsLoading(false);
      return;
    }

    try {
      if (treatment?.id) {
        await addTreatment(data);
      } else {
        await addTreatment(data);
      }
      onClose();
    } catch (error) {
      console.error('Operation failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeepExisting = () => {
    setDuplicateState((prev) => ({ ...prev, open: false }));
    setPendingData(null);
    onClose(); // Abort insert -> close form
  };

  const handleUseNewInstead = async () => {
    if (!pendingData) return;
    setIsLoading(true);
    try {
      await addTreatment(pendingData);
      onClose();
    } catch (error) {
      console.error('Operation failed:', error);
    } finally {
      setIsLoading(false);
      setDuplicateState((prev) => ({ ...prev, open: false }));
    }
  };

  const handleReplaceExisting = async (targetId: string) => {
    if (!pendingData) return;
    setIsLoading(true);
    try {
      // Update the existing record with new values
      await addTreatment({ ...pendingData, id: targetId });
      onClose();
    } catch (error) {
      console.error('Operation failed:', error);
    } finally {
      setIsLoading(false);
      setDuplicateState((prev) => ({ ...prev, open: false }));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-neutral-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right">
        <header className="p-8 phone:p-5 phone:pt-[calc(1.25rem+env(safe-area-inset-top))] border-b border-neutral-100 flex items-center justify-between">
          <h2 className="text-2xl font-black uppercase italic tracking-tighter">
            {treatment ? 'Edit' : 'New'} Service <span className="text-rose-400">.</span>
          </h2>
          <button onClick={onClose} className="p-3 hover:bg-neutral-50 rounded-2xl"><X size={24} /></button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-8 space-y-6">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Treatment Name</label>
            <input name="name" required defaultValue={treatment?.name} className="w-full px-6 py-4 bg-neutral-50 rounded-2xl font-bold outline-none focus:ring-2 focus:ring-rose-400/20" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Shorthand</label>
              <input name="shorthand" required maxLength={4} defaultValue={treatment?.shorthand} className="w-full px-6 py-4 bg-neutral-50 rounded-2xl font-bold uppercase" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Category</label>
              <select name="category" defaultValue={treatment?.category} className="w-full px-6 py-4 bg-neutral-50 rounded-2xl font-bold appearance-none">
                <option>BIAB</option>
                <option>Gel Polish</option>
                <option>Hard Gel</option>
                <option>Pedicure</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Duration (Mins)</label>
              <input name="duration" type="number" required defaultValue={treatment?.service_duration_minutes || 60} className="w-full px-6 py-4 bg-neutral-50 rounded-2xl font-bold" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Price (£)</label>
              <input name="price" type="number" step="0.01" required defaultValue={treatment ? (Number(treatment.price_default) / 100).toFixed(2) : ''} className="w-full px-6 py-4 bg-neutral-50 rounded-2xl font-bold" />
            </div>
          </div>

          <button type="submit" disabled={isLoading} className="w-full mt-4 flex items-center justify-center gap-3 bg-neutral-900 text-white py-5 rounded-2xl font-black uppercase italic tracking-tighter hover:bg-rose-500 transition-all">
            {isLoading ? "Saving..." : <><Save size={20} /> {treatment ? 'Update' : 'Create'} Service</>}
          </button>
        </form>

        <TreatmentDuplicateModal
          open={duplicateState.open}
          mode={duplicateState.mode}
          existing={duplicateState.existing}
          incoming={duplicateState.incoming}
          onKeepExisting={handleKeepExisting}
          onUseNewInstead={handleUseNewInstead}
          onReplaceExisting={handleReplaceExisting}
          onClose={() => setDuplicateState((s) => ({ ...s, open: false }))}
        />
      </div>
    </div>
  );
}
