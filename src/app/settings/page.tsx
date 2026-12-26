'use client';

import React, { useState } from 'react';
import { SettingsForm } from "@/features/settings/components/settings-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/stores/app-store";
import { useBookingStore } from "@/stores/booking-store";
import { useClientStore } from "@/stores/client-store";
import { useTreatmentStore } from "@/stores/treatment-store";
import { logger } from "@/lib/logger";
import { OnlineBookingSettings } from "@/features/online-booking/components/online-booking-settings";
import { BackupSection } from "@/features/settings/components/backup-section";
import { DeviceStatus } from "@/features/settings/components/device-status";

/**
 * Authority: AI-CONTRACT.md, ADR-014
 * Purpose: Granular Developer Tools for database management during testing.
 */
export default function SettingsPage() {
  const { setGlobalLoading } = useAppStore();
  const { clearBookings } = useBookingStore();
  const { clearClients } = useClientStore();
  const { clearTreatments } = useTreatmentStore();

  const [wipeBookings, setWipeBookings] = useState(true);
  const [wipeClients, setWipeClients] = useState(false);
  const [wipeTreatments, setWipeTreatments] = useState(false);

  const handleNuclearWipe = async () => {
    if (!wipeBookings && !wipeClients && !wipeTreatments) {
      alert("Please select at least one item to delete.");
      return;
    }

    const targetString = [
      wipeBookings && "ALL BOOKINGS",
      wipeClients && "ALL CLIENTS",
      wipeTreatments && "ALL TREATMENTS"
    ].filter(Boolean).join(" and ");

    const confirmed = window.confirm(
      `DANGER: This will permanently delete ${targetString}. This action is irreversible. Proceed?`
    );

    if (!confirmed) return;

    try {
      setGlobalLoading(true);
      
      if (wipeBookings) await clearBookings();
      if (wipeClients) await clearClients();
      if (wipeTreatments) await clearTreatments();
      
      logger.info(`Database partial wipe: ${targetString}`);
      alert("Selected data cleared successfully.");
    } catch (error) {
      logger.error("Failed to wipe database", { error });
      alert("Error clearing database. Check developer console.");
    } finally {
      setGlobalLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6 bg-neutral-50 min-h-screen">
      <div className="max-w-5xl mx-auto w-full space-y-10 phone:space-y-6">

        <header className="flex flex-col items-center text-center gap-3 py-4 phone:gap-1 phone:py-0">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none">
            Settings <span className="text-rose-400">.</span>
          </h1>
          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            The Nail Room at No4 Registry
          </p>
        </header>

        <div className="grid gap-6">
          {/* App Preferences */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-6 phone:p-4 shadow-sm space-y-6">
            <h2 className="font-black uppercase italic tracking-tight text-neutral-800">
              App Preferences
            </h2>
            <SettingsForm />
          </section>

          <OnlineBookingSettings />

          <DeviceStatus />

          <BackupSection />

          {/* DEVELOPER TOOLS (Granular Wipe) */}
          <section className="rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/30 p-6 phone:p-4 space-y-6">
            <div>
              <h2 className="font-black uppercase italic tracking-tight text-rose-600">
                Developer Tools
              </h2>
              <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mt-1">
                Data Management & Reset
              </p>
            </div>
            
            <div className="space-y-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-center space-x-3">
                  <Checkbox 
                    id="wipe-bookings" 
                    checked={wipeBookings} 
                    onCheckedChange={(checked) => setWipeBookings(!!checked)}
                  />
                  <Label htmlFor="wipe-bookings" className="text-sm font-bold text-neutral-700 uppercase tracking-tight">
                    Wipe All Bookings
                  </Label>
                </div>

                <div className="flex items-center space-x-3">
                  <Checkbox 
                    id="wipe-clients" 
                    checked={wipeClients} 
                    onCheckedChange={(checked) => setWipeClients(!!checked)}
                  />
                  <Label htmlFor="wipe-clients" className="text-sm font-bold text-neutral-700 uppercase tracking-tight">
                    Wipe All Clients
                  </Label>
                </div>

                <div className="flex items-center space-x-3">
                  <Checkbox 
                    id="wipe-treatments" 
                    checked={wipeTreatments} 
                    onCheckedChange={(checked) => setWipeTreatments(!!checked)}
                  />
                  <Label htmlFor="wipe-treatments" className="text-sm font-bold text-neutral-700 uppercase tracking-tight">
                    Wipe All Treatments
                  </Label>
                </div>
              </div>

              <p className="text-xs text-neutral-500 leading-relaxed italic">
                Note: Deleting clients will leave bookings orphaned if they were linked. Usually best to wipe both if resetting the environment.
              </p>
              
              <Button 
                variant="destructive" 
                onClick={handleNuclearWipe}
                className="w-full md:w-auto font-black uppercase italic tracking-tighter"
              >
                Execute Selected Wipe
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
