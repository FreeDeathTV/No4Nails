'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookVisit } from '@/features/online-booking/components/book-visit';
import { PrivacyNotice } from '@/features/online-booking/components/privacy-notice';
import { VisitStatus } from '@/features/online-booking/components/visit-status';
import { postbox, PostboxError, POSTBOX_URL, type PublicMenu } from '@/features/online-booking/utils/postbox-client';
import { shopIdFor } from '@/features/online-booking/utils/seal';

/**
 * The client's side of online booking (ADR-029).
 * Address: /book/#shop, or /book/#shop/request/secret once they have asked for a time.
 * Everything private is after the #, which browsers never send to the website.
 */
export default function BookPage() {
  const [address, setAddress] = useState<string[] | null>(null);
  const [menu, setMenu] = useState<PublicMenu | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setAddress(window.location.hash.slice(1).split('/').filter(Boolean));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const shop = address?.[0];

  const loadMenu = useCallback(async () => {
    if (address === null) return;
    if (!POSTBOX_URL || !shop) return setProblem('not_found');
    try {
      const page = await postbox.getPage(shop);
      // If the key doesn't match the address, someone else could read what is typed here.
      if ((await shopIdFor(page.publicKey)) !== shop) return setProblem('unsafe');
      setMenu(page);
      setProblem(null);
    } catch (error) {
      setProblem(error instanceof PostboxError ? error.code : 'failed');
    }
  }, [address, shop]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  if (menu && shop && address) {
    const [, id, secret] = address;
    return (
      <>
        <h1 className="mb-6 text-3xl font-black tracking-tight text-neutral-900">{menu.name}</h1>
        {id && secret ? (
          <VisitStatus key={id} shop={shop} id={id} secret={secret} menu={menu} reloadMenu={loadMenu} />
        ) : (
          <BookVisit shop={shop} menu={menu} reloadMenu={loadMenu} />
        )}
        {menu.contact && <p className="mt-10 text-base text-neutral-900">Questions? Contact {menu.name}: <strong>{menu.contact}</strong></p>}
        <PrivacyNotice menu={menu} />
      </>
    );
  }

  if (!problem) return <p role="status" className="py-20 text-center text-base text-neutral-700">Loading…</p>;

  const text: Record<string, string> = {
    not_found: 'This booking page isn’t open. Please contact your nail tech directly.',
    unsafe: 'This page didn’t pass its safety check, so please don’t use it. Contact your nail tech directly.',
    offline: 'We couldn’t connect. Check your internet and try again.',
  };
  return (
    <div role="alert" className="space-y-4 py-20 text-center">
      <p className="text-base text-neutral-900">{text[problem] ?? 'Something went wrong. Please try again.'}</p>
      {!['not_found', 'unsafe'].includes(problem) && (
        <button type="button" onClick={loadMenu} className="min-h-[3rem] rounded-2xl bg-neutral-900 px-6 text-base font-bold text-white">
          Try again
        </button>
      )}
    </div>
  );
}
