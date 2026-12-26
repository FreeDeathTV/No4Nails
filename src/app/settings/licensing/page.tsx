'use client';

import { ShieldCheck } from 'lucide-react';
import { useLicensingStore } from '@/stores/licensing-store';

export default function LicensingPage() {
  const { isActivated, deviceId, activationKey, activate } = useLicensingStore();

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6 bg-neutral-50 min-h-screen">
      <div className="max-w-3xl mx-auto w-full space-y-10 phone:space-y-6">

        {/* HEADER */}
        <header className="flex flex-col items-center text-center gap-3 py-4">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none flex items-center gap-2">
            <ShieldCheck className="text-rose-400" size={32} />
            Licensing <span className="text-rose-400">.</span>
          </h1>

          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            Activation & Device Identity
          </p>
        </header>

        {/* STATUS CARD */}
        <section className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 space-y-4">
          <h2 className="font-black uppercase italic tracking-tight text-neutral-800">
            Licence Status
          </h2>

          <div className="flex items-center justify-between">
            <p className="text-sm text-neutral-600">
              Current device activation state
            </p>

            <span
              className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide ${
                isActivated
                  ? 'bg-emerald-200 text-emerald-700'
                  : 'bg-neutral-200 text-neutral-600'
              }`}
            >
              {isActivated ? 'Activated' : 'Not Activated'}
            </span>
          </div>

          <div className="pt-4 border-t border-neutral-100">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-1">
              Device ID
            </p>
            <p className="font-mono text-neutral-700 text-sm break-all">
              {deviceId}
            </p>
          </div>
        </section>

        {/* ACTIVATION FORM */}
        {!isActivated && (
          <section className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 space-y-4">
            <h2 className="font-black uppercase italic tracking-tight text-neutral-800">
              Activate Your Licence
            </h2>

            <p className="text-sm text-neutral-500">
              Enter your activation key to unlock full access to The Nail Room at No4 system.
            </p>

            <input
              type="text"
              placeholder="Enter activation key..."
              value={activationKey}
              onChange={(e) => activate(e.target.value, false)}
              className="w-full px-4 py-3 rounded-xl border border-neutral-200 bg-neutral-50 focus:ring-2 focus:ring-rose-400/20 outline-none transition-all"
            />

            <button
              onClick={() => activate(activationKey, true)}
              className="w-full bg-neutral-900 text-white py-3 rounded-2xl font-black uppercase italic tracking-tighter hover:bg-rose-500 transition-all shadow-xl shadow-neutral-200 active:scale-95"
            >
              Activate Licence
            </button>
          </section>
        )}

        {/* SUCCESS MESSAGE */}
        {isActivated && (
          <section className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 text-center space-y-3">
            <p className="text-neutral-700 font-medium">
              This device is fully activated and licensed.
            </p>
            <p className="text-xs text-neutral-400">
              Thank you for supporting The Nail Room at No4.
            </p>
          </section>
        )}

      </div>
    </div>
  );
}
