'use client';

import { useMemo, useState } from 'react';
import { TimePicker } from '@/features/online-booking/components/time-picker';
import { postbox, PostboxError, type PublicMenu } from '@/features/online-booking/utils/postbox-client';
import { hash, randomCode, seal } from '@/features/online-booking/utils/seal';
import { clock, explain, pounds } from '@/features/online-booking/utils/show';
import { internationalNumber } from '@/features/bookings/utils/client-message';

const field = 'mt-1 w-full rounded-xl border border-neutral-400 bg-white p-3 text-base text-neutral-900';

interface BookVisitProps {
  shop: string;
  menu: PublicMenu;
  reloadMenu: () => Promise<void>;
}

export function BookVisit({ shop, menu, reloadMenu }: BookVisitProps) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [start, setStart] = useState<Date | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const show = useMemo(() => clock(menu.timezone), [menu.timezone]);
  const treatments = menu.treatments.filter((t) => chosen.includes(t.id));
  const minutes = treatments.reduce((sum, t) => sum + t.minutes, 0);
  const total = treatments.reduce((sum, t) => sum + t.pence, 0);
  const categories = Array.from(new Set(menu.treatments.map((t) => t.category)));

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!start || isSending) return;
    if (!internationalNumber(phone)) return setProblem('Please check your phone number, so your nail tech can reach you.');
    setIsSending(true);
    setProblem(null);
    const id = randomCode();
    const secret = randomCode();
    try {
      await postbox.ask(shop, {
        id,
        linkHash: await hash(secret),
        treatments: treatments.map((t) => t.id),
        start: start.toISOString(),
        sealed: await seal({ name: name.trim(), phone: phone.trim(), message: message.trim() }, menu.publicKey),
      });
      window.location.hash = `${shop}/${id}/${secret}`;
      window.scrollTo(0, 0);
    } catch (error) {
      const code = error instanceof PostboxError ? error.code : 'failed';
      setProblem(explain(code));
      if (code === 'time_gone' || code === 'treatment_gone') {
        setStart(null);
        await reloadMenu();
      }
      setIsSending(false);
    }
  };

  return (
    <form onSubmit={handleSend} className="space-y-8">
      <fieldset>
        <legend className="mb-3 text-xl font-black text-neutral-900">1. What would you like?</legend>
        <div className="space-y-2">
          {categories.map((category) => {
            const items = menu.treatments.filter((t) => t.category === category);
            const count = items.filter((t) => chosen.includes(t.id)).length;
            return (
              <details key={category} className="rounded-2xl border border-neutral-300 bg-white">
                <summary className="min-h-[3.25rem] cursor-pointer px-4 py-3.5 text-base font-bold text-neutral-900">
                  {category}
                  {count > 0 && <span className="ml-2 rounded-full bg-neutral-900 px-2 py-0.5 text-sm text-white">{count} chosen</span>}
                </summary>
                <div className="border-t border-neutral-200 px-4">
                  {items.map((t) => (
                    <label key={t.id} className="flex min-h-[3.5rem] cursor-pointer items-center gap-3 py-2 text-base text-neutral-900">
                      <input
                        type="checkbox"
                        checked={chosen.includes(t.id)}
                        onChange={(e) => {
                          setChosen(e.target.checked ? [...chosen, t.id] : chosen.filter((id) => id !== t.id));
                          setStart(null); // a different length may not fit the same time
                        }}
                        className="h-6 w-6 shrink-0"
                      />
                      <span className="flex-1">
                        <span className="font-bold">{t.name}</span>
                        <span className="block text-sm text-neutral-700">{t.minutes} minutes</span>
                      </span>
                      <span className="font-bold">{pounds(t.pence)}</span>
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </fieldset>

      {treatments.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-black text-neutral-900">2. When?</h2>
          <TimePicker menu={menu} minutes={minutes} value={start} onChange={setStart} />
        </section>
      )}

      {start && (
        <section className="space-y-4">
          <h2 className="text-xl font-black text-neutral-900">3. Your details</h2>
          <label className="block text-base font-bold text-neutral-900">
            Name
            <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <label className="block text-base font-bold text-neutral-900">
            Mobile number
            <input required type="tel" maxLength={30} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
          </label>
          <label className="block text-base font-bold text-neutral-900">
            Anything to add? (optional)
            <textarea maxLength={400} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
          </label>

          <div className="rounded-2xl bg-neutral-100 p-4 text-base text-neutral-900">
            <p className="font-bold">
              {show.day(start)} at {show.time(start)}
            </p>
            <p>{treatments.map((t) => t.name).join(', ')}</p>
            <p>
              {minutes} minutes, {pounds(total)}
            </p>
          </div>
          <button
            type="submit"
            disabled={isSending}
            className="min-h-[3.5rem] w-full rounded-2xl bg-neutral-900 text-lg font-bold text-white disabled:opacity-60"
          >
            {isSending ? 'Sending…' : 'Ask for this time'}
          </button>
          <p className="text-sm text-neutral-700">
            This is a request. It’s booked once your nail tech accepts. Your name, number and message are locked so only
            your nail tech can read them.
          </p>
        </section>
      )}

      {problem && (
        <p role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-4 text-base font-bold text-red-800">
          {problem}
        </p>
      )}
    </form>
  );
}
