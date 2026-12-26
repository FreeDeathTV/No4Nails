'use client';

import React, { useState } from 'react';
import { Sparkles, Clock, Edit2, Trash2, Search } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { Treatment } from '@/lib/types/treatment-types';

interface TreatmentListProps {
  treatments: Treatment[];
  onEdit: (treatment: Treatment) => void;
  onDelete: (id: string) => void;
}

export function TreatmentList({ treatments, onEdit, onDelete }: TreatmentListProps) {
  const [search, setSearch] = useState('');

  const filtered = treatments.filter(t => 
    t.name.toLowerCase().includes(search.toLowerCase()) || 
    t.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="relative phone:hidden">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-300" size={18} />
        <input 
          type="text" 
          placeholder="Filter treatments..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-12 pr-6 py-4 bg-white border border-neutral-100 rounded-2xl font-bold outline-none focus:ring-2 focus:ring-rose-400/20"
        />
      </div>

      <div className="space-y-3">
        {filtered.map((item) => (
          <div 
            key={item.id} 
            className={cn(
              "group bg-white border border-neutral-200 p-5 phone:p-4 rounded-[2rem] phone:rounded-3xl flex items-center justify-between transition-all hover:border-rose-300",
              !item.is_active && "opacity-60 grayscale"
            )}
          >
            <div className="flex items-center gap-5">
              <div className="phone:hidden w-14 h-14 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-400">
                <Sparkles size={24} />
              </div>
              <div>
                <h3 className="text-lg phone:text-base phone:leading-tight font-black text-neutral-900 italic uppercase tracking-tighter">
                  {item.name} <span className="ml-2 text-[9px] not-italic bg-neutral-100 px-2 py-0.5 rounded-full text-neutral-500">{item.shorthand}</span>
                </h3>
                <p className="text-[10px] font-black text-neutral-300 uppercase tracking-widest">{item.category}</p>
                <p className="mt-1 text-sm font-bold text-neutral-700 sm:hidden">
                  {item.service_duration_minutes} mins · £{(Number(item.price_default) / 100).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6">
              <div className="text-right hidden sm:block border-r border-neutral-100 pr-6">
                <div className="flex items-center justify-end gap-1.5 text-neutral-400 font-bold text-[10px] uppercase">
                  <Clock size={12} className="text-rose-300" />
                  <span>{item.service_duration_minutes} Mins</span>
                </div>
                <div className="text-neutral-900 font-black text-xl tracking-tighter">
                  <span className="text-xs text-rose-400 mr-0.5">£</span>
                  {(Number(item.price_default) / 100).toFixed(2)}
                </div>
              </div>

              <div className="flex gap-1">
                <button aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)} className="p-3 text-neutral-500 hover:text-rose-500 hover:bg-rose-50 rounded-2xl transition-all"><Edit2 size={18} /></button>
                <button aria-label={`Delete ${item.name}`} onClick={() => onDelete(item.id)} className="p-3 text-neutral-500 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"><Trash2 size={18} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}