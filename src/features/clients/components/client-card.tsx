'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatLongDate, formatTime } from '@/lib/utils/date-format-utils';
import { cn } from '@/lib/utils/cn';
import { Check, Copy, ChevronDown, ChevronUp, X, Edit2 } from 'lucide-react';
import type { Client } from '@/lib/types/client-types';
import { useClientHistory } from '@/features/clients/hooks/use-client-history';
import { TreatmentVisitCard } from '@/features/clients/components/treatment-visit-card';
import type { ClientVisit } from '@/features/clients/hooks/use-client-history';
import type { BookingWithDetails } from '@/features/bookings/types/booking-types';
import { useAppointmentNotes } from '@/features/bookings/hooks/use-appointment-notes';
import { useClientNotes } from '@/features/clients/hooks/use-client-notes';
import { useBookingMutations } from '@/features/bookings/hooks/use-booking-mutations';
import { useSettingsStore } from '@/stores/settings-store';
import { Portal } from '@/components/ui/portal';

interface ClientCardProps {
  client: Client;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
  initialTab?: 'details' | 'history';
  showActions?: boolean;
  appointment?: BookingWithDetails | null;
}

/**
 * Authority: AI-TRUTH-TABLE.md
 * Purpose: Detailed read-only view for the Client Registry.
 * Fix: Added null-checks for date formatting to prevent runtime crashes.
 */
export function ClientCard({
  client,
  onEdit,
  onDelete,
  onClose,
  initialTab = 'details',
  showActions = true,
  appointment = null,
}: ClientCardProps) {
  const [activeTab, setActiveTab] = useState<'details' | 'history'>(initialTab);
  const [copied, setCopied] = useState(false);
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [showMedicalNotes, setShowMedicalNotes] = useState(false);
  const [showColourHistory, setShowColourHistory] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteTag, setNoteTag] = useState('general');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteText, setEditNoteText] = useState('');
  const { history, isLoading } = useClientHistory(client.id);
  const { notes: appointmentNotes, refetch: refetchAppointmentNotes } = useAppointmentNotes(appointment?.id);
  const { notes: clientNotes, isLoading: isLoadingClientNotes, refetch: refetchClientNotes } = useClientNotes(client.id);
  const { updateAppointment, addAppointmentNote, addClientNote, acknowledgeMedicalNotes, updateClientNote, updateAppointmentNote, deleteClientNote, deleteAppointmentNote } = useBookingMutations();
  const { settings } = useSettingsStore();
  const cardRef = useRef<HTMLDivElement>(null);

  // SAFE DATE FORMATTING
  const displayLastLogin = client.last_login_at
    ? formatTime(new Date(client.last_login_at).toISOString())
    : 'Never';

  const selectedVisit = history.find((visit) => visit.id === selectedVisitId) ?? null;
  const pastVisits = useMemo(
    () => history.filter((visit) => visit.status !== 'cancelled' && new Date(visit.start_time) <= new Date()),
    [history]
  );
  const latestVisit = pastVisits[0] ?? null;
  const latestNote = useMemo(
    () => history.find((visit) => visit.notes && visit.notes.trim()),
    [history]
  );
  const latestColourVisit = useMemo(
    () => pastVisits.find((visit) => visit.colours.length > 0) ?? null,
    [pastVisits]
  );
  const medicalNotes = useMemo(
    () => clientNotes.filter((note) => note.tag === 'medical'),
    [clientNotes]
  );
  const generalNotes = useMemo(
    () => clientNotes.filter((note) => note.tag !== 'medical'),
    [clientNotes]
  );
  const hasMedicalNotes = medicalNotes.length > 0;
  const [medicalAcked, setMedicalAcked] = useState(Boolean(appointment?.medical_notes_acknowledged_at));
  const [editingNoteType, setEditingNoteType] = useState<'client' | 'appointment' | null>(null);
  const [showGeneralNotes, setShowGeneralNotes] = useState(false);

  useEffect(() => {
    if (settings?.note_tags?.length) {
      setNoteTag(settings.note_tags[0]);
    }
  }, [settings?.note_tags]);

  useEffect(() => {
    setMedicalAcked(Boolean(appointment?.medical_notes_acknowledged_at));
  }, [appointment?.medical_notes_acknowledged_at]);

  const handleCopyLatestNote = async () => {
    if (!latestNote?.notes) return;
    try {
      await navigator.clipboard.writeText(latestNote.notes);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  const handleSaveNote = async () => {
    if (!appointment || !noteText.trim() || isSavingNote) return;
    try {
      setIsSavingNote(true);
      const trimmed = noteText.trim();
      await addAppointmentNote(appointment.id, noteTag, trimmed);
      if (noteTag === 'medical') {
        await addClientNote(client.id, appointment.id, noteTag, trimmed);
        await refetchClientNotes();
      }
      setNoteText('');
      await refetchAppointmentNotes();
    } catch {
      // errors logged in hook
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleCompleteTreatment = async () => {
    if (!appointment) return;
    try {
      await updateAppointment(appointment.id, { status: 'confirmed' });
    } catch {
      // errors logged in hook
    }
  };

  const handleAcknowledgeMedical = async () => {
    if (!appointment) return;
    if (medicalAcked) return;
    try {
      await acknowledgeMedicalNotes(appointment.id);
      setMedicalAcked(true);
    } catch {
      // errors logged in hook
    }
  };

  const startEditingNote = (note: { id: string, note: string }, type: 'client' | 'appointment') => {
    setEditingNoteId(note.id);
    setEditNoteText(note.note);
    setEditingNoteType(type);
  };

  const saveEditedNote = async (noteId: string) => {
    if (!editNoteText.trim()) return;
    try {
      if (editingNoteType === 'client') {
        await updateClientNote(noteId, editNoteText.trim());
        await refetchClientNotes();
      } else {
        await updateAppointmentNote(noteId, editNoteText.trim());
        await refetchAppointmentNotes();
      }
      setEditingNoteId(null);
      setEditingNoteType(null);
    } catch {
      // errors logged in hook
    }
  };

  const handleDeleteNote = async (noteId: string, type: 'client' | 'appointment') => {
    if (!confirm('Are you sure you want to delete this note?')) return;
    try {
      if (type === 'client') {
        await deleteClientNote(noteId);
        await refetchClientNotes();
      } else {
        await deleteAppointmentNote(noteId);
        await refetchAppointmentNotes();
      }
    } catch {
      // errors logged in hook
    }
  };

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

  return (
    <div
      ref={cardRef}
      className="sheet bg-white rounded-[3rem] border border-neutral-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header Section */}
      <div className="p-8 pb-4 phone:p-5 bg-white">
        <div className="flex justify-between items-start mb-6">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 phone:w-14 phone:h-14 phone:text-xl shrink-0 bg-neutral-900 rounded-[2rem] flex items-center justify-center text-white font-black text-3xl italic tracking-tighter shadow-xl shadow-neutral-100">
              {client.initials}
            </div>
            <div>
              <h2 className="text-4xl phone:text-2xl font-black text-neutral-900 leading-none italic uppercase tracking-tighter">
                {client.name}
              </h2>
              <p className="text-neutral-400 font-bold tracking-widest uppercase text-xs mt-2">
                {client.phone || 'No phone number'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-neutral-50 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 p-1.5 bg-neutral-50 rounded-[1.5rem] w-fit border border-neutral-100">
          {['details', 'history'].map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t as 'details' | 'history')}
              className={cn(
                'px-8 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] transition-all',
                activeTab === t
                  ? 'bg-white text-rose-500 shadow-sm border border-neutral-100'
                  : 'text-neutral-400 hover:text-neutral-600'
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="px-10 pb-10 pt-4 phone:px-5 phone:pb-6 overflow-y-auto">
        {appointment ? (
          <div className="space-y-6 mb-8">
            <div className="p-6 bg-rose-50/60 border border-rose-100 rounded-[2.5rem] space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">
                  Today’s Visit
                </p>
                {appointment.start_time && (
                  <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                    {formatTime(appointment.start_time)}
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-2xl font-black italic uppercase tracking-tighter text-neutral-900">
                  {appointment.treatment?.name || 'Treatment'}
                </h3>
                <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mt-1">
                  Duration {appointment.treatment?.service_duration_minutes || 0}m
                </p>
              </div>

              {latestVisit ? (
                <div className="p-4 bg-white/70 rounded-2xl border border-rose-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                    Last Treatment
                  </p>
                  <p className="text-sm font-black text-neutral-800 mt-1">
                    {visitName(latestVisit)}
                  </p>
                  <p className="text-[10px] font-bold text-neutral-400 mt-1">
                    {formatLongDate(latestVisit.start_time)} · {formatTime(latestVisit.start_time)}
                  </p>
                </div>
              ) : null}

              {latestColourVisit ? (
                <div className="p-4 bg-white/70 rounded-2xl border border-rose-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                      Last Colour Used
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowColourHistory((v) => !v)}
                      className="text-[10px] font-black uppercase tracking-widest text-rose-500"
                    >
                      {showColourHistory ? 'Hide' : 'History'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {latestColourVisit.colours.map((colour) => (
                      <span
                        key={`${latestColourVisit.id}-${colour.id}`}
                        className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white border border-rose-100 text-neutral-500"
                      >
                        {colour.type === 'builder' ? 'Builder' : 'Gel'} · {colour.name || colour.code}
                      </span>
                    ))}
                  </div>

                  {showColourHistory ? (
                    <div className="space-y-2">
                      {history
                        .filter((visit) => visit.colours.length > 0)
                        .map((visit) => (
                          <div key={visit.id} className="p-3 bg-white rounded-2xl border border-neutral-100">
                            <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                              {formatLongDate(visit.start_time)}
                            </p>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {visit.colours.map((colour) => (
                                <span
                                  key={`${visit.id}-${colour.id}`}
                                  className="px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-neutral-50 border border-neutral-200 text-neutral-500"
                                >
                                  {colour.type === 'builder' ? 'Builder' : 'Gel'} · {colour.name || colour.code}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {hasMedicalNotes && !medicalAcked ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-widest text-amber-700">
                  Medical note detected
                </p>
                <label className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-amber-700">
                  <input
                    type="checkbox"
                    onChange={handleAcknowledgeMedical}
                    className="w-4 h-4 rounded border-amber-300 text-amber-600"
                  />
                  Seen
                </label>
              </div>
            ) : null}

            <div className="p-6 bg-white border border-neutral-200 rounded-[2.5rem] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                  Today’s Notes
                </p>
                <select
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  className="text-[10px] font-black uppercase tracking-widest text-neutral-600 bg-neutral-50 border border-neutral-200 rounded-full px-3 py-1"
                >
                  {(settings?.note_tags?.length ? settings.note_tags : ['general', 'medical', 'tip']).map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add notes for this treatment..."
                className="w-full min-h-[110px] p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-sm font-semibold text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30"
              />
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                  {noteTag === 'medical' ? 'This will add a medical note' : 'General note'}
                </div>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="px-4 py-2 text-[10px] font-black uppercase tracking-widest rounded-full border border-neutral-200 text-neutral-500 hover:border-rose-300 hover:text-rose-500 transition-colors"
                >
                  {isSavingNote ? 'Saving...' : 'Save Note'}
                </button>
              </div>

              {appointmentNotes.length > 0 ? (
                <div className="space-y-2">
                  {appointmentNotes.map((note) => (
                    <div key={note.id} className="p-3 bg-neutral-50 border border-neutral-200 rounded-2xl group">
                      {editingNoteId === note.id ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                              Editing {note.tag}
                            </p>
                          </div>
                          <textarea
                            value={editNoteText}
                            onChange={(e) => setEditNoteText(e.target.value)}
                            className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-medium text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30 min-h-[80px]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => { setEditingNoteId(null); setEditingNoteType(null); }}
                              className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full border border-neutral-200 text-neutral-400 hover:bg-neutral-100"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => saveEditedNote(note.id)}
                              className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full bg-neutral-900 text-white hover:bg-rose-500"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                              {note.tag}
                            </p>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => startEditingNote(note, 'appointment')}
                                className="p-1 text-neutral-300 hover:text-rose-500"
                                title="Edit note"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                onClick={() => handleDeleteNote(note.id, 'appointment')}
                                className="p-1 text-neutral-300 hover:text-red-500"
                                title="Delete note"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>
                          <p className="text-sm font-semibold text-neutral-800 leading-relaxed whitespace-pre-wrap">
                            {note.note}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleCompleteTreatment}
                className="flex-1 py-4 bg-neutral-900 text-white rounded-[2rem] font-black uppercase tracking-widest text-xs hover:bg-rose-500 active:scale-95 transition-all"
              >
                Completed Treatment
              </button>
            </div>

            <div className="border-t border-neutral-100 pt-4">
              <button
                type="button"
                onClick={() => setShowMedicalNotes((v) => !v)}
                className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-neutral-400"
              >
                Medical Notes
                {showMedicalNotes ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showMedicalNotes ? (
                <div className="mt-3 space-y-3">
                  {isLoadingClientNotes ? (
                    <p className="text-[10px] font-black uppercase tracking-widest text-neutral-300">Loading</p>
                  ) : medicalNotes.length === 0 ? (
                    <p className="text-xs font-semibold text-neutral-400">No medical notes recorded.</p>
                  ) : (
                    medicalNotes.map((note) => (
                      <div key={note.id} className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl">
                        {editingNoteId === note.id ? (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                                Editing {note.tag} Note
                              </p>
                            </div>
                            <textarea
                              value={editNoteText}
                              onChange={(e) => setEditNoteText(e.target.value)}
                              className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm font-medium text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30 min-h-[80px]"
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
                                className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full bg-neutral-900 text-white hover:bg-rose-500"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                                {note.tag}
                              </p>
                              <div className="flex items-center gap-3">
                                <p className="text-[10px] font-bold text-neutral-400">
                                  {note.appointment_start_time ? formatLongDate(note.appointment_start_time) : 'Unknown date'}
                                </p>
                                <button
                                  onClick={() => startEditingNote(note, 'client')}
                                  className="text-neutral-300 hover:text-rose-500 transition-colors"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  onClick={() => handleDeleteNote(note.id, 'client')}
                                  className="text-neutral-300 hover:text-red-500 transition-colors"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs font-black text-neutral-700 mt-1">
                              {note.treatment_name || 'Treatment'}
                            </p>
                            <p className="text-sm font-semibold text-neutral-700 leading-relaxed mt-2">
                              {note.note}
                            </p>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>

            {/* GENERAL NOTES HISTORY */}
            <div className="border-t border-neutral-100 pt-4">
              <button
                type="button"
                onClick={() => setShowGeneralNotes((v) => !v)}
                className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-neutral-400"
              >
                General Notes History
                {showGeneralNotes ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showGeneralNotes ? (
                <div className="mt-3 space-y-3">
                  {isLoadingClientNotes ? (
                    <p className="text-[10px] font-black uppercase tracking-widest text-neutral-300">Loading</p>
                  ) : generalNotes.length === 0 ? (
                    <p className="text-xs font-semibold text-neutral-400">No general notes recorded.</p>
                  ) : (
                    generalNotes.map((note) => (
                      <div key={note.id} className="p-4 bg-white border border-neutral-200 rounded-2xl">
                        {editingNoteId === note.id ? (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                                Editing {note.tag} Note
                              </p>
                            </div>
                            <textarea
                              value={editNoteText}
                              onChange={(e) => setEditNoteText(e.target.value)}
                              className="w-full p-3 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-800 outline-none focus:ring-2 focus:ring-rose-400/30 min-h-[80px]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => { setEditingNoteId(null); setEditingNoteType(null); }}
                                className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full border border-neutral-200 text-neutral-400 hover:bg-neutral-100"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => saveEditedNote(note.id)}
                                className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full bg-neutral-900 text-white hover:bg-rose-500"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between mb-2">
                              <span className="px-2 py-1 bg-neutral-100 rounded-md text-[10px] font-black uppercase tracking-widest text-neutral-500">
                                {note.tag}
                              </span>
                              <div className="flex items-center gap-3">
                                <p className="text-[10px] font-bold text-neutral-400">
                                  {note.appointment_start_time ? formatLongDate(note.appointment_start_time) : formatLongDate(note.created_at)}
                                </p>
                                <button
                                  onClick={() => startEditingNote(note, 'client')}
                                  className="text-neutral-300 hover:text-rose-500 transition-colors"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  onClick={() => handleDeleteNote(note.id, 'client')}
                                  className="text-neutral-300 hover:text-red-500 transition-colors"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            </div>
                            {note.treatment_name && (
                              <p className="text-xs font-black text-neutral-700 mt-1">
                                {note.treatment_name}
                              </p>
                            )}
                            <p className="text-sm font-semibold text-neutral-700 leading-relaxed mt-2">
                              {note.note}
                            </p>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {activeTab === 'details' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <DataBlock label="Total Visits" value={String(client.visit_count || 0)} />
              <DataBlock label="Interval" value={`${client.preferred_rebooking_interval_weeks || 4} Weeks`} />
              <DataBlock
                label="Portal Access"
                value={client.portal_enabled ? 'Active' : 'Disabled'}
                isStatus
                statusColor={client.portal_enabled ? 'text-emerald-500' : 'text-neutral-300'}
              />
              <DataBlock label="Last Registry Login" value={displayLastLogin} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <DataBlock
                label="Last Visit"
                value={latestVisit ? formatLongDate(latestVisit.start_time) : 'No visits yet'}
              />
              <DataBlock
                label="Last Treatment"
                value={latestVisit ? visitName(latestVisit) : 'Not recorded'}
              />
            </div>

            {latestColourVisit ? (
              <div className="p-6 bg-white border border-neutral-200 rounded-[2rem] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                    Most Recent Colours
                  </label>
                  <span className="text-[10px] font-black text-neutral-300 uppercase tracking-widest">
                    {formatLongDate(latestColourVisit.start_time)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {latestColourVisit.colours.map((colour) => (
                    <span
                      key={`latest-${colour.id}`}
                      className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-neutral-50 border border-neutral-200 text-neutral-600"
                    >
                      {colour.type === 'builder' ? 'Builder' : 'Gel'} · {colour.name || colour.code}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {client.notes ? (
              <div className="p-6 bg-rose-50/50 border border-rose-100 rounded-[2rem]">
                <label className="text-[10px] font-black text-rose-400 uppercase tracking-widest block mb-2">
                  Notes & Medical Alerts
                </label>
                <p className="font-bold text-neutral-800 text-sm leading-relaxed">{client.notes}</p>
              </div>
            ) : null}

            {latestNote?.notes ? (
              <div className="p-6 bg-neutral-50 border border-neutral-100 rounded-[2rem] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                    Carry-Forward Notes
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyLatestNote}
                    className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-rose-500"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="font-bold text-neutral-800 text-sm leading-relaxed">{latestNote.notes}</p>
              </div>
            ) : null}

            {showActions ? (
              <div className="flex gap-4 pt-6">
                <button
                  onClick={onEdit}
                  className="flex-1 py-5 bg-neutral-900 text-white rounded-[2rem] font-black uppercase italic tracking-widest text-xs hover:bg-rose-500 active:scale-95 transition-all shadow-xl shadow-neutral-100"
                >
                  Modify Profile
                </button>
                <button
                  onClick={onDelete}
                  className="px-8 py-5 border border-neutral-200 text-red-700 rounded-[2rem] font-black uppercase tracking-widest text-[10px] hover:bg-rose-50 hover:text-rose-500 hover:border-rose-100 active:scale-95 transition-all"
                >
                  Delete client
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {isLoading ? (
              <div className="min-h-[250px] flex flex-col items-center justify-center text-center p-8 bg-neutral-50 rounded-[3rem] border border-dashed border-neutral-200">
                <p className="text-neutral-400 font-black uppercase text-[10px] tracking-[0.3em]">Loading History</p>
              </div>
            ) : history.length === 0 ? (
              <div className="min-h-[250px] flex flex-col items-center justify-center text-center p-8 bg-neutral-50 rounded-[3rem] border border-dashed border-neutral-200">
                <p className="text-neutral-400 font-black uppercase text-[10px] tracking-[0.3em]">Session History</p>
                <p className="text-neutral-300 text-sm font-medium italic mt-2">
                  No past treatments found in the registry.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {history.map((visit) => (
                  <button
                    key={visit.id}
                    type="button"
                    onClick={() => setSelectedVisitId(visit.id)}
                    className="w-full text-left p-6 bg-neutral-50 border border-neutral-100 rounded-[2.5rem] space-y-3 hover:border-rose-200 hover:bg-rose-50/30 transition-colors"
                    aria-label={`Open treatment details for ${visitName(visit)}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-black uppercase tracking-widest text-neutral-400">
                          {formatLongDate(visit.start_time)} · {formatTime(visit.start_time)}
                        </p>
                        <p className="text-lg font-black italic tracking-tighter text-neutral-900 mt-1">
                          {visitName(visit)}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white border border-neutral-200 text-neutral-400">
                        {visit.status}
                      </span>
                    </div>

                    {visit.colours.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {visit.colours.map((colour) => (
                          <span
                            key={`${visit.id}-${colour.id}`}
                            className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white border border-neutral-200 text-neutral-500"
                          >
                            {colour.type === 'builder' ? 'Builder' : 'Gel'} · {colour.name || colour.code}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-300">
                        No colours recorded
                      </p>
                    )}

                    {visit.notes ? (
                      <div className="p-4 bg-white border border-neutral-100 rounded-2xl">
                        <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-2">
                          Visit Notes
                        </p>
                        <p className="text-sm font-semibold text-neutral-700 leading-relaxed">{visit.notes}</p>
                      </div>
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {selectedVisit ? (
        <TreatmentVisitCard
          visit={selectedVisit}
          onClose={() => setSelectedVisitId(null)}
        />
      ) : null}
    </div>
  );
}

const visitName = (visit: ClientVisit) =>
  visit.treatments.map((t) => t.name).join(' + ') || visit.treatment?.name || 'Custom Session';

function DataBlock({
  label,
  value,
  isStatus,
  statusColor,
}: {
  label: string;
  value: string;
  isStatus?: boolean;
  statusColor?: string;
}) {
  return (
    <div className="p-5 bg-neutral-50/50 border border-neutral-100 rounded-3xl">
      <label className="text-[9px] font-black text-neutral-400 uppercase tracking-[0.2em] block mb-1">{label}</label>
      <p className={cn('text-sm font-black italic tracking-tight', isStatus ? statusColor : 'text-neutral-900')}>
        {value}
      </p>
    </div>
  );
}
