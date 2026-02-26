'use client';

import { useEffect } from 'react';
import { useTreatmentStore } from '@/stores/treatment-store';
import { cn } from '@/lib/utils/cn';
import { Check } from 'lucide-react';

interface ColourPickerProps {
  selectedColourId?: string | null;
  onSelect: (colourId: string) => void;
  className?: string;
}

export function ColourPicker({ selectedColourId, onSelect, className }: ColourPickerProps) {
  const { colours, fetchColours } = useTreatmentStore();

  useEffect(() => {
    fetchColours();
  }, []);

  const builderColours = colours.filter(c => c.type === 'builder');
  const gelColours = colours.filter(c => c.type === 'gel');

  const renderGroup = (title: string, items: typeof colours) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">{title}</h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {items.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(c.id)}
              className={cn(
                "flex items-center gap-2 p-2 rounded-xl border transition-all text-left group",
                selectedColourId === c.id 
                  ? "bg-rose-50 border-rose-500 ring-1 ring-rose-500" 
                  : "bg-white border-neutral-200 hover:border-rose-200"
              )}
            >
              <div 
                className="w-6 h-6 rounded-full border border-neutral-200 shadow-sm shrink-0" 
                style={{ backgroundColor: c.hex_value || '#ffffff' }}
              />
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase text-neutral-900 truncate">
                  {c.brand} {c.code}
                </p>
                <p className="text-[10px] font-medium text-neutral-400 truncate">
                  {c.name}
                </p>
              </div>
              {selectedColourId === c.id && (
                <Check className="ml-auto text-rose-500 w-4 h-4" />
              )}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className={cn("space-y-4 max-h-60 overflow-y-auto p-1", className)}>
      {renderGroup('Builder Gels', builderColours)}
      {renderGroup('Gel Polishes', gelColours)}
    </div>
  );
}
