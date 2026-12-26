'use client';

import React, { useState, useMemo } from 'react';
import { Search, UserPlus, AlertCircle } from 'lucide-react';
import type { Client } from '@/lib/types/client-types';
import { cn } from '@/lib/utils/cn';

interface ClientListProps {
  clients: Client[];
  onSelect: (client: Client) => void;
  onCreateNew: () => void;
}

/**
 * Authority: AI-TRUTH-TABLE.md (Registry View)
 * Logic: Searchable grid layout with snake_case data alignment.
 * Fix: Implemented onCreateNew and mapped visit_count for schema sync.
 */
export function ClientList({ clients, onSelect, onCreateNew }: ClientListProps) {
  const [search, setSearch] = useState('');

  const filteredClients = useMemo(() => {
    const s = search.toLowerCase();
    return clients.filter(c => 
      c.name.toLowerCase().includes(s) || 
      (c.phone ?? '').toLowerCase().includes(s)
    );
  }, [clients, search]);

  return (
    <div className="space-y-6">
      {/* ACTION BAR */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white p-4 rounded-[2.5rem] border border-neutral-200 shadow-sm">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
          <input 
            type="text"
            placeholder="Search the registry..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-12 pr-6 py-4 bg-neutral-50 border border-neutral-100 rounded-[2rem] outline-none focus:ring-2 focus:ring-rose-100 focus:bg-white transition-all font-bold text-sm text-neutral-900"
          />
        </div>
        
        <button 
          onClick={onCreateNew}
          className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 bg-neutral-900 text-white rounded-[2rem] font-black uppercase tracking-tighter italic text-xs hover:bg-rose-500 transition-all active:scale-95 shadow-xl shadow-neutral-200"
        >
          <UserPlus size={16} />
          New Client
        </button>
      </div>

      {/* CLIENT GRID */}
      {filteredClients.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 phone:gap-3">
          {filteredClients.map((client) => {
            // Logic: Scan notes for health flags to show an alert badge
            const hasMedicalAlert = client.notes?.toLowerCase().match(/allerg|med|health|doctor/);

            return (
              <button 
                key={client.id}
                onClick={() => onSelect(client)}
                className="bg-white border border-neutral-200 p-8 rounded-[3rem] phone:p-5 phone:rounded-3xl text-left hover:border-rose-300 hover:shadow-xl hover:shadow-rose-500/5 transition-all active:scale-[0.97] group relative overflow-hidden"
              >
                <div className="flex justify-between items-start mb-6 phone:mb-3">
                  <div className="w-14 h-14 bg-neutral-900 rounded-[1.5rem] flex items-center justify-center text-white font-black text-lg italic tracking-tighter group-hover:bg-rose-500 transition-colors shadow-lg shadow-neutral-100">
                    {client.initials}
                  </div>
                  
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] bg-neutral-50 px-4 py-1.5 rounded-full border border-neutral-100">
                      {client.visit_count || 0} Visits
                    </span>
                    {hasMedicalAlert && (
                      <div className="flex items-center gap-1 text-rose-500">
                        <AlertCircle size={12} fill="currentColor" className="text-white" />
                        <span className="text-[9px] font-black uppercase tracking-tighter">Alert</span>
                      </div>
                    )}
                  </div>
                </div>
                
                <h3 className="font-black text-neutral-900 text-2xl leading-none italic uppercase tracking-tighter group-hover:text-rose-500 transition-colors">
                  {client.name}
                </h3>
                
                <div className="flex items-center justify-between mt-4">
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
                    {client.phone || 'No Phone Registered'}
                  </p>
                  
                  {client.portal_enabled && (
                    <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]" title="Portal Active" />
                  )}
                </div>

                {/* Aesthetic Detail: Bottom Bar */}
                <div className="absolute bottom-0 left-0 w-full h-1 bg-neutral-50 group-hover:bg-rose-100 transition-colors" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="py-32 text-center bg-white rounded-[4rem] border border-dashed border-neutral-200">
          <div className="inline-flex p-6 bg-neutral-50 rounded-full mb-4">
             <Search className="text-neutral-300" size={32} />
          </div>
          <p className="text-neutral-400 font-black uppercase text-xs tracking-[0.3em]">No Registry Match</p>
        </div>
      )}
    </div>
  );
}