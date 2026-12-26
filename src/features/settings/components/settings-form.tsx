'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useSettingsStore } from '@/stores/settings-store';
// Fix: Import the correctly cased PascalCase Schema
import { SettingsSchema, type SettingsFormData } from '@/lib/validators/settings-schema';
import type { Settings } from '@/lib/types/settings-types';

interface SettingsFormProps {
  initialData?: Partial<Settings>;
}

export type WorkingDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

/**
 * Authority: AI-TRUTH-TABLE.md, ADR-012
 * Logic: Configuration for business hours and smart buffers.
 */
export function SettingsForm({ initialData }: SettingsFormProps) {
  const router = useRouter();
  const { settings, updateSettings, saveSettings } = useSettingsStore();

  const [pendingSnapshot, setPendingSnapshot] = useState<SettingsFormData | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
    reset
  } = useForm<SettingsFormData>({
    // Fix: Reference SettingsSchema here
    resolver: zodResolver(SettingsSchema),
    defaultValues: settings || initialData
  });

  // FIRST SUBMIT → show snapshot for review
  const onSubmit = (data: SettingsFormData) => {
    setPendingSnapshot(data);
  };

  // CONTINUE → commit to DB + store + redirect
  const handleConfirm = async () => {
    if (!pendingSnapshot) return;

    try {
      console.log('[TNR-DEBUG] Settings form: handleConfirm called');
      console.log('[TNR-DEBUG] Pending snapshot data:', pendingSnapshot);
      
      // Per ADR 012: Ensure persistence before updating local global state
      const dataToSave: Settings = {
        ...pendingSnapshot,
        note_tags: pendingSnapshot.note_tags || ['general', 'medical', 'tip'],
      };
      
      console.log('[TNR-DEBUG] Data to save:', dataToSave);
      console.log('[TNR-DEBUG] Calling saveSettings...');
      
      await saveSettings(dataToSave);
      
      console.log('[TNR-DEBUG] saveSettings completed successfully');
      console.log('[TNR-DEBUG] Calling updateSettings...');
      
      updateSettings(dataToSave);
      reset(dataToSave);

      console.log('[TNR-DEBUG] Settings update completed, redirecting...');
      
      setPendingSnapshot(null);
      router.push('/');
    } catch (error) {
      console.error('[TNR-DEBUG] Settings save failed:', error);
      console.error('Failed to save settings:', error);
    }
  };

  // CANCEL → discard snapshot
  const handleCancel = () => {
    setPendingSnapshot(null);
  };

  const days: { id: WorkingDay; label: string }[] = [
    { id: 'monday', label: 'Monday' },
    { id: 'tuesday', label: 'Tuesday' },
    { id: 'wednesday', label: 'Wednesday' },
    { id: 'thursday', label: 'Thursday' },
    { id: 'friday', label: 'Friday' },
    { id: 'saturday', label: 'Saturday' },
    { id: 'sunday', label: 'Sunday' },
  ];

  const noteTagsValue = (watch('note_tags') || []).join(', ');

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 pb-20">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Business Hours</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 phone:grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label htmlFor="opening_time">Opening Time (24h)</Label>
              <Input
                id="opening_time"
                type="time"
                {...register('opening_time')}
                className="font-bold"
              />
              {errors.opening_time && (
                <p className="text-xs text-red-500 font-medium">{errors.opening_time.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="closing_time">Closing Time (24h)</Label>
              <Input
                id="closing_time"
                type="time"
                {...register('closing_time')}
                className="font-bold"
              />
              {errors.closing_time && (
                <p className="text-xs text-red-500 font-medium">{errors.closing_time.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Working Days</Label>
            <div className="grid grid-cols-2 gap-3 bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
              {days.map((day) => (
                <div key={day.id} className="flex items-center space-x-3">
                  <Checkbox
                    id={day.id}
                    checked={watch('working_days')?.includes(day.id)}
                    onCheckedChange={(checked) => {
                      const current = watch('working_days') || [];
                      const updated = checked
                        ? [...current, day.id]
                        : current.filter((d) => d !== day.id);
                      setValue('working_days', updated);
                    }}
                  />
                  <label htmlFor={day.id} className="text-sm font-bold text-neutral-700 cursor-pointer">
                    {day.label}
                  </label>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Smart Buffer Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="default_buffer">Default Buffer (Minutes)</Label>
            <Input
              id="default_buffer"
              type="number"
              {...register('default_buffer', { valueAsNumber: true })}
              className="font-bold"
            />
            <p className="text-[11px] font-medium text-neutral-400">
              Per ADR 012: This 15m default is added to all service durations for cleanup.
            </p>
            {errors.default_buffer && (
              <p className="text-xs text-red-500 font-medium">{errors.default_buffer.message}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Note Tags</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Label htmlFor="note_tags">Custom Tags (comma separated)</Label>
          <Input
            id="note_tags"
            value={noteTagsValue}
            onChange={(e) => {
              const tags = e.target.value
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean);
              setValue('note_tags', tags);
            }}
            placeholder="general, medical, tip"
            className="font-bold"
          />
          <p className="text-[11px] font-medium text-neutral-400">
            Tags control how notes are categorized on appointment cards.
          </p>
        </CardContent>
      </Card>

      {/* SNAPSHOT CONFIRMATION MODAL-LIKE UI */}
      {pendingSnapshot && (
        <Card className="border-rose-200 bg-rose-50/40 shadow-xl animate-in fade-in zoom-in duration-200">
          <CardHeader>
            <CardTitle className="text-sm font-black uppercase tracking-[0.1em] text-rose-500">
              Review Changes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4 bg-white/60 p-4 rounded-2xl border border-rose-100">
              <div>
                <span className="block text-[10px] font-black uppercase text-neutral-400">Opening</span>
                <span className="font-bold text-lg">{pendingSnapshot.opening_time}</span>
              </div>
              <div>
                <span className="block text-[10px] font-black uppercase text-neutral-400">Closing</span>
                <span className="font-bold text-lg">{pendingSnapshot.closing_time}</span>
              </div>
            </div>
            
            <div className="p-4 bg-white/60 rounded-2xl border border-rose-100">
              <span className="block text-[10px] font-black uppercase text-neutral-400 mb-1">Working Days</span>
              <span className="font-bold capitalize">{pendingSnapshot.working_days?.join(', ')}</span>
            </div>

            <div className="flex flex-col gap-3 mt-6">
              <Button 
                type="button" 
                className="w-full bg-rose-400 hover:bg-rose-500 text-white font-black uppercase tracking-widest py-6 rounded-2xl shadow-lg shadow-rose-200"
                onClick={handleConfirm}
              >
                Confirm and Save
              </Button>
              <Button 
                type="button" 
                variant="ghost"
                className="w-full text-neutral-400 font-bold"
                onClick={handleCancel}
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!pendingSnapshot && (
        <Button
          type="submit"
          className="w-full h-14 bg-rose-400 hover:bg-rose-500 text-white font-black uppercase tracking-[0.2em] rounded-2xl transition-all active:scale-95 shadow-lg shadow-rose-100"
        >
          <Save className="mr-2 h-5 w-5" />
          Update Settings
        </Button>
      )}
    </form>
  );
}
