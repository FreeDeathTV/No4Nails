'use client';

import React, { useState, useEffect } from 'react';
import { format, addMinutes } from 'date-fns';
import { X, Plus } from 'lucide-react';
import { eq } from 'drizzle-orm';
import { cn } from '@/lib/utils/cn';
import { Portal } from '@/components/ui/portal';
import { ColourPicker } from '@/features/colours/components/colour-picker';
import { useTreatmentStore } from '@/stores/treatment-store';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { getDb } from '@/db';
import { appointmentColours } from '@/db/schema';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';

interface BookingDetailsPanelProps {
  appointment: BookingWithDetails;
  onClose: () => void;
}

export function BookingDetailsPanel({ appointment, onClose }: BookingDetailsPanelProps) {
  const [appointmentTreatments, setAppointmentTreatments] = useState<any[]>([]);
  const [appointmentColoursData, setAppointmentColoursData] = useState<any[]>([]);
  const [showTreatmentPicker, setShowTreatmentPicker] = useState(false);
  const [showColourPicker, setShowColourPicker] = useState(false);
  const [showBuilderColourPicker, setShowBuilderColourPicker] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const { treatments } = useTreatmentStore();
  const { addTreatmentToAppointment, addColourToAppointment } = useBookingMutations();

  useEffect(() => {
    fetchAppointmentDetails();
  }, [appointment.id]);

  const fetchAppointmentDetails = async () => {
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
      if (!bridge) {
        console.error('Database bridge not available');
        setIsLoading(false);
        return;
      }

    try {
      // Fetch treatments using raw SQL
      const treatmentsResult = await bridge.query(`
        SELECT at.*, t.name, t.duration_minutes
        FROM appointment_treatments at
        JOIN treatments t ON at.treatment_id = t.id
        WHERE at.appointment_id = '${appointment.id}'
      `);
      setAppointmentTreatments(treatmentsResult.rows);

      // Fetch colours using raw SQL
      const coloursResult = await bridge.query(`
        SELECT ac.*, c.name as colour_name, c.type as colour_type
        FROM appointment_colours ac
        JOIN colours c ON ac.colour_id = c.id
        WHERE ac.appointment_id = '${appointment.id}'
      `);
      setAppointmentColoursData(coloursResult.rows);
    } catch (error) {
      console.error('Failed to fetch appointment details:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddTreatment = async (treatmentId: string) => {
    try {
      await addTreatmentToAppointment(appointment.id, treatmentId);
      await fetchAppointmentDetails();
      setShowTreatmentPicker(false);
    } catch (error) {
      console.error('Failed to add treatment:', error);
    }
  };

  const handleAddColour = async (colourId: string) => {
    try {
      await addColourToAppointment(appointment.id, colourId);
      await fetchAppointmentDetails();
      setShowColourPicker(false);
    } catch (error) {
      console.error('Failed to add colour:', error);
    }
  };

  const handleAddBuilderColour = async (colourId: string) => {
    try {
      await addColourToAppointment(appointment.id, colourId);
      await fetchAppointmentDetails();
      setShowBuilderColourPicker(false);
    } catch (error) {
      console.error('Failed to add builder colour:', error);
    }
  };

  const startTime: Date = appointment.start_time
    ? new Date(appointment.start_time as Date | string)
    : new Date();
  const totalDuration = appointmentTreatments.reduce((sum, t) => sum + t.duration_minutes, 0);
  const bufferDuration = appointment.buffer_duration_minutes || 0;
  const endTime = addMinutes(startTime, totalDuration + bufferDuration);

  if (isLoading) {
    return (
      <Portal>
        <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[120] p-4">
          <div className="bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-8">
              <p>Loading...</p>
            </div>
          </div>
        </div>
      </Portal>
    );
  }

  return (
    <>
      <Portal>
        <div
          className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[120] p-4"
          onClick={onClose}
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="p-8 pb-4">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-4xl font-black text-neutral-900 leading-none italic uppercase tracking-tighter">
                    Booking Details
                  </h2>
                  <p className="text-neutral-400 font-bold tracking-widest uppercase text-xs mt-2">
                    {format(startTime, 'EEEE, MMMM d, yyyy')}
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="px-10 pb-10 overflow-y-auto space-y-6">
              {/* Client */}
              <div className="p-6 bg-neutral-50 border border-neutral-100 rounded-[2rem]">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 block mb-2">
                  Client
                </label>
                <p className="text-2xl font-black italic uppercase tracking-tighter text-neutral-900">
                  {appointment.client?.name || 'Guest'}
                </p>
              </div>

              {/* Treatments */}
              <div className="p-6 bg-neutral-50 border border-neutral-100 rounded-[2rem]">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 block mb-3">
                  Treatments
                </label>
                <div className="space-y-2">
                  {appointmentTreatments.map((treatment) => (
                    <div key={treatment.id} className="flex items-center justify-between p-3 bg-white rounded-2xl border border-neutral-200">
                      <div>
                        <p className="text-sm font-black text-neutral-900">{treatment.name}</p>
                        <p className="text-[10px] font-bold text-neutral-400">{treatment.duration_minutes}m</p>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setShowTreatmentPicker(true)}
                  className="w-full mt-3 py-3 bg-rose-500 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-rose-600 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus size={16} />
                  Add Treatment
                </button>
              </div>

              {/* Colours */}
              <div className="p-6 bg-neutral-50 border border-neutral-100 rounded-[2rem]">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 block mb-3">
                  Colours Used
                </label>
                <div className="space-y-2">
                  {appointmentColoursData.map((ac) => (
                    <div key={ac.id} className="flex items-center justify-between p-3 bg-white rounded-2xl border border-neutral-200">
                      <div>
                        <p className="text-sm font-black text-neutral-900">{ac.colour?.name || 'Unknown'}</p>
                        <p className="text-[10px] font-bold text-neutral-400">{ac.colour?.type === 'builder' ? 'Builder' : 'Gel'}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setShowColourPicker(true)}
                    className="flex-1 py-3 bg-rose-500 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-rose-600 transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus size={16} />
                    Add Colour
                  </button>
                  <button
                    onClick={() => setShowBuilderColourPicker(true)}
                    className="flex-1 py-3 bg-rose-500 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-rose-600 transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus size={16} />
                    Add Builder
                  </button>
                </div>
              </div>

              {/* Notes */}
              {appointment.notes && (
                <div className="p-6 bg-neutral-50 border border-neutral-100 rounded-[2rem]">
                  <label className="text-[10px] font-black uppercase tracking-widest text-neutral-400 block mb-2">
                    Notes
                  </label>
                  <p className="text-sm font-semibold text-neutral-800 leading-relaxed">{appointment.notes}</p>
                </div>
              )}

              {/* Time & Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-5 bg-neutral-50 border border-neutral-100 rounded-3xl">
                  <label className="text-[9px] font-black text-neutral-400 uppercase tracking-[0.2em] block mb-1">
                    Start Time
                  </label>
                  <p className="text-sm font-black italic tracking-tight text-neutral-900">
                    {format(startTime, 'h:mm a')}
                  </p>
                </div>
                <div className="p-5 bg-neutral-50 border border-neutral-100 rounded-3xl">
                  <label className="text-[9px] font-black text-neutral-400 uppercase tracking-[0.2em] block mb-1">
                    End Time
                  </label>
                  <p className="text-sm font-black italic tracking-tight text-neutral-900">
                    {format(endTime, 'h:mm a')}
                  </p>
                </div>
              </div>

              <div className="p-5 bg-neutral-50 border border-neutral-100 rounded-3xl">
                <label className="text-[9px] font-black text-neutral-400 uppercase tracking-[0.2em] block mb-1">
                  Status
                </label>
                <p className="text-sm font-black italic tracking-tight text-neutral-900">
                  {appointment.status}
                </p>
              </div>
            </div>
          </div>
        </div>
      </Portal>

      {/* Treatment Picker Modal */}
      {showTreatmentPicker && (
        <Portal>
          <div
            className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowTreatmentPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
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
                      <p className="text-[10px] font-bold text-neutral-400">{treatment.service_duration_minutes}m · £{(Number(treatment.price_default) / 100).toFixed(2)}</p>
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
            className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowColourPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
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
            className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[130] p-4"
            onClick={() => setShowBuilderColourPicker(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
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
