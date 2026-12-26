'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Search, Filter, Calendar } from 'lucide-react';

import { useCalendarStore } from '@/stores/calendar-store';
import { useBookingStore } from '@/stores/booking-store';
import { OnlineRequests } from '@/features/online-booking/components/online-requests';
import { BookingCard } from '@/features/bookings/components/booking-card';
import { cn } from '@/lib/utils/cn';
import { formatDisplayTime } from '@/lib/utils/date-format-utils';
import { format } from 'date-fns';

import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-013
 * Purpose: Management list aligned with snake_case source of truth.
 * Fix: Updated all camelCase properties (startTime, isPersonal, etc.) to snake_case.
 */
export default function BookingsPage() {
  const { bookings, isLoading, fetchBookings } = useBookingStore();
  const router = useRouter();
  const setBookingToShow = useCalendarStore((state) => state.setBookingToShow);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The calendar store is refreshed by every change, so an open booking is always up to date.
  const appointments = useCalendarStore((state) => state.appointments);
  const fetchAppointments = useCalendarStore((state) => state.fetchAppointments);
  const selectedBooking =
    appointments.find((a) => a.id === selectedId) ?? bookings.find((b) => b.id === selectedId) ?? null;

  useEffect(() => {
    fetchBookings();
    fetchAppointments();
  }, [fetchBookings, fetchAppointments]);

        // Filter out personal events and apply search query
  const handleViewInCalendar = (booking: BookingWithDetails) => {
    setBookingToShow({ id: booking.id, start: new Date(booking.start_time as Date | string) });
    router.push('/');
  };

  const filtered = bookings.filter((b: BookingWithDetails) => {
    // FIX: isPersonal -> is_personal
    if (b.is_personal) return false;
    
    const q = query.toLowerCase();
    // Check enhanced client data first, then fallback to legacy client data
    const clientName = (b.client_name || b.client?.name)?.toLowerCase() || '';
    const treatmentName = b.treatments?.map((t) => t.name).join(' ').toLowerCase() || '';
    const status = b.status?.toLowerCase() || '';

    return (
      clientName.includes(q) ||
      treatmentName.includes(q) ||
      status.includes(q)
    );
  });

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6 bg-neutral-50 min-h-screen">
      <div className="max-w-7xl mx-auto w-full space-y-10 phone:space-y-6">

        {/* HEADER */}
        <header className="flex flex-col items-center text-center gap-3 py-4 phone:gap-1 phone:py-0">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none flex items-center gap-2">
            <BookOpen className="text-rose-400" size={28} />
            Bookings <span className="text-rose-400">.</span>
          </h1>

          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            The Nail Room at No4 Registry
          </p>
        </header>

        <OnlineRequests onChange={fetchBookings} />

        {/* SEARCH + FILTERS */}
        <div className="flex gap-3 bg-white p-4 rounded-[2rem] border border-neutral-200 shadow-sm">
          <div className="relative flex-1">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400"
              size={20}
            />
            <input
              type="text"
              placeholder="Search by client, treatment or status..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-rose-400/20 font-medium transition-all outline-none"
            />
          </div>

          <button className="p-4 rounded-2xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 transition-all active:scale-95">
            <Filter size={20} />
          </button>
        </div>

        {/* BOOKINGS LIST */}
        {isLoading ? (
          <div className="flex justify-center py-20">
             <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-400" />
          </div>
        ) : filtered.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-neutral-300 bg-white/50 py-20 text-center">
            <p className="text-neutral-500 font-bold uppercase tracking-widest text-sm">
              No bookings found
            </p>
            <p className="text-xs text-neutral-400 mt-2 uppercase tracking-tighter">
              Adjust your search or check the calendar view.
            </p>
          </section>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((b: BookingWithDetails) => (
              <div
                key={b.id}
                className="group p-6 rounded-3xl bg-white border border-neutral-200 shadow-sm hover:shadow-md hover:border-rose-200 transition-all cursor-pointer relative overflow-hidden"
                onClick={() => setSelectedId(b.id)}
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-black uppercase italic text-lg text-neutral-900 leading-tight">
                      {b.client_name || b.client?.name || 'Deleted client'}
                    </h3>
                    <p className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                      {b.treatments?.map((t) => t.name).join(', ') || 'No treatment'}
                    </p>
                  </div>

                  <div className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter border",
                    b.status === 'confirmed' && "bg-indigo-50 border-indigo-200 text-indigo-600",
                    b.status === 'deposit_paid' && "bg-amber-50 border-amber-200 text-amber-600",
                    b.status === 'draft' && "bg-neutral-50 border-neutral-200 text-neutral-500"
                  )}>
                    {b.completed_at ? 'Paid' : b.status === 'deposit_paid' ? 'Pending' : b.status}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-4 border-t border-neutral-100">
                  <div className="flex items-center gap-2 text-neutral-600">
                    <Calendar size={14} className="text-neutral-400" />
                    <span className="text-xs font-bold uppercase">
                      {b.start_time ? format(new Date(b.start_time as Date | string), 'EEEE do MMMM') : 'TBC'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-neutral-900">
                    <span className="text-xl font-black italic tracking-tighter">
                      {b.start_time ? formatDisplayTime(b.start_time as Date | string) : 'TBC'}
                    </span>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
                      {/* FIX: serviceDurationMinutes -> service_duration_minutes, bufferDurationMinutes -> buffer_duration_minutes */}
                      ({b.treatments?.reduce((sum, t) => sum + t.duration_minutes, 0) || 0}m + {b.buffer_duration_minutes || 0}m)
                    </span>
                  </div>
                </div>

                {/* Status Indicator Bar */}
                <div className={cn(
                  "absolute bottom-0 left-0 right-0 h-1.5",
                  b.status === 'confirmed' ? "bg-indigo-400" : 
                  b.status === 'deposit_paid' ? "bg-amber-400" : "bg-neutral-300"
                )} />
              </div>
            ))}
          </div>
        )}

      </div>
      {selectedBooking ? (
        <BookingCard
          appointment={selectedBooking}
          onClose={() => {
            setSelectedId(null);
            fetchBookings(); // it may have been cancelled or changed
          }}
          onViewInCalendar={selectedBooking.start_time ? () => handleViewInCalendar(selectedBooking) : undefined}
        />
      ) : null}
    </div>
  );
}
