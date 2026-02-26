'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, PlusCircle, User, ShieldCheck, Heart } from 'lucide-react'

import { cn } from '@/lib/utils/cn'
import { useSettingsStore } from '@/stores/settings-store'
import { useTreatmentStore } from '@/stores/treatment-store'

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isLoginPage = pathname === '/portal/login'

  /**
   * PORTAL HYDRATION
   * Ensures client availability logic has access to technician business hours.
   */
  useEffect(() => {
    const initPortal = async () => {
      // Load settings (opening times, working days)
      await useSettingsStore.getState().hydrate()
      // Load treatments (prices, durations)
      await useTreatmentStore.getState().fetchTreatments()
    }
    
    initPortal()
  }, [])

  const navItems: NavItem[] = [
    { name: 'Registry', href: '/portal/appointments', icon: LayoutDashboard },
    { name: 'Book', href: '/portal/availability', icon: PlusCircle },
    { name: 'Profile', href: '/portal/account', icon: User },
  ]

  return (
    <div className="relative min-h-screen bg-[#F1D3D6] selection:bg-black selection:text-white">
      {/* SECURITY INDICATOR - Authoritative for Registry Safety */}
      {!isLoginPage && (
        <div className="fixed top-4 right-6 z-50 flex items-center gap-1.5 opacity-20 pointer-events-none">
          <ShieldCheck size={10} className="text-black" />
          <span className="text-[7px] font-black uppercase tracking-[0.4em] text-black">
            Secure Registry
          </span>
        </div>
      )}

      {/* BRANDING HEADER - Direct replication of nails4.png aesthetic */}
      {!isLoginPage && (
        <header className="pt-10 pb-4 flex flex-col items-center">
          <div className="flex items-center gap-4">
             <div className="h-[0.5px] w-8 bg-black/40" />
             <Heart size={10} fill="black" className="text-black" />
             <div className="h-[0.5px] w-8 bg-black/40" />
          </div>
        </header>
      )}

      {/* MAIN CONTENT AREA */}
      <main className={cn("transition-all duration-500", !isLoginPage && "pb-32")}>
        {children}
      </main>

      {/* APPROVED BOTTOM RIBBON NAV - User Approved for Portal Workflow */}
      {!isLoginPage && (
        <nav className="fixed bottom-8 left-1/2 -translate-x-1/2 w-[90%] max-w-sm z-50">
          <div className="bg-black/95 backdrop-blur-3xl rounded-[2.5rem] p-2 flex justify-around items-center shadow-2xl border border-white/5">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center justify-center py-3 px-5 rounded-[2rem] transition-all duration-500 gap-1.5",
                    isActive 
                      ? "bg-white text-black shadow-lg scale-105" 
                      : "text-white/30 hover:text-white"
                  )}
                >
                  <item.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                  <span className="text-[8px] font-black uppercase tracking-tighter leading-none">
                    {item.name}
                  </span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </div>
  )
}