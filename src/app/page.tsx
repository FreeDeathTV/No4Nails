'use client';

// Absolute import as per AI-CONTRACT [cite: 46, 115, 141]
import { useEffect } from 'react';
import { WeekView } from '@/features/calendar/components/week-view';
import { useAppStore } from '@/stores/app-store';

/**
 * ROOT PAGE - CALENDAR VIEW (/)
 * Structure alignment: src/app/page.tsx 
 */
export default function CalendarRootPage() {
  const reminders = useAppStore((state) => state.reminders);
  const dismissReminder = useAppStore((state) => state.dismissReminder);

  useEffect(() => {
    if (!reminders || reminders.length === 0) return;

    const now = new Date();
    const upcoming = reminders.find((r) => {
      const due = new Date(r.due_at);
      return due <= now;
    });

    if (upcoming) {
      alert(upcoming.message);
      dismissReminder(upcoming.id);
    }
  }, [reminders, dismissReminder]);

  return (
    <main className="p-4 phone:p-0 bg-neutral-50 min-h-screen">
      <WeekView />
    </main>
  );
}
