'use client';

import { useMemo } from 'react';
import { useCalendarStore } from '@/stores/calendar-store';
import { useTreatmentStore } from '@/stores/treatment-store';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';

/**
 * BUDGET PAGE
 * Authority: AI-TRUTH-TABLE.md, ADR-015
 * Logic: Calculates revenue by joining snake_case appointment and treatment data.
 */
export default function BudgetPage() {
  const { appointments } = useCalendarStore();
  const { treatments } = useTreatmentStore();

  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    // FIX: Changed apt.startTime to apt.start_time and guarded null
    const monthlyAppointments = appointments.filter((apt) => {
      if (!apt.start_time) return false;
      const start = new Date(apt.start_time as Date | string);
      return isWithinInterval(start, { start: monthStart, end: monthEnd });
    });

    const totalPence = monthlyAppointments.reduce((sum, apt) => {
      // FIX: Changed apt.treatmentId to apt.treatment_id
      const treatment = treatments.find((t) => t.id === apt.treatment_id);
      
      // FIX: Changed treatment.priceDefault to treatment.price_default
      // Ensure we default to 0 if treatment is missing or price is null
      const price = treatment?.price_default ? parseInt(treatment.price_default.toString()) : 0;
      
      return sum + price;
    }, 0);

    return {
      count: monthlyAppointments.length,
      revenue: totalPence / 100,
      projected: (totalPence / 100) * 1.2,
    };
  }, [appointments, treatments]);

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6 bg-neutral-50 min-h-screen">
      <div className="max-w-7xl mx-auto w-full space-y-10 phone:space-y-6">

        {/* HEADER */}
        <header className="flex flex-col items-center text-center gap-3 py-4 phone:gap-1 phone:py-0">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none">
            Financials <span className="text-rose-400">.</span>
          </h1>

          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            Performance for {format(new Date(), 'MMMM yyyy')}
          </p>
        </header>

        {/* METRIC CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

          {/* Revenue */}
          <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-1">
              Monthly Revenue
            </p>
            <p className="text-3xl font-black text-neutral-900">
              £{stats.revenue.toFixed(2)}
            </p>
          </div>

          {/* Count */}
          <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-1">
              Total Bookings
            </p>
            <p className="text-3xl font-black text-neutral-900">
              {stats.count}
            </p>
          </div>

          {/* Projection */}
          <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm border-l-4 border-l-rose-400">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-1">
              Projected Growth
            </p>
            <p className="text-3xl font-black text-rose-400">
              £{stats.projected.toFixed(2)}
            </p>
          </div>
        </div>

        {/* TREND SECTION */}
        <section className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
          <div className="p-6 border-b border-neutral-100">
            <h2 className="font-black uppercase italic tracking-tight">
              Recent Performance Trend
            </h2>
          </div>

          <div className="p-12 text-center text-neutral-300 italic font-medium">
            Revenue Charting Component to be aligned with ADR‑015
          </div>
        </section>

      </div>
    </div>
  );
}
