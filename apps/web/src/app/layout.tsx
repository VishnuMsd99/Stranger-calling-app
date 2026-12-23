import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, DM_Sans, Noto_Sans_Malayalam } from 'next/font/google';
import Script from 'next/script';
import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm',
  weight: ['400', '500', '700'],
});

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['600', '700', '800'],
});

const malayalam = Noto_Sans_Malayalam({
  subsets: ['malayalam'],
  variable: '--font-malayalam',
  weight: ['400', '500', '600', '700'],
});

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f9f8fc',
};

export const metadata: Metadata = {
  title: `${APP_NAME} — Private Voice, Video & Conversations`,
  description:
    'Private voice, text, and consent-based video conversations in Malayalam & Indian languages. First 15 seconds free before per-second billing.',
  icons: {
    icon: '/carenlove-icon.png',
    apple: '/carenlove-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APP_NAME,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${bricolage.variable} ${malayalam.variable}`}>
      <body className="min-h-screen overflow-x-hidden antialiased selection:bg-[#6845d7]/20 selection:text-[#242035]">
        {children}
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      </body>
    </html>
  );
}
