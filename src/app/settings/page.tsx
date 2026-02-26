'use client';

import React, { useState, useRef } from 'react';
import { SettingsForm } from "@/features/settings/components/settings-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/stores/app-store";
import { useBookingStore } from "@/stores/booking-store";
import { useClientStore } from "@/stores/client-store";
import { useTreatmentStore } from "@/stores/treatment-store";
import { logger } from "@/lib/logger";
import { exportData, importData } from "@/features/settings/utils/backup-utils";
import { uploadToCloud, downloadFromCloud } from "@/features/settings/utils/cloud-sync";
import { CloudUpload, CloudDownload, RefreshCw } from "lucide-react";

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
  const [syncing, setSyncing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCloudUpload = async () => {
    const confirmed = window.confirm("Overwrite Cloud data with Local data?");
    if (!confirmed) return;

    try {
      setSyncing(true);
      setGlobalLoading(true);
      const success = await uploadToCloud();
      if (!success) {
        throw new Error("Cloud upload failed. Check console logs for details.");
      }
      alert("Upload complete!");
    } catch (error) {
      console.error(error);
      alert("Upload failed: " + (error as Error).message);
    } finally {
      setSyncing(false);
      setGlobalLoading(false);
    }
  };

  const handleCloudDownload = async () => {
    const confirmed = window.confirm("DANGER: Overwrite Local data with Cloud data? This cannot be undone.");
    if (!confirmed) return;

    try {
      setSyncing(true);
      setGlobalLoading(true);
      await downloadFromCloud();
      // Page reloads on success
    } catch (error) {
      console.error(error);
      alert("Download failed: " + (error as Error).message);
      setSyncing(false);
      setGlobalLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      setGlobalLoading(true);
      await exportData();
      // No alert needed, download triggers automatically
    } catch (error) {
      console.error("Export failed:", error);
      alert("Failed to export data. See console for details.");
    } finally {
      setGlobalLoading(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmed = window.confirm(
      "WARNING: This will PERMANENTLY REPLACE all current data with the backup. This action cannot be undone. Are you sure?"
    );

    if (!confirmed) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      setGlobalLoading(true);
      await importData(file);
      // Page reloads in utils on success
    } catch (error) {
      console.error("Import failed:", error);
      alert("Failed to import data: " + (error as Error).message);
      setGlobalLoading(false);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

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
    <div className="flex flex-col flex-1 p-6 md:p-10 bg-neutral-50 min-h-screen">
      <div className="max-w-5xl mx-auto w-full space-y-10">

        <header className="flex flex-col items-center text-center gap-3 py-4">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none">
            Settings <span className="text-rose-400">.</span>
          </h1>
          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            The Nail Room at No4 Registry
          </p>
        </header>

        <div className="grid gap-6">
          {/* App Preferences */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-6">
            <h2 className="font-black uppercase italic tracking-tight text-neutral-800">
              App Preferences
            </h2>
            <SettingsForm />
          </section>

          {/* CLOUD SYNC */}
          <section className="rounded-2xl border border-blue-200 bg-blue-50/30 p-6 shadow-sm space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-black uppercase italic tracking-tight text-blue-800">
                  Cloud Sync (Supabase)
                </h2>
                {syncing && <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />}
              </div>
              <p className="text-xs text-blue-600 mt-1 font-medium">
                Sync your data between devices. Upload to push local changes, Download to pull cloud changes.
              </p>
            </div>

            <div className="flex gap-4">
              <Button 
                onClick={handleCloudUpload} 
                disabled={syncing}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                <CloudUpload className="mr-2 h-4 w-4" />
                Upload to Cloud
              </Button>
              
              <Button 
                onClick={handleCloudDownload} 
                disabled={syncing}
                variant="outline" 
                className="border-blue-200 text-blue-700 hover:bg-blue-50 font-bold"
              >
                <CloudDownload className="mr-2 h-4 w-4" />
                Download from Cloud
              </Button>
            </div>
          </section>

          {/* DATA BACKUP & RESTORE */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-6">
            <div>
              <h2 className="font-black uppercase italic tracking-tight text-neutral-800">
                Backup & Restore
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Save your data to a file or restore from a previous backup.
              </p>
            </div>

            <div className="flex gap-4">
              <Button onClick={handleExport} variant="outline" className="font-bold">
                Export Data
              </Button>
              
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImport} 
                accept=".json" 
                className="hidden" 
              />
              <Button 
                onClick={() => fileInputRef.current?.click()} 
                variant="outline" 
                className="font-bold"
              >
                Import Data
              </Button>
            </div>
          </section>

          {/* DEVELOPER TOOLS (Granular Wipe) */}
          <section className="rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/30 p-6 space-y-6">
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
