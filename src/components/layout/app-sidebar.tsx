'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { 
  Calendar, 
  Users, 
  Sparkles, 
  BookOpen, 
  Wallet, 
  Settings, 
  ShieldCheck, 
  Menu, 
  X 
} from 'lucide-react'

import { cn } from '@/lib/utils/cn'
import { useAppStore } from '@/stores/app-store'

interface NavItem {
  name: string
  href: string
  icon: typeof Calendar
}

/**
 * SIDEBAR NAVIGATION - The Nail Room at No4
 * Role: Provides global navigation and triggers the "Push" layout shift via useAppStore.
 */
export function AppSidebar() {
  const pathname = usePathname()
  
  const isSidebarOpen = useAppStore((state) => state.isSidebarOpen)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const setSidebarOpen = useAppStore((state) => state.setSidebarOpen)

  const navItems: NavItem[] = [
    { name: 'Calendar', href: '/', icon: Calendar },
    { name: 'Bookings', href: '/bookings', icon: BookOpen },
    { name: 'Clients', href: '/clients', icon: Users },
    { name: 'Treatments', href: '/treatments', icon: Sparkles },
    { name: 'Budget', href: '/budget', icon: Wallet },
    { name: 'Settings', href: '/settings', icon: Settings },
    { name: 'Licence', href: '/settings/licensing', icon: ShieldCheck },
  ]

  return (
    <>
      {!isSidebarOpen && (
        <button 
          onClick={toggleSidebar}
          className="fixed top-4 left-4 z-50 p-3 bg-white border border-neutral-200 rounded-2xl shadow-xl hover:bg-rose-50 transition-colors group"
          aria-label="Open Navigation"
        >
          <Menu size={24} className="text-rose-400 group-active:scale-90 transition-transform" />
        </button>
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-neutral-200 transform transition-all duration-500 ease-in-out",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex flex-col h-full p-6">
          <div className="flex items-center justify-between mb-10">
            <span className="font-serif tracking-tighter text-xl text-neutral-900 uppercase">
              TNR <span className="text-rose-400">at No4</span>
            </span>
            <button 
              onClick={toggleSidebar} 
              className="p-2 hover:bg-neutral-100 rounded-xl transition-colors text-neutral-400 hover:text-neutral-900"
              aria-label="Close Navigation"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="flex-1 space-y-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (window.innerWidth < 1024) setSidebarOpen(false)
                  }}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-2xl font-bold transition-all duration-200",
                    isActive 
                      ? "bg-rose-50 text-rose-500 shadow-sm shadow-rose-100/50" 
                      : "text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900"
                  )}
                >
                  <item.icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-neutral-100">
            <div className="px-4 py-3 rounded-2xl bg-neutral-50 border border-neutral-100">
              <p className="text-[10px] font-black uppercase text-neutral-400 tracking-widest mb-1">
                Current Mode
              </p>
              <p className="text-xs font-bold text-rose-400 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                Professional
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}