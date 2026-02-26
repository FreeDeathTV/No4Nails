'use client';

import React from 'react';
import { Calendar, Clock, CheckCircle2, Timer, Plus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import Link from 'next/link';

/**
 * PORTAL APPOINTMENTS - The Nail Room at No4
 * Aesthetic: TNR Luxury Registry (Rose #F1D3D6 + Black)
 * Logic: Dashboard for upcoming treatment sessions.
 */
export default function PortalAppointmentsPage() {
  const appointments = [
    {
      id: '1',
      service: 'Full Set + Gel Polish',
      date: '20th Oct 2025',
      time: '11:00',
      status: 'confirmed',
    },
    {
      id: '2',
      service: 'Infills',
      date: '12th Nov 2025',
      time: '14:30',
      status: 'pending',
    }
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F1D3D6]">
      {/* BRANDED HEADER */}
      <header className="px-8 py-10 text-center space-y-2">
        <div className="flex justify-center items-center gap-4 mb-2">
           <div className="h-[1px] w-8 bg-black/20" />
           <span className="text-black font-black text-2xl tracking-tighter italic uppercase">TNR</span>
           <div className="h-[1px] w-8 bg-black/20" />
        </div>
        <h1 className="text-[10px] font-black uppercase tracking-[0.4em] text-black/60">
          Your Sessions
        </h1>
      </header>

      <main className="flex-1 px-6 space-y-4 max-w-lg mx-auto w-full">
        <h3 className="text-[10px] font-black uppercase text-black/40 tracking-[0.25em] px-4">Treatment History</h3>
        
        {appointments.map((apt) => (
          <div 
            key={apt.id} 
            className="rounded-[2.5rem] bg-white/40 backdrop-blur-xl p-8 border border-white/20 shadow-2xl shadow-black/5 flex items-center justify-between group transition-all active:scale-[0.98]"
          >
            <div className="space-y-3">
              <h3 className="text-xl font-black italic uppercase tracking-tighter text-black leading-none">
                {apt.service}
              </h3>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-black/40">
                  <Calendar size={12} className="text-black" />
                  <span>{apt.date}</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-black/40">
                  <Clock size={12} className="text-black" />
                  <span>{apt.time}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end">
              <div className={cn(
                "flex items-center gap-1.5 px-4 py-2 rounded-full text-[9px] font-black uppercase tracking-widest shadow-sm",
                apt.status === 'confirmed' 
                  ? "bg-black text-white shadow-black/20" 
                  : "bg-white text-black/40"
              )}>
                {apt.status === 'confirmed' ? (
                  <>
                    <CheckCircle2 size={12} strokeWidth={3} />
                    <span>Confirmed</span>
                  </>
                ) : (
                  <>
                    <Timer size={12} strokeWidth={3} />
                    <span>In Review</span>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}

        {appointments.length === 0 && (
          <div className="py-20 text-center bg-white/20 rounded-[3rem] border border-dashed border-black/10">
            <p className="text-black/40 font-black uppercase text-[10px] tracking-[0.3em] italic">No treatments on file.</p>
          </div>
        )}
      </main>

      {/* STICKY CTA FOOTER */}
      <footer className="p-8 max-w-lg mx-auto w-full">
        <Link href="/portal/book" className="w-full">
          <button className="w-full flex items-center justify-center gap-3 bg-black text-white py-6 rounded-full font-black uppercase italic tracking-[0.15em] text-xs shadow-2xl hover:bg-neutral-800 transition-all active:scale-95">
            <Plus size={16} />
            Schedule New Session
          </button>
        </Link>
        <div className="flex justify-center mt-6">
          <span className="text-black text-xs">♥</span>
        </div>
      </footer>
    </div>
  );
}