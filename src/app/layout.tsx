import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/layout/app-shell';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'The Nail Room',
  description: 'Appointment diary for nail technicians. Your data stays on your device.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Nail Room', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  robots: { index: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="antialiased bg-neutral-50 text-neutral-900 overflow-x-hidden">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
