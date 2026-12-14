import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Malayalam, Plus_Jakarta_Sans } from 'next/font/google';
import Script from 'next/script';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700'],
});

const malayalam = Noto_Sans_Malayalam({
  subsets: ['malayalam'],
  variable: '--font-malayalam',
  weight: ['400', '500', '600', '700'],
});

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0a080f',
};

export const metadata: Metadata = {
  title: `${APP_NAME} — Anonymous Voice & Video Friend Discovery`,
  description:
    'Connect safely with strangers across Malayalam and Indian languages via anonymous audio, Blur-to-Reveal video, and real-time chat.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: APP_NAME,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${malayalam.variable}`}>
      <body className="min-h-screen antialiased selection:bg-[#ff6b4a]/30 selection:text-white">
        {children}
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      </body>
    </html>
  );
}
