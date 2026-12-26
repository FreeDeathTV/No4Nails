'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { format, isSameMonth, startOfMonth, subMonths } from 'date-fns';
import { useCalendarStore } from '@/stores/calendar-store';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

const MONTHS_SHOWN = 6;

const pounds = (pence: number) =>
  (pence / 100).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' });
const startOf = (booking: BookingWithDetails) => new Date(booking.start_time as Date | string);
const add = (total: number, pence: number | string | null | undefined) => total + Number(pence ?? 0);

/** Money actually taken, by the day of the visit. Only payments recorded at checkout count (ADR-028). */
export default function BudgetPage() {
  const appointments = useCalendarStore((state) => state.appointments);
  const fetchAppointments = useCalendarStore((state) => state.fetchAppointments);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const { months, upcoming, unfinished } = useMemo(() => {
    const now = new Date();
    const visits = appointments.filter((a) => !a.is_personal && a.start_time);
    const paid = visits.filter((a) => a.completed_at);
    const unpaid = visits.filter((a) => !a.completed_at);
    return {
      months: Array.from({ length: MONTHS_SHOWN }, (_, i) => {
        const month = subMonths(startOfMonth(now), i);
        const inMonth = paid.filter((a) => isSameMonth(startOf(a), month));
        return { month, count: inMonth.length, taken: inMonth.reduce((sum, a) => add(sum, a.amount_paid), 0) };
      }),
      upcoming: unpaid
        .filter((a) => startOf(a) > now && isSameMonth(startOf(a), now))
        .reduce((sum, a) => add(sum, a.total_price), 0),
      unfinished: unpaid.filter((a) => startOf(a) <= now),
    };
  }, [appointments]);

  const [thisMonth] = months;
  const most = Math.max(1, ...months.map((m) => m.taken));

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-neutral-50 p-6 md:p-10 phone:px-4 phone:py-6">
      <div className="mx-auto w-full max-w-4xl space-y-8 phone:space-y-5">
        <header className="py-4 text-center phone:py-0">
          <h1 className="text-4xl font-black uppercase italic leading-none tracking-tighter text-neutral-900">
            Takings <span className="text-rose-400">.</span>
          </h1>
          <p className="mt-3 text-base font-bold text-neutral-600">{format(thisMonth.month, 'MMMM yyyy')}</p>
        </header>

        <dl className="grid grid-cols-3 gap-4 phone:grid-cols-1">
          {[
            { label: 'Taken this month', value: pounds(thisMonth.taken) },
            { label: 'Visits paid for', value: String(thisMonth.count) },
            { label: 'Still booked this month', value: pounds(upcoming) },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-2xl border border-neutral-200 bg-white p-6 phone:p-4">
              <dt className="text-sm font-bold text-neutral-600">{label}</dt>
              <dd className="mt-1 text-3xl font-black text-neutral-900">{value}</dd>
            </div>
          ))}
        </dl>

        {unfinished.length > 0 && (
          <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-neutral-900">
            <strong>
              {unfinished.length} past {unfinished.length === 1 ? 'booking hasn’t' : 'bookings haven’t'} been checked out,
            </strong>{' '}
            so {unfinished.length === 1 ? 'it isn’t' : 'they aren’t'} counted here.{' '}
            <Link href="/bookings/" className="font-bold underline">
              Open bookings
            </Link>{' '}
            and tap Complete on each, or cancel it.
          </p>
        )}

        <section className="rounded-2xl border border-neutral-200 bg-white p-6 phone:p-4">
          <h2 className="mb-4 text-lg font-black text-neutral-900">Last {MONTHS_SHOWN} months</h2>
          <ul className="space-y-4">
            {months.map(({ month, taken, count }) => (
              <li key={month.toISOString()}>
                <div className="flex justify-between text-base font-bold text-neutral-900">
                  <span>{format(month, 'MMMM yyyy')}</span>
                  <span>{pounds(taken)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-neutral-100">
                  <div className="h-2 rounded-full bg-rose-500" style={{ width: `${(taken / most) * 100}%` }} />
                </div>
                <p className="mt-1 text-sm text-neutral-600">
                  {count} {count === 1 ? 'visit' : 'visits'}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
