import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Script from 'next/script';
import { Download, Shuffle } from 'lucide-react';
import { BrandWordmark, WaveMarkLogo } from '@/components/AvatarArt';
import BlogIndexClient from '@/components/BlogIndexClient';
import { BLOG_POSTS } from '@/lib/blogPosts';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carenlove.in';
const ANDROID_APP_URL =
  process.env.NEXT_PUBLIC_ANDROID_APP_URL ||
  'https://play.google.com/store/apps/details?id=com.webtooliner.webtooliner_mobile';

export const metadata: Metadata = {
  title: `Stranger Calling Blog & Online Voice Chat Guides | ${APP_NAME}`,
  description:
    'Read practical guides on stranger calling apps, free random online voice calls, two-way video consent, regional Indian language chats, and caller privacy on CareNlove.',
  keywords: [
    'stranger calling app',
    'stranger calling online',
    'stranger voice call online free',
    'stranger calling video call',
    'online calling apps',
    'voice chat online free with strangers',
    'CareNlove blog',
  ],
  alternates: {
    canonical: '/blog',
  },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/blog`,
    siteName: APP_NAME,
    title: `Stranger Calling Guides & Safety Blog | ${APP_NAME}`,
    description:
      'Guides on free stranger voice calls, consent-first video conversations, and safe online calling apps in India.',
    images: [{ url: '/carenlove-icon.png', width: 512, height: 512, alt: `${APP_NAME} Logo` }],
  },
};

const blogJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Blog',
  name: `${APP_NAME} Stranger Calling Blog`,
  url: `${SITE_URL}/blog`,
  description:
    'Guides on private stranger calling online, free voice chat, consent video calls, and online calling apps.',
  publisher: {
    '@type': 'Organization',
    name: APP_NAME,
    url: SITE_URL,
  },
  blogPost: BLOG_POSTS.map((post) => ({
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.metaDescription,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    url: `${SITE_URL}/blog/${post.slug}`,
  })),
};

export default function BlogIndexPage() {
  return (
    <div className="min-h-screen">
      <Script
        id="carenlove-blog-jsonld"
        type="application/ld+json"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogJsonLd) }}
      />

      <header className="sticky top-0 z-30 border-b border-[#e9e5f2]/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#161224]">
            <WaveMarkLogo size={34} />
            <BrandWordmark appName={APP_NAME} />
          </Link>
          <nav aria-label="Blog navigation" className="flex items-center gap-2 text-xs font-bold">
            <Link href="/" className="rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224]">
              Home
            </Link>
            <Link href="/#stranger-call" className="hidden rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224] sm:inline-block">
              Stranger Call
            </Link>
            <Link
              href="/blog"
              className="rounded-full bg-[#f3eeff] px-3.5 py-2 text-[#6d28d9]"
              aria-current="page"
            >
              Blog
            </Link>
            <a
              href={ANDROID_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[#161224] px-3.5 py-2 text-white hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              Get App
            </a>
          </nav>
        </div>
      </header>

      <main className="animate-page-enter mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        <section className="max-w-3xl space-y-4">
          <nav aria-label="Breadcrumb" className="text-xs font-semibold text-[#6b657d]">
            <Link href="/" className="hover:text-[#161224]">
              Home
            </Link>
            <span className="mx-2">/</span>
            <span className="text-[#161224]">Blog</span>
          </nav>
          <h1 className="font-brand text-3xl font-extrabold tracking-tight text-[#161224] sm:text-5xl">
            Stranger calling guides, voice chat tips, and safety notes
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-[#6b657d] sm:text-base">
            Explore how private online calling apps work, why voice-first pairing beats instant webcam feeds, and how
            18+ adults enjoy free random stranger calls across Indian languages.
          </p>
        </section>

        <BlogIndexClient posts={BLOG_POSTS} />

        {/* Bottom Conversion Banner */}
        <section className="hero-banner rounded-[26px] p-6 text-white sm:rounded-[30px] sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <h2 className="font-brand text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Ready to try a private stranger voice call?
              </h2>
              <p className="text-xs leading-relaxed text-[#efeaff] sm:text-sm">
                Pick Malayalam, Tamil, Hindi, Telugu, Kannada, or English and connect with zero mobile number leaks.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Link
                href="/#stranger-call"
                className="btn-press inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs font-extrabold text-[#161224] hover:bg-[#f3eeff]"
              >
                <Shuffle className="h-4 w-4 text-[#6d28d9]" />
                Start Free Stranger Call
              </Link>
              <a
                href={ANDROID_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-bold text-white hover:bg-white/20"
              >
                <Download className="h-4 w-4" />
                Download Android App
              </a>
            </div>
          </div>
        </section>

        <footer className="flex flex-col items-center justify-between gap-4 border-t border-[#e9e5f2] pt-6 text-xs text-[#6b657d] sm:flex-row">
          <div className="flex items-center gap-2 font-bold text-[#161224]">
            <WaveMarkLogo size={26} />
            <BrandWordmark appName={APP_NAME} />
            <span className="font-normal text-[#6b657d]">18+ Private Stranger Calling</span>
          </div>
          <nav aria-label="Footer links" className="flex flex-wrap items-center justify-center gap-4 font-semibold">
            <Link href="/" className="hover:text-[#161224]">
              Home
            </Link>
            <Link href="/privacy" className="hover:text-[#161224]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#161224]">
              Terms
            </Link>
            <Link href="/child-safety" className="hover:text-[#161224]">
              Child Safety
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
