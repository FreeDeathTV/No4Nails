'use client'

import React from 'react'
import { Sparkles, CreditCard, Clock, MapPin, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

/**
 * PORTAL BOOK (Step 2) - The Nail Room at No4
 * Aesthetic: TNR Luxury Registry (Rose #F1D3D6 + Black)
 * Role: Summary and Deposit initiation for client bookings.
 */
export default function PortalBookPage() {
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
          Confirm Session
        </h1>
      </header>

      <main className="flex-1 px-6 pb-24 space-y-6 max-w-lg mx-auto w-full">
        {/* SUMMARY CARD */}
        <div className="rounded-[3rem] bg-white/40 backdrop-blur-xl p-8 border border-white/20 shadow-2xl shadow-black/5 space-y-8">
          <div className="flex items-start gap-5">
            <div className="rounded-2xl bg-black p-4 text-rose-300 shadow-xl rotate-3">
              <Sparkles size={28} className="-rotate-3" />
            </div>
            <div>
              <h3 className="text-2xl font-black italic uppercase tracking-tighter text-black">
                Full Set + Gel Polish
              </h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-black/40 mt-1">
                90 Minute Treatment
              </p>
            </div>
          </div>

          <div className="space-y-4 pt-6 border-t border-black/5">
            <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-widest text-black/60">
              <div className="w-8 h-8 rounded-full bg-white/60 flex items-center justify-center">
                <Clock size={14} className="text-black" />
              </div>
              <span>Monday, 20th Oct @ 11:00</span>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-widest text-black/60">
              <div className="w-8 h-8 rounded-full bg-white/60 flex items-center justify-center">
                <MapPin size={14} className="text-black" />
              </div>
              <span>The Nail Room at No4</span>
            </div>
          </div>
        </div>

        {/* DEPOSIT SECTION */}
        <section className="rounded-[2.5rem] bg-black p-8 text-white shadow-2xl relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-300">
                Registry Deposit
              </span>
              <span className="text-3xl font-black italic tracking-tighter">£10.00</span>
            </div>
            <p className="text-xs font-bold italic opacity-70 leading-relaxed">
              A non-refundable deposit is required to secure your treatment slot. This is deducted from your final total.
            </p>
          </div>
          {/* Decorative Background Text */}
          <span className="absolute -bottom-4 -right-2 text-6xl font-black italic opacity-10 pointer-events-none">
            SECURE
          </span>
        </section>
      </main>

      {/* FOOTER ACTION */}
      <footer className="fixed bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-[#F1D3D6] to-[#F1D3D6]/0 flex flex-col items-center gap-4">
        <button className="w-full max-w-sm flex items-center justify-center gap-3 bg-black text-white py-6 rounded-full font-black uppercase italic tracking-[0.2em] text-xs shadow-2xl hover:bg-neutral-800 transition-all active:scale-95">
          <CreditCard size={18} />
          Confirm & Pay Deposit
        </button>
        <div className="flex items-center gap-2 opacity-30">
          <ShieldCheck size={12} className="text-black" />
          <p className="text-[9px] font-black uppercase tracking-widest text-black">
            Encrypted Registry Payment
          </p>
        </div>
      </footer>
    </div>
  )
}