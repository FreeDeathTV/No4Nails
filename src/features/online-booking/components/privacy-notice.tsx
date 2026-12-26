import type { PublicMenu } from '@/features/online-booking/utils/postbox-client';

/** What happens to a client's details. Keep in step with postbox/postbox.ts, which decides what is stored and when it goes. */
export function PrivacyNotice({ menu }: { menu: PublicMenu }) {
  return (
    <details className="mt-4 rounded-2xl border border-neutral-300 bg-white text-base text-neutral-900">
      <summary className="min-h-[3rem] cursor-pointer px-4 py-3 font-bold">Your details and privacy</summary>
      <div className="space-y-3 border-t border-neutral-200 p-4">
        <p>
          <strong>Who is responsible:</strong> {menu.name}.{menu.contact && ` Contact: ${menu.contact}.`}
        </p>
        <p>
          <strong>What is used:</strong> your name, mobile number, any message, and the treatments and time you choose. They
          are used to answer your request, run your appointment and contact you about it.
        </p>
        <p>
          <strong>Who can see it:</strong> your name, number and message are locked on your phone before they are sent, and
          only your nail tech’s device can open them. The No4Nails booking service passes the request on and can see only the
          treatment, time and answer. It runs on Cloudflare, with its database in the EU.
        </p>
        <p>
          <strong>How long it is kept:</strong> the booking service deletes your request about a week after the appointment
          date. Your nail tech keeps your details on their own device as part of their client records.
        </p>
        <p>
          <strong>Preventing misuse:</strong> a scrambled code made from your internet address is kept with the request, so one
          person can’t flood the page. It isn’t used for anything else, and there are no adverts or tracking.
        </p>
        <p>
          <strong>Your rights:</strong> you can ask {menu.name} to see, correct or delete your details. If you’re in the UK and
          unhappy with how they’re handled, you can complain to the Information Commissioner’s Office at ico.org.uk.
        </p>
      </div>
    </details>
  );
}
