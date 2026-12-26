'use client';

import { useEffect, useState } from 'react';
import { isAppleTouchDevice, isInstalled } from '@/lib/utils/device';

/**
 * Safari can clear a website's data after seven days without a visit.
 * Apps on the Home Screen are exempt, so push people to install before they add clients.
 */
export function InstallNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(isAppleTouchDevice() && !isInstalled());
  }, []);

  if (!show) return null;

  return (
    <div role="alert" className="m-4 ml-20 phone:ml-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <strong>Install this before adding clients.</strong> Tap Share, then Add to Home Screen, and open it from
      there. Safari can delete a diary kept in a browser tab, and it won’t carry over to the installed app.
    </div>
  );
}
