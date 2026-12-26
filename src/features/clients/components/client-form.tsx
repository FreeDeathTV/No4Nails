'use client';

import { useState, useEffect } from 'react';
import { useClientStore } from '@/stores/client-store';
import { cn } from '@/lib/utils/cn';
import { clientSchema } from '@/lib/validators/client-schema';
import type { NewClient, Client } from '@/lib/types/client-types';
import { X } from 'lucide-react';

interface ClientFormProps {
  onClose: () => void;
  client?: Client; // FIX: Added to support editing (Error 2322)
}

/**
 * Authority: AI-TRUTH-TABLE.md
 * Role: Single point of entry for Client Create/Update.
 * Logic: Maps camelCase form state to snake_case DB schema.
 */
export function ClientForm({ onClose, client }: ClientFormProps) {
  const isEditing = !!client;
  
  const [formData, setFormData] = useState({
    name: '',
    initials: '',
    phone: '',
    notes: '',
    preferred_rebooking_interval_weeks: '4', // FIX: Aligned with schema
  });
  
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const addClient = useClientStore((state) => state.addClient);
  const updateClient = useClientStore((state) => state.updateClient);

  // Seed form if editing
  useEffect(() => {
    if (client) {
      setFormData({
        name: client.name,
        initials: client.initials,
        phone: client.phone || '',
        notes: client.notes || '',
        preferred_rebooking_interval_weeks: String(client.preferred_rebooking_interval_weeks || 4),
      });
    }
  }, [client]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    
    const submissionData = {
      name: formData.name.trim(),
      initials: formData.initials.trim(),
      phone: formData.phone ? formData.phone.trim() : null,
      notes: formData.notes ? formData.notes.trim() : null,
      preferred_rebooking_interval_weeks: parseInt(formData.preferred_rebooking_interval_weeks, 10),
    };

    const result = clientSchema.safeParse(submissionData);

    if (!result.success) {
      const formattedErrors: { [key: string]: string } = {};
      result.error.issues.forEach((issue) => {
        formattedErrors[issue.path[0] as string] = issue.message;
      });
      setErrors(formattedErrors);
      return;
    }

    try {
      if (isEditing && client?.id) {
        await updateClient(client.id, result.data as Partial<Client>);
      } else {
        await addClient(result.data as NewClient);
      }
      onClose();
    } catch (error) {
      console.error('Client Profile Save Failed:', error);
    }
  };

  return (
    <div className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <form 
        onSubmit={handleSubmit} 
        className="sheet space-y-6 bg-white p-10 phone:p-6 phone:pb-8 rounded-[3rem] border border-neutral-200 shadow-2xl max-w-lg w-full relative overflow-hidden"
      >
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-3xl font-black italic uppercase tracking-tighter">
            {isEditing ? 'Edit' : 'New'} Profile<span className="text-rose-500">.</span>
          </h2>
          <button 
            type="button" 
            onClick={onClose} 
            className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* NAME & INITIALS */}
        <div className="grid grid-cols-4 gap-4">
          <div className="col-span-3 space-y-1">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">Full Name</label>
            <input 
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
              className={cn(
                "w-full p-4 bg-neutral-50 border rounded-2xl outline-none transition-all font-bold text-sm",
                errors.name ? "border-red-400" : "border-neutral-100 focus:border-rose-400 focus:bg-white"
              )}
              placeholder="Jane Smith"
            />
            {errors.name && <p className="text-[10px] text-red-500 font-bold px-1 uppercase">{errors.name}</p>}
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">Initials</label>
            <input 
              type="text"
              value={formData.initials}
              onChange={(e) => setFormData({...formData, initials: e.target.value.toUpperCase()})}
              maxLength={3}
              className="w-full p-4 bg-neutral-50 border border-neutral-100 rounded-2xl outline-none font-black text-center text-sm focus:border-rose-400"
              placeholder="JS"
            />
          </div>
        </div>

        {/* PHONE & INTERVAL */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">Phone</label>
            <input 
              type="tel"
              value={formData.phone}
              onChange={(e) => setFormData({...formData, phone: e.target.value})}
              className="w-full p-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:border-rose-400 focus:bg-white outline-none font-bold text-sm"
              placeholder="07..."
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">Cycle (Weeks)</label>
            <select 
              value={formData.preferred_rebooking_interval_weeks}
              onChange={(e) => setFormData({...formData, preferred_rebooking_interval_weeks: e.target.value})}
              className="w-full p-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:border-rose-400 focus:bg-white outline-none font-bold text-sm appearance-none cursor-pointer"
            >
              {[2, 3, 4, 5, 6].map(w => <option key={w} value={w}>{w} Weeks</option>)}
            </select>
          </div>
        </div>

        {/* NOTES */}
        <div className="space-y-1">
          <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest px-1">Registry Notes</label>
          <textarea 
            value={formData.notes}
            onChange={(e) => setFormData({...formData, notes: e.target.value})}
            className="w-full p-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:border-rose-400 focus:bg-white outline-none min-h-[120px] font-medium text-sm"
            placeholder="Include medical alerts, allergies, and style preferences..."
          />
        </div>

        <button 
          type="submit" 
          className="w-full py-5 bg-neutral-900 text-white rounded-[2rem] font-black uppercase italic tracking-widest text-xs shadow-xl shadow-neutral-200 hover:bg-rose-500 active:scale-95 transition-all"
        >
          {isEditing ? 'Update Profile' : 'Register Client'}
        </button>
      </form>
    </div>
  );
}
