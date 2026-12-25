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
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carenlove.in';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f9f8fc',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${APP_NAME} — Free Random Stranger Calling & Private Voice Chat App`,
    template: `%s | ${APP_NAME}`,
  },
  description:
    'CareNlove is India’s 18+ private stranger calling app. Auto-match for free random voice calls or consent-based video talks in Malayalam, Tamil, Hindi, Telugu, Kannada, and English with zero phone number leaks.',
  keywords: [
    'CareNlove',
    'stranger calling app',
    'free random voice call',
    'Malayalam stranger call app',
    'anonymous voice chat app',
    'private audio and video call',
    'CareNlove Android app download',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: APP_NAME,
    title: `${APP_NAME} — Free Random Stranger Calling & Private Voice App`,
    description:
      'Instant random stranger voice and consent-video calling in Indian languages. Download the CareNlove Android app or try free online.',
    images: [
      {
        url: '/carenlove-icon.png',
        width: 512,
        height: 512,
        alt: `${APP_NAME} Logo`,
      },
    ],
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary',
    title: `${APP_NAME} — Free Stranger Calling & Private Voice App`,
    description:
      'Auto-match for free random stranger voice calls and consent-gated video chats in Malayalam & Indian languages.',
    images: ['/carenlove-icon.png'],
  },
  robots: {
    index: true,
    follow: true,
  },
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
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      </body>
    </html>
  );
}
