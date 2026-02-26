'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * PORTAL AVAILABILITY - The Nail Room at No4
 * Aesthetic: TNR "People's Logo" (Rose #F1D3D6 + Deep Black)
 * Role: Premium booking interface for the Private Registry.
 */
export default function PortalAvailabilityPage() {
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
          Check Availability
        </h1>
      </header>

      <main className="flex-1 px-6 pb-24 space-y-8 max-w-lg mx-auto w-full">
        {/* CALENDAR SECTION */}
        <section className="rounded-[3rem] bg-white/40 backdrop-blur-xl p-8 border border-white/20 shadow-2xl shadow-black/5">
          <div className="flex items-center justify-between mb-8">
            <button className="w-10 h-10 flex items-center justify-center rounded-full bg-black/5 hover:bg-black hover:text-white transition-all">
              <ChevronLeft size={18} />
            </button>
            <span className="font-black italic uppercase tracking-tighter text-lg text-black">
              October 2025
            </span>
            <button className="w-10 h-10 flex items-center justify-center rounded-full bg-black/5 hover:bg-black hover:text-white transition-all">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black uppercase tracking-[0.2em] text-black/30 mb-4">
            <div>M</div><div>T</div><div>W</div><div>T</div><div>F</div><div>S</div><div>S</div>
          </div>
          
          <div className="grid grid-cols-7 gap-1">
             {Array.from({ length: 31 }).map((_, i) => (
               <button 
                 key={i}
                 className={cn(
                   "aspect-square flex items-center justify-center rounded-2xl text-xs font-black transition-all",
                   i === 19 // Simulating selected date
                    ? "bg-black text-white shadow-xl rotate-3" 
                    : "text-black hover:bg-white/60 hover:scale-105"
                 )}
               >
                 {i + 1}
               </button>
             ))}
          </div>
        </section>

        {/* SLOTS SECTION */}
        <section className="space-y-4">
          <h2 className="text-[10px] font-black uppercase text-black/40 tracking-[0.25em] px-4">Available Gaps</h2>
          <div className="grid grid-cols-2 gap-4">
            <button className="rounded-3xl bg-black text-white p-6 text-center shadow-xl shadow-black/20 group transition-all active:scale-95">
              <span className="block text-xl font-black italic tracking-tighter uppercase">11:00</span>
              <span className="text-[9px] font-black uppercase tracking-widest text-rose-300">Morning Slot</span>
            </button>
            <button className="rounded-3xl bg-white/40 backdrop-blur-md border border-white/20 p-6 text-center hover:bg-white transition-all active:scale-95">
              <span className="block text-xl font-black italic tracking-tighter uppercase text-black">14:30</span>
              <span className="text-[9px] font-black uppercase tracking-widest text-black/30">Afternoon Slot</span>
            </button>
          </div>
        </section>
      </main>

      {/* STICKY FOOTER CTA */}
      <footer className="fixed bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-[#F1D3D6] to-[#F1D3D6]/0 flex flex-col items-center gap-4">
        <button className="w-full max-w-sm bg-black text-white py-6 rounded-full font-black uppercase italic tracking-[0.2em] text-xs shadow-2xl hover:bg-neutral-800 transition-all active:scale-95">
          Proceed to Booking
        </button>
        <div className="text-black text-xs opacity-20">♥</div>
      </footer>
    </div>
  )
}