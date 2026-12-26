'use client';

import { useState } from 'react';
import { useTreatments } from '@/features/treatments/hooks/use-treatments';
import { TreatmentList } from '@/features/treatments/components/treatment-list';
import { TreatmentForm } from '@/features/treatments/components/treatment-form';
import { ColourManagement } from '@/features/colours/components/colour-management';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useTreatmentStore } from '@/stores/treatment-store';
import { Search, Plus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { Treatment } from '@/lib/types/treatment-types';

export default function TreatmentsPage() {
  const { 
    treatments, 
    searchQuery, 
    setSearchQuery, 
    selectedCategory, 
    setSelectedCategory 
  } = useTreatments();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTreatment, setEditingTreatment] = useState<Treatment | undefined>(undefined);

  const [deleting, setDeleting] = useState<Treatment | null>(null);
  const deleteTreatment = useTreatmentStore((state) => state.deleteTreatment);

  const categories = [
    'All', 
    'BIAB', 
    'Hard Gel', 
    'Gel Polish', 
    'Pedicure', 
    'Maintenance', 
    'Packages', 
    'Add-ons'
  ];

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6">
      <div className="max-w-7xl mx-auto w-full space-y-10 phone:space-y-6">

        {/* HEADER */}
        <header className="flex flex-col items-center text-center gap-3 py-4 phone:gap-1 phone:py-0">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none">
            Treatments <span className="text-rose-400">.</span>
          </h1>

          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            The Nail Room at No4 Registry
          </p>

          <button 
            onClick={() => setIsFormOpen(true)}
            className="mt-4 flex items-center gap-2 bg-neutral-900 text-white px-8 py-4 rounded-2xl font-black uppercase italic tracking-tighter hover:bg-rose-500 transition-all shadow-xl shadow-neutral-200 active:scale-95"
          >
            <Plus size={20} />
            Add New Service
          </button>
        </header>

        {/* SEARCH + CATEGORY FILTERS */}
        <div className="flex flex-col md:flex-row gap-4 bg-white p-4 rounded-[2rem] border border-neutral-200 shadow-sm">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-300" size={20} />
            <input 
              type="text"
              placeholder="Search by name or shorthand..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-rose-400/20 font-medium transition-all outline-none"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide px-2 items-center">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat as any)}
                className={cn(
                  "px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border",
                  selectedCategory === cat 
                    ? "bg-rose-400 border-rose-400 text-white shadow-lg shadow-rose-100" 
                    : "bg-white border-neutral-200 text-neutral-400 hover:border-rose-200"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* TREATMENT LIST */}
        <section className="mt-4">
          <TreatmentList
            treatments={treatments}
            onEdit={(treatment) => {
              setEditingTreatment(treatment);
              setIsFormOpen(true);
            }}
            onDelete={(id) => setDeleting(treatments.find((t) => t.id === id) ?? null)}
          />
        </section>

        {/* COLOUR MANAGEMENT */}
        <section className="pt-10 border-t border-neutral-100">
          <ColourManagement />
        </section>

      </div>

      {deleting && (
        <ConfirmDialog
          title="Delete this treatment?"
          confirmLabel="Yes, delete treatment"
          keepLabel="Keep treatment"
          isDestructive
          onConfirm={async () => {
            await deleteTreatment(deleting.id);
            setDeleting(null);
          }}
          onKeep={() => setDeleting(null)}
        >
          <p>
            <strong>{deleting.name}</strong> comes off your price list. Bookings that already include it don’t change.
          </p>
        </ConfirmDialog>
      )}

      {/* FORM SLIDEOVER */}
      {isFormOpen && (
        <TreatmentForm
          treatment={editingTreatment}
          onClose={() => {
            setIsFormOpen(false);
            setEditingTreatment(undefined);
          }}
        />
      )}
    </div>
  );
}
