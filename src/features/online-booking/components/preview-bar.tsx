'use client';

import { useEffect, useState } from 'react';

/**
 * Shown when the nail tech opens her own booking page from Settings (/book/?preview#shop).
 * On the Home Screen the app has no tabs or back button, so without this she is stuck here.
 */
export function PreviewBar() {
  const [isPreview, setIsPreview] = useState(false);

  useEffect(() => {
    setIsPreview(new URLSearchParams(window.location.search).has('preview'));
  }, []);

  if (!isPreview) return null;

  return (
    <div className="sticky top-0 z-50 bg-neutral-900 pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex w-full max-w-lg flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <p className="text-base">This is what clients see.</p>
        {/* A full page load, so the diary opens afresh. */}
        <button
          type="button"
          onClick={() => window.location.assign('/settings/')}
          className="min-h-[2.75rem] rounded-xl bg-white px-4 text-base font-bold text-neutral-900"
        >
          Back to my app
        </button>
      </div>
    </div>
  );
}
