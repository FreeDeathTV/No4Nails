'use client';

import React, { useState } from 'react';
import { format, addMinutes } from 'date-fns';
import { cn } from '@/lib/utils/cn';
import { X } from 'lucide-react';
import { Portal } from '@/components/ui/portal';
import { useTreatmentStore } from '@/stores/treatment-store';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { ColourPicker } from '@/features/colours/components/colour-picker';
import { BookingCard } from '@/features/bookings/components/booking-card';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

export function AppointmentCard({ appointment, isShown = false }: { appointment: BookingWithDetails; isShown?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [showTreatmentPicker, setShowTreatmentPicker] = useState(false);
  const [showColourPicker, setShowColourPicker] = useState(false);
  const [showBuilderColourPicker, setShowBuilderColourPicker] = useState(false);
  const { treatments } = useTreatmentStore();
  const { addTreatmentToAppointment, addColourToAppointment } = useBookingMutations();

  // 1. Logic: Display first name for quick scan
  const getFirstName = (appointment: BookingWithDetails) => {
    // Check for client data from the enhanced query
    if (appointment.client_name) {
      const parts = appointment.client_name.trim().split(/\s+/);
      return parts[0] || 'Guest';
    }
    
    // Fallback to legacy client data
    if (appointment.client?.name) {
      const parts = appointment.client.name.trim().split(/\s+/);
      return parts[0] || 'Guest';
    }
    
    return 'Guest';
  };

  // 2. Logic: Display treatment shorthands for quick reference
  const getTreatmentShorthands = () => {
    if (!appointment.treatments || appointment.treatments.length === 0) {
      return appointment.treatment?.shorthand || appointment.treatment?.name || 'Treatment';
    }
    
    // Get treatment details from store to access shorthand
    const treatmentShorthands = appointment.treatments.map(t => {
      const treatmentDetails = treatments.find(tr => tr.id === t.treatment_id);
      return treatmentDetails?.shorthand || t.name.substring(0, 3).toUpperCase();
    });
    
    return treatmentShorthands.join(' • ');
  };

  // 2. Logic: Fixed Time Math (Total Block = Service + Buffer)
  const startTime: Date = appointment.start_time
    ? new Date(appointment.start_time as Date | string)
    : new Date();
  const serviceDuration = appointment.treatments?.reduce((sum, t) => sum + t.duration_minutes, 0) || appointment.treatment?.service_duration_minutes || 60;
  const bufferDuration = appointment.buffer_duration_minutes || 0;
  const totalMinutes = serviceDuration + bufferDuration;
  const endTime = addMinutes(startTime, totalMinutes);

  // High-visibility range: 1:00-2:15 PM
  const timeRange = `${format(startTime, 'h:mm')}-${format(endTime, 'h:mm a')}`;

  const isPersonal = appointment.is_personal === true;

  const handleAddTreatment = async (treatmentId: string) => {
    try {
      await addTreatmentToAppointment(appointment.id, treatmentId);
      setShowTreatmentPicker(false);
    } catch (error) {
      console.error('Failed to add treatment:', error);
    }
  };

  const handleAddColour = async (colourId: string) => {
    try {
      await addColourToAppointment(appointment.id, colourId);
      setShowColourPicker(false);
    } catch (error) {
      console.error('Failed to add colour:', error);
    }
  };

  const handleAddBuilderColour = async (colourId: string) => {
    try {
      await addColourToAppointment(appointment.id, colourId);
      setShowBuilderColourPicker(false);
    } catch (error) {
      console.error('Failed to add builder colour:', error);
    }
  };

  return (
    <>
      <div 
        data-booking-id={appointment.id}
        className={cn(
          isShown && 'booking-shown',
          "absolute inset-x-1.5 p-3 rounded-2xl transition-all cursor-pointer select-none",
          "border-2 hover:scale-[1.03] active:scale-95 z-30",
          // The WOW Palette: Using the Navigation Power Rose
          isPersonal 
            ? "bg-neutral-800 border-neutral-900 shadow-xl" 
            : "bg-[#f43f5e] border-[#e11d48] shadow-[0_15px_30px_rgba(244,63,94,0.4)]"
        )}
        style={{ top: '4px' }}
        onClick={(e) => {
          // THE CRITICAL FIX: Stops the click from opening a New Booking form
          e.stopPropagation(); 
          setIsOpen(true);
        }}
      >
        <div className="flex flex-col gap-1">
          {/* Top Row: Time Range */}
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black text-rose-100 uppercase tracking-tighter leading-none">
              {timeRange}
            </span>
          </div>

          {/* Middle Row: Client / Personal Label */}
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-white leading-none tracking-tight truncate">
              {isPersonal ? 'PA' : getFirstName(appointment)}
            </span>
          </div>

          {/* Bottom Row: Treatment shorthands */}
          <div className="flex items-center gap-1.5 mt-0.5">
            <div className="h-[2px] w-3 bg-white/40 rounded-full" />
            <p className="text-[11px] font-black italic uppercase tracking-widest text-white leading-none truncate">
              {isPersonal ? 'Personal' : getTreatmentShorthands()}
            </p>
          </div>
        </div>

        {/* Depth Overlay */}
        <div className="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent rounded-2xl pointer-events-none" />
      </div>

      {isOpen && (
        <BookingCard
          appointment={appointment}
          onClose={() => setIsOpen(false)}
        />
      )}

      {/* Treatment Picker Modal */}
      {showTreatmentPicker && (
        <Portal>
          <div
            className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowTreatmentPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="sheet bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
              <div className="p-8 pb-4">
                <div className="flex justify-between items-start mb-6">
                  <h2 className="text-2xl font-black uppercase italic tracking-tighter">
                    Add Treatment
                  </h2>
                  <button
                    onClick={() => setShowTreatmentPicker(false)}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              <div className="px-8 pb-8 overflow-y-auto">
                <div className="space-y-2">
                  {treatments.filter(t => t.is_active).map((treatment) => (
                    <button
                      key={treatment.id}
                      onClick={() => handleAddTreatment(treatment.id)}
                      className="w-full text-left p-4 bg-neutral-50 border border-neutral-200 rounded-2xl hover:border-rose-300 hover:bg-rose-50/30 transition-colors"
                    >
                      <p className="text-sm font-black text-neutral-900">{treatment.name}</p>
                      <p className="text-[10px] font-bold text-neutral-400">{treatment.service_duration_minutes}m · £{Number(treatment.price_default) / 100}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Colour Picker Modal */}
      {showColourPicker && (
        <Portal>
          <div
            className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowColourPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="sheet bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
              <div className="p-8 pb-4">
                <div className="flex justify-between items-start mb-6">
                  <h2 className="text-2xl font-black uppercase italic tracking-tighter">
                    Add Colour
                  </h2>
                  <button
                    onClick={() => setShowColourPicker(false)}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              <div className="px-8 pb-8">
                <ColourPicker onSelect={handleAddColour} />
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Builder Colour Picker Modal */}
      {showBuilderColourPicker && (
        <Portal>
          <div
            className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowBuilderColourPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="sheet bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
              <div className="p-8 pb-4">
                <div className="flex justify-between items-start mb-6">
                  <h2 className="text-2xl font-black uppercase italic tracking-tighter">
                    Add Builder Colour
                  </h2>
                  <button
                    onClick={() => setShowBuilderColourPicker(false)}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              <div className="px-8 pb-8">
                <ColourPicker onSelect={handleAddBuilderColour} />
              </div>
            </div>
          </div>
        </Portal>
      )}


    </>
  );
}
