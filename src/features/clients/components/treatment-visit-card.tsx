'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, X, Edit2, Save, Plus, Trash2 } from 'lucide-react';
import { formatLongDate, formatTime } from '@/lib/utils/date-format-utils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Portal } from '@/components/ui/portal';
import type { ClientVisit } from '@/features/clients/hooks/use-client-history';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { useTreatmentStore } from '@/stores/treatment-store';
import { ColourPicker } from '@/features/colours/components/colour-picker';
import { cn } from '@/lib/utils/cn';

interface TreatmentVisitCardProps {
  visit: ClientVisit;
  onClose: () => void;
}

/**
 * Authority: AI-TRUTH-TABLE.md
 * Purpose: Full-detail treatment visit view to surface notes and colour usage.
 */
export function TreatmentVisitCard({ visit, onClose }: TreatmentVisitCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const { 
    updateAppointmentNote, 
    updateAppointmentColours, 
    addTreatmentToAppointment, 
    removeTreatmentFromAppointment,
    updateAppointmentTreatment,
    deleteAppointmentNote
  } = useBookingMutations();
  
  const { treatments, fetchTreatments } = useTreatmentStore();
  
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteText, setEditNoteText] = useState('');
  
  // Colour Editing State
  const [isEditingColours, setIsEditingColours] = useState(false);
  const [editedColours, setEditedColours] = useState<{ id: string; used_as: 'main' | 'accent' | 'builder'; brand: string; code: string; }[]>([]);

  // Treatment Editing State
  const [isEditingTreatments, setIsEditingTreatments] = useState(false);
  const [isAddingTreatment, setIsAddingTreatment] = useState(false);
  const [editingTreatmentId, setEditingTreatmentId] = useState<string | null>(null);
  const [editTreatmentData, setEditTreatmentData] = useState({ price: '', duration: 0 });
  
  const [isSaving, setIsSaving] = useState(false);
  const [treatmentProblem, setTreatmentProblem] = useState<string | null>(null);
  const [treatmentToRemove, setTreatmentToRemove] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    fetchTreatments();
  }, []);

  useEffect(() => {
    if (isEditingColours) {
      setEditedColours(visit.colours.map(c => ({
        id: c.id,
        used_as: c.used_as as 'main' | 'accent' | 'builder',
        brand: c.brand || '',
        code: c.code || ''
      })));
    }
  }, [isEditingColours, visit.colours]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose]);

  const startEditingNote = (note: { id: string; note: string }) => {
    setEditingNoteId(note.id);
    setEditNoteText(note.note);
  };

  const saveEditedNote = async (noteId: string) => {
    if (!editNoteText.trim()) return;
    setIsSaving(true);
    try {
      await updateAppointmentNote(noteId, editNoteText);
      setEditingNoteId(null);
    } catch (error) {
      console.error('Failed to update note', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveColours = async () => {
    setIsSaving(true);
    try {
      await updateAppointmentColours(visit.id, editedColours.map(c => ({
        id: c.id,
        used_as: c.used_as
      })));
      setIsEditingColours(false);
    } catch (error) {
      console.error('Failed to update colours', error);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleColour = (colourId: string) => {
    setEditedColours(prev => {
      const exists = prev.find(c => c.id === colourId);
      if (exists) {
        return prev.filter(c => c.id !== colourId);
      }
      // Need to find the colour details from store? 
      // Actually ColourPicker gives ID. We can display just ID? No we need details for chips.
      // But we can't get details synchronously if not in store.
      // Assume ColourPicker handles display, here we just track ID?
      // But we display chips of `editedColours`.
      // We can fetch details from `useTreatmentStore` colours list if available.
      // Ideally ColourPicker `onSelect` could pass the colour object?
      // But `ColourPicker` props are `onSelect: (id) => void`.
      // We'll rely on the parent to re-fetch/display.
      // Wait, to display the chip immediately, we need details.
      // Let's assume we can find it in the store's colours list.
      // We need to import `useTreatmentStore` colours.
      return [...prev, { id: colourId, used_as: 'main', brand: '?', code: '?' }]; 
    });
  };

  // Improved toggleColour that uses store
  const { colours: allColours } = useTreatmentStore();
  
  const handleColourSelect = (colourId: string) => {
    setEditedColours(prev => {
      const exists = prev.find(c => c.id === colourId);
      if (exists) {
        return prev.filter(c => c.id !== colourId);
      }
      const colour = allColours.find(c => c.id === colourId);
      // Smart default: If it's a builder gel, set used_as to 'builder'
      const defaultUsedAs = colour?.type === 'builder' ? 'builder' : 'main';
      
      return [...prev, { 
        id: colourId, 
        used_as: defaultUsedAs, 
        brand: colour?.brand || 'New', 
        code: colour?.code || 'Colour' 
      }];
    });
  };

  const handleAddTreatment = async (treatmentId: string) => {
    try {
      await addTreatmentToAppointment(visit.id, treatmentId);
      setIsAddingTreatment(false);
    } catch (error) {
      setTreatmentProblem((error as Error).message);
    }
  };

  const startEditingTreatment = (t: any) => {
    setTreatmentProblem(null);
    setEditingTreatmentId(t.id);
    setEditTreatmentData({ price: (Number(t.price) / 100).toFixed(2), duration: t.duration_minutes });
  };

  const saveEditedTreatment = async (id: string) => {
    if (Number.isNaN(Number(editTreatmentData.price))) return;
    setTreatmentProblem(null);
    setIsSaving(true);
    try {
      await updateAppointmentTreatment(id, {
        price: String(Math.round(Number(editTreatmentData.price) * 100)),
        duration_minutes: Number(editTreatmentData.duration)
      });
      setEditingTreatmentId(null);
    } catch (error) {
      setTreatmentProblem((error as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!confirm('Are you sure you want to delete this note?')) return;
    setIsSaving(true);
    try {
      await deleteAppointmentNote(noteId);
    } catch (error) {
      console.error('Failed to delete note', error);
    } finally {
      setIsSaving(false);
    }
  };

  const hasNotes = visit.appointment_notes.length > 0;
  // Use treatments list if available, otherwise fallback to legacy single treatment
  const displayTreatments = visit.treatments && visit.treatments.length > 0 
    ? visit.treatments 
    : (visit.treatment ? [{ ...visit.treatment, price: '0', duration_minutes: 0, treatment_id: visit.treatment.id }] : []);


  return (
    <Portal>
      <div
        className="sheet-backdrop fixed inset-0 z-[130] flex items-center justify-center bg-neutral-900/40 backdrop-blur-md p-4"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={cardRef}
          className="sheet w-full max-w-2xl bg-white rounded-[2.5rem] border border-neutral-200 shadow-2xl overflow-hidden"
        >
        <div className="p-8 phone:p-5 phone:pt-16 bg-neutral-50 border-b border-neutral-200 relative">
          <button
            onClick={onClose}
            className="absolute top-6 right-6 phone:right-4 phone:top-3 p-2 phone:p-3 rounded-full bg-white shadow-sm text-neutral-500 hover:text-rose-500 transition-colors"
            aria-label="Close treatment details"
          >
            <X size={18} />
          </button>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-neutral-400">
                Treatment Session
              </p>
              {isEditingTreatments ? (
                <div className="mt-2 space-y-3">
                  <div className="space-y-2">
                    {displayTreatments.map((t) => (
                      <div key={t.id} className="p-3 bg-white border border-neutral-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-neutral-900">{t.name}</span>
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => startEditingTreatment(t)}
                              aria-label={`Edit ${t.name}`}
                              className="p-3 text-neutral-400 hover:text-rose-500"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button 
                              onClick={() => setTreatmentToRemove({ id: t.id, name: t.name })}
                              aria-label={`Remove ${t.name}`}
                              className="p-3 text-neutral-400 hover:text-rose-500"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {editingTreatmentId === t.id && (
                          <div className="flex items-center gap-2 pt-2 border-t border-neutral-100">
                            <div className="flex-1 space-y-1">
                              <label className="text-[10px] font-black uppercase text-neutral-400">Price (£)</label>
                              <input 
                                type="text" 
                                value={editTreatmentData.price} 
                                onChange={e => setEditTreatmentData({...editTreatmentData, price: e.target.value})}
                                className="w-full p-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-rose-500"
                                placeholder="0.00"
                              />
                            </div>
                            <div className="flex-1 space-y-1">
                              <label className="text-[10px] font-black uppercase text-neutral-400">Mins</label>
                              <input 
                                aria-label="Minutes"
                                type="number" 
                                value={editTreatmentData.duration} 
                                onChange={e => setEditTreatmentData({...editTreatmentData, duration: Number(e.target.value)})}
                                className="w-full p-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-rose-500"
                              />
                            </div>
                            <div className="flex items-end pb-1 gap-1">
                              <button 
                                onClick={() => setEditingTreatmentId(null)}
                                className="p-1.5 bg-neutral-100 text-neutral-400 rounded-lg hover:bg-neutral-200"
                              >
                                <X size={14} />
                              </button>
                              <button 
                                onClick={() => saveEditedTreatment(t.id)}
                                aria-label="Save treatment"
                                className="p-1.5 bg-rose-500 text-white rounded-lg hover:bg-rose-600"
                              >
                                <Save size={14} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  {treatmentProblem && (
                    <p role="alert" className="text-base font-bold text-red-700">
                      {treatmentProblem}
                    </p>
                  )}
                  {isAddingTreatment ? (
                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase text-neutral-500">Select Treatment</span>
                        <button onClick={() => setIsAddingTreatment(false)}><X size={14} /></button>
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {treatments.map(t => (
                          <button
                            key={t.id}
                            onClick={() => handleAddTreatment(t.id)}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-white rounded-lg transition-colors"
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsAddingTreatment(true)}
                      className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-rose-500 hover:text-rose-600"
                    >
                      <Plus size={12} /> Add Treatment
                    </button>
                  )}
                  
                  <button
                    onClick={() => setIsEditingTreatments(false)}
                    className="mt-2 text-xs font-medium text-neutral-400 underline"
                  >
                    Done Editing
                  </button>
                </div>
              ) : (
                <div>
                  <h3 className="mt-2 text-3xl font-black uppercase italic tracking-tighter text-neutral-900">
                    {displayTreatments.map((t) => t.name).join(' + ') || 'Custom Session'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingTreatments(true)}
                    className="flex min-h-[2.75rem] items-center gap-2 text-base font-bold text-neutral-700 underline"
                  >
                    <Edit2 size={14} /> Edit treatments
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-neutral-500">
              <Calendar size={12} className="text-neutral-400" />
              {formatLongDate(visit.start_time)}
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-neutral-500">
              <Clock size={12} className="text-neutral-400" />
              {formatTime(visit.start_time)}
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white border border-neutral-200 text-neutral-500">
              {visit.status}
            </span>
          </div>
        </div>

        <div className="p-8 space-y-6">
          {isEditingColours ? (
            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-[2rem]">
              <div className="flex items-center justify-between mb-4">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-neutral-400">
                  Editing Colours
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsEditingColours(false)}
                    className="px-3 py-1 text-[10px] font-black uppercase tracking-widest text-neutral-400 hover:bg-neutral-100 rounded-full"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveColours}
                    disabled={isSaving}
                    className="px-3 py-1 text-[10px] font-black uppercase tracking-widest bg-rose-500 text-white hover:bg-rose-600 rounded-full flex items-center gap-1"
                  >
                    {isSaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
              
              <div className="flex flex-wrap gap-2 mb-4">
                {editedColours.map((colour) => (
                  <span
                    key={colour.id}
                    className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white border border-rose-200 text-rose-500 flex items-center gap-2"
                  >
                    {colour.brand} {colour.code}
                    <button onClick={() => handleColourSelect(colour.id)} className="hover:text-rose-700">
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>
              
              <div className="border-t border-neutral-200 pt-4">
                <ColourPicker 
                  selectedColourId={null} 
                  onSelect={handleColourSelect}
                  className="max-h-48" 
                />
              </div>
            </div>
          ) : (
            <div className="group relative">
               <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-neutral-400">
                  Colours Used
                </p>
                <button
                  onClick={() => setIsEditingColours(true)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-neutral-300 hover:text-rose-500"
                >
                  <Edit2 size={12} />
                </button>
              </div>
              
              {visit.colours.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {visit.colours.map((colour) => (
                    <span
                      key={`${visit.id}-${colour.id}`}
                      className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-neutral-50 border border-neutral-200 text-neutral-500"
                    >
                      {colour.brand} {colour.code} · {colour.used_as}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-neutral-300">
                  No colours recorded
                </div>
              )}
            </div>
          )}

          <div className="p-6 bg-rose-50/50 border border-rose-100 rounded-[2rem] space-y-3">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">
              Treatment Notes
            </p>
            {visit.booking_notes && (
              <p className="whitespace-pre-wrap text-base font-semibold leading-relaxed text-neutral-800">{visit.booking_notes}</p>
            )}
            {hasNotes ? (
              <div className="space-y-3">
                {visit.appointment_notes.map((note) => (
                  <div key={note.id} className="p-3 bg-white/70 border border-rose-100 rounded-2xl transition-all hover:border-rose-200 hover:shadow-sm group">
                    {editingNoteId === note.id ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                            Editing {note.tag}
                          </p>
                        </div>
                        <textarea
                          value={editNoteText}
                          onChange={(e) => setEditNoteText(e.target.value)}
                          className="w-full p-3 bg-white border border-rose-200 rounded-xl text-sm font-medium text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30 min-h-[80px]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full border border-neutral-200 text-neutral-400 hover:bg-neutral-100"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => saveEditedNote(note.id)}
                            disabled={isSaving}
                            className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full bg-rose-500 text-white hover:bg-rose-600 disabled:opacity-50 flex items-center gap-1"
                          >
                            <Save size={12} />
                            {isSaving ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                            {note.tag}
                          </p>
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                            <button
                              onClick={() => startEditingNote(note)}
                              className="p-1 text-rose-300 hover:text-rose-500"
                              title="Edit note"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              onClick={() => handleDeleteNote(note.id)}
                              className="p-1 text-rose-300 hover:text-rose-500"
                              title="Delete note"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm font-semibold text-neutral-800 leading-relaxed whitespace-pre-wrap">
                          {note.note}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : visit.booking_notes ? null : (
              <p className="text-sm font-semibold text-neutral-400 italic">
                No notes recorded for this session.
              </p>
            )}
          </div>
        </div>
        </div>
        {treatmentToRemove && (
          <ConfirmDialog
            title="Remove this treatment?"
            confirmLabel="Yes, remove it"
            keepLabel="Keep it"
            isDestructive
            onConfirm={async () => {
              await removeTreatmentFromAppointment(treatmentToRemove.id, visit.id);
              setTreatmentToRemove(null);
            }}
            onKeep={() => setTreatmentToRemove(null)}
          >
            <p>
              <strong>{treatmentToRemove.name}</strong> will come off this visit. The visit itself stays.
            </p>
          </ConfirmDialog>
        )}
      </div>
    </Portal>
  );
}
