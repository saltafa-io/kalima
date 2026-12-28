import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Arabic, Plus_Jakarta_Sans } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { TabShellProvider, TabShellViewport } from '@/components/tabs/TabShellContext';
import UserMenu from '@/components/auth/UserMenu';
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans-ui',
  display: 'swap',
});

const notoArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://kalima-five.vercel.app'
  ),
  title: 'Kalima — Spoken Gulf & Omani Arabic for GCC Expats and Visitors',
  description:
    'Mobile-first spoken Gulf (Khaleeji) and Omani Arabic practice for GCC expats and visitors.',
  applicationName: 'Kalima',
  openGraph: {
    type: 'website',
    siteName: 'Kalima',
    title: 'Kalima — Speak Gulf & Omani Arabic with confidence',
    description:
      'Real taxi, café, clinic, and office Arabic for expats and visitors across the Gulf & Oman.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kalima — Speak Gulf & Omani Arabic with confidence',
    description:
      'Real taxi, café, clinic, and office Arabic for expats and visitors across the Gulf & Oman.',
  },
  appleWebApp: {
    capable: true,
    title: 'Kalima',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f5132',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('kalima.theme');var ok=t==='editorial'||t==='studio'||t==='utility';var id=ok?t:'editorial';var r=document.documentElement;r.dataset.theme=id;r.style.colorScheme=id==='studio'?'dark':'light';}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="editorial"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${notoArabic.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="relative antialiased bg-[var(--bg-canvas)] text-[var(--ink-primary)] overflow-x-hidden">
        <ThemeProvider>
          <TabShellProvider>
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[var(--accent-primary)] focus:text-[var(--accent-primary-ink)]"
            >
              Skip to main content
            </a>
            <UserMenu />
            <ServiceWorkerRegister />
            <main id="main-content">
              <TabShellViewport>{children}</TabShellViewport>
            </main>
            {process.env.NEXT_PUBLIC_AI_MODE !== 'mock' && <Analytics />}
          </TabShellProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
