import type { Metadata } from 'next';
import { PreviewBar } from '@/features/online-booking/components/preview-bar';

export const metadata: Metadata = {
  title: 'Book an appointment',
  description: 'Ask for a nail appointment.',
  manifest: null,
  appleWebApp: null,
};

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PreviewBar />
      <main className="mx-auto min-h-dvh w-full max-w-lg px-4 py-8">{children}</main>
    </>
  );
}
