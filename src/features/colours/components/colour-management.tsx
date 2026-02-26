'use client';

import { useState, useEffect } from 'react';
import { useTreatmentStore } from '@/stores/treatment-store';
import { Plus, Trash2, Edit2, Palette } from 'lucide-react';
import type { Colour, NewColour } from '@/lib/types/colour-types';
import { cn } from '@/lib/utils/cn';

export function ColourManagement() {
  const { colours, fetchColours, addColour, deleteColour } = useTreatmentStore();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState<Partial<NewColour>>({
    brand: '',
    code: '',
    name: '',
    type: 'gel',
    hex_value: '#000000'
  });

  useEffect(() => {
    fetchColours();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.brand || !formData.code) return;

    try {
       if (editingId) {
         await addColour({
           ...(formData as NewColour),
           id: editingId,
         });
       } else {
         const { id, ...rest } = formData;
         await addColour(rest as NewColour);
       }
       
       setIsAdding(false);
       setEditingId(null);
       setFormData({ brand: '', code: '', name: '', type: 'gel', hex_value: '#000000' });
    } catch (error) {
       console.error(error);
    }
  };

  const startEdit = (c: Colour) => {
     setFormData({
       id: c.id,
       brand: c.brand,
       code: c.code,
       name: c.name || '',
       type: c.type,
       hex_value: c.hex_value || '#000000'
     });
     setEditingId(c.id);
     setIsAdding(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this colour?')) {
      await deleteColour(id);
    }
  };

  const renderColourList = (title: string, items: Colour[]) => (
    <div className="space-y-4">
      <h3 className="text-sm font-black uppercase tracking-widest text-neutral-400 border-b border-neutral-100 pb-2">
        {title}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((c) => (
          <div key={c.id} className="flex items-center justify-between p-4 bg-white rounded-2xl border border-neutral-100 hover:border-rose-200 transition-colors group">
            <div className="flex items-center gap-3">
              <div 
                className="w-8 h-8 rounded-full border border-neutral-200 shadow-sm" 
                style={{ backgroundColor: c.hex_value || '#ffffff' }}
              />
              <div>
                <p className="text-xs font-black uppercase text-neutral-900">{c.brand} {c.code}</p>
                <p className="text-[10px] font-bold text-neutral-400">{c.name}</p>
              </div>
            </div>
            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={() => startEdit(c)} className="p-2 text-neutral-400 hover:text-rose-500">
                <Edit2 size={14} />
              </button>
              <button onClick={() => handleDelete(c.id)} className="p-2 text-neutral-400 hover:text-red-500">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black italic uppercase tracking-tighter text-neutral-900">
          Colour Palette
        </h2>
        <button 
          onClick={() => {
            setFormData({ brand: '', code: '', name: '', type: 'gel', hex_value: '#000000' });
            setEditingId(null);
            setIsAdding(!isAdding);
          }}
          className="flex items-center gap-2 px-6 py-3 bg-neutral-900 text-white rounded-xl font-black uppercase tracking-widest text-xs hover:bg-rose-500 transition-colors"
        >
          <Plus size={16} />
          {isAdding ? 'Cancel' : 'Add Colour'}
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleSubmit} className="p-6 bg-neutral-50 rounded-[2rem] border border-neutral-200 space-y-4 animate-in fade-in slide-in-from-top-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">Type</label>
              <select 
                value={formData.type}
                onChange={e => setFormData({...formData, type: e.target.value as any})}
                className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:border-rose-400"
              >
                <option value="gel">Gel Polish</option>
                <option value="builder">Builder Gel</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">Brand</label>
              <input 
                value={formData.brand}
                onChange={e => setFormData({...formData, brand: e.target.value})}
                placeholder="e.g. TGB"
                className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:border-rose-400"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">Code</label>
              <input 
                value={formData.code}
                onChange={e => setFormData({...formData, code: e.target.value})}
                placeholder="e.g. 019"
                className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:border-rose-400"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">Name</label>
              <input 
                value={formData.name || ''}
                onChange={e => setFormData({...formData, name: e.target.value})}
                placeholder="e.g. Nude"
                className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-bold outline-none focus:border-rose-400"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-4">
             <div className="flex-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 px-1">Hex Colour</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="color" 
                    value={formData.hex_value || '#000000'}
                    onChange={e => setFormData({...formData, hex_value: e.target.value})}
                    className="w-10 h-10 rounded-xl border border-neutral-200 cursor-pointer p-1 bg-white"
                  />
                  <input 
                     value={formData.hex_value || ''}
                     onChange={e => setFormData({...formData, hex_value: e.target.value})}
                     className="flex-1 p-3 bg-white border border-neutral-200 rounded-xl text-sm font-mono font-medium outline-none focus:border-rose-400"
                  />
                </div>
             </div>
             <button 
               type="submit"
               className="mt-6 px-8 py-3 bg-rose-500 text-white rounded-xl font-black uppercase tracking-widest text-xs hover:bg-rose-600 transition-colors shadow-lg shadow-rose-200"
             >
               {editingId ? 'Update Colour' : 'Save Colour'}
             </button>
          </div>
        </form>
      )}

      {renderColourList('Builder Gels', colours.filter(c => c.type === 'builder'))}
      {renderColourList('Gel Polishes', colours.filter(c => c.type === 'gel'))}
    </div>
  );
}
