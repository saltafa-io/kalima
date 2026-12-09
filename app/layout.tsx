import type { Metadata } from 'next';
import { Noto_Sans_Arabic } from 'next/font/google';
import './globals.css';
import UserMenu from '@/components/auth/UserMenu';

const notoArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Kalima — Spoken Gulf & Omani Arabic for GCC Expats and Visitors',
  description:
    'Mobile-first spoken Gulf (Khaleeji) and Omani Arabic practice for GCC expats and visitors.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={notoArabic.variable}>
      <body className="relative antialiased">
        <UserMenu />
        <main>{children}</main>
      </body>
    </html>
  );
}