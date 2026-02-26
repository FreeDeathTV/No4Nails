'use client';

import React from 'react'
import { useRouter } from 'next/navigation';
import { useClientStore } from '@/stores/client-store';
import { User, Shield, LogOut, ChevronRight, Heart, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export default function PortalAccountPage() {
  const router = useRouter();
  const { setCurrentClient } = useClientStore();

  /**
   * SECURE LOGOUT 
   * Wipes the client from the global state and returns to login.
   */
  const handleSecureLogout = () => {
    setCurrentClient(null); // Memory wipe
    router.push('/portal/login'); // Redirect
  };

  return (
    <div className="flex flex-col">
      {/* BRANDED HEADER */}
      <header className="px-8 py-10 text-center space-y-2">
        <div className="flex justify-center items-center gap-4 mb-2">
           <div className="h-[1px] w-8 bg-black/20" />
           <span className="text-black font-black text-2xl tracking-tighter italic uppercase">TNR</span>
           <div className="h-[1px] w-8 bg-black/20" />
        </div>
        <h1 className="text-[10px] font-black uppercase tracking-[0.4em] text-black/60">
          Client Registry
        </h1>
      </header>

      <main className="flex-1 px-6 pb-12 space-y-8 max-w-lg mx-auto w-full">
        {/* PROFILE SECTION */}
        <section className="flex flex-col items-center py-6">
          <div className="h-24 w-24 rounded-[2.5rem] bg-black flex items-center justify-center text-white mb-4 shadow-2xl rotate-3">
            <User size={48} strokeWidth={1.5} className="-rotate-3" />
          </div>
          <h2 className="text-3xl font-black italic uppercase tracking-tighter text-black">Sarah Jenkins</h2>
          <div className="flex items-center gap-2 mt-1">
            <Heart size={10} fill="currentColor" className="text-black/20" />
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Active Member</p>
          </div>
        </section>

        {/* SETTINGS GROUP */}
        <div className="space-y-4">
          <h3 className="text-[10px] font-black uppercase text-black/40 tracking-[0.2em] px-4">Registry Settings</h3>
          
          <div className="rounded-[2.5rem] bg-white/40 backdrop-blur-xl border border-white/20 shadow-xl shadow-black/5 overflow-hidden">
            <button className="w-full flex items-center justify-between p-6 hover:bg-white/40 transition-all group">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-black/5 flex items-center justify-center group-hover:bg-black group-hover:text-white transition-colors">
                  <Shield size={18} />
                </div>
                <span className="text-sm font-black italic uppercase tracking-tighter text-black">Security Passcode</span>
              </div>
              <ChevronRight size={18} className="text-black/20" />
            </button>
            
            {/* SECURE LOGOUT BUTTON */}
            <button 
              onClick={handleSecureLogout}
              className="w-full flex items-center justify-between p-6 hover:bg-rose-500 hover:text-white transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-black/5 flex items-center justify-center group-hover:bg-white/20">
                  <LogOut size={18} />
                </div>
                <div className="text-left">
                  <span className="block text-sm font-black italic uppercase tracking-tighter">Exit Registry</span>
                  <span className="block text-[8px] font-bold uppercase tracking-widest opacity-50">Close Secure Session</span>
                </div>
              </div>
              <ShieldAlert size={16} className="opacity-20 group-hover:opacity-100 transition-opacity" />
            </button>
          </div>
        </div>

        {/* NOTICE */}
        <section className="p-8 rounded-[2.5rem] bg-black text-white shadow-2xl relative overflow-hidden">
          <div className="relative z-10 space-y-2">
             <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-300">Privacy Policy</p>
             <p className="text-xs font-bold leading-relaxed italic opacity-80">
               Your registry data is encrypted. To change your personal details, please verify your identity at No4.
             </p>
          </div>
          <span className="absolute -bottom-4 -right-4 text-7xl font-black italic opacity-10 pointer-events-none">TNR</span>
        </section>
      </main>
    </div>
  )
}