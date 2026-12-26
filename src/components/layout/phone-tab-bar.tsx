'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Calendar, Ellipsis, Settings, ShieldCheck, Sparkles, Users, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const TABS = [
  { name: 'Calendar', href: '/', icon: Calendar },
  { name: 'Bookings', href: '/bookings', icon: BookOpen },
  { name: 'Clients', href: '/clients', icon: Users },
  { name: 'Treatments', href: '/treatments', icon: Sparkles },
];

const MORE = [
  { name: 'Budget', href: '/budget', icon: Wallet },
  { name: 'Settings', href: '/settings', icon: Settings },
  { name: 'Licence', href: '/settings/licensing', icon: ShieldCheck },
];

/** Phone navigation (ADR-027). Tablets and computers use AppSidebar. */
export function PhoneTabBar() {
  const pathname = usePathname().replace(/(.)\/$/, '$1');
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const isMoreActive = MORE.some((item) => item.href === pathname);

  const tabClass = (isActive: boolean) =>
    cn(
      'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold',
      isActive ? 'text-rose-600' : 'text-neutral-500'
    );

  return (
    <div className="hidden phone:block">
      {isMoreOpen && (
        <div className="sheet-backdrop fixed inset-0 z-[45] flex bg-black/40" onClick={() => setIsMoreOpen(false)}>
          <nav aria-label="More pages" className="sheet bg-white p-4" onClick={(e) => e.stopPropagation()}>
            {MORE.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsMoreOpen(false)}
                className={cn(
                  'flex items-center gap-4 rounded-2xl p-4 text-base font-bold',
                  item.href === pathname ? 'bg-rose-50 text-rose-600' : 'text-neutral-800'
                )}
              >
                <item.icon size={22} />
                {item.name}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setIsMoreOpen(false)}
              className="mt-2 w-full rounded-2xl bg-neutral-100 p-4 text-base font-bold text-neutral-700"
            >
              Close
            </button>
          </nav>
        </div>
      )}

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.href === pathname ? 'page' : undefined}
            className={tabClass(tab.href === pathname)}
          >
            <tab.icon size={22} strokeWidth={tab.href === pathname ? 2.5 : 2} />
            {tab.name}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={isMoreOpen}
          onClick={() => setIsMoreOpen(true)}
          className={tabClass(isMoreActive)}
        >
          <Ellipsis size={22} strokeWidth={isMoreActive ? 2.5 : 2} />
          More
        </button>
      </nav>
    </div>
  );
}
