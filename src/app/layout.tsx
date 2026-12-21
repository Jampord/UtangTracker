import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Kalam } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/theme-provider';
import { OfflineBanner } from '@/components/offline-banner';
import { Toaster } from '@/components/ui/sonner';
import { OfflineProvider } from '@/lib/offline/offline-context';

const hanken = Hanken_Grotesk({ variable: '--font-hanken', subsets: ['latin'] });
const kalam = Kalam({ variable: '--font-kalam', subsets: ['latin'], weight: '700' });

export const metadata: Metadata = {
  applicationName: 'May Utang Ako?',
  title: { template: '%s | May Utang Ako?', default: 'May Utang Ako?' },
  description: 'Do I owe you? Track utang with your friends.',
  openGraph: {
    title: 'May Utang Ako?',
    description: 'Do I owe you? Track utang with your friends.',
    siteName: 'May Utang Ako?',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F7F9' },
    { media: '(prefers-color-scheme: dark)', color: '#141A24' },
  ],
  viewportFit: 'cover',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${hanken.variable} ${kalam.variable} h-full`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <OfflineProvider>
            <OfflineBanner />
            {children}
          </OfflineProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
