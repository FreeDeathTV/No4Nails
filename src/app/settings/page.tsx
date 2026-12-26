'use client';

import { SettingsForm } from "@/features/settings/components/settings-form";
import { OnlineBookingSettings } from "@/features/online-booking/components/online-booking-settings";
import { BackupSection } from "@/features/settings/components/backup-section";
import { StartAgain } from "@/features/settings/components/start-again";
import { DeviceStatus } from "@/features/settings/components/device-status";

export default function SettingsPage() {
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

          <StartAgain />
        </div>
      </div>
    </div>
  );
}
