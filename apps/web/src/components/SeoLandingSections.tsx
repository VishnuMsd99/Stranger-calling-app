import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  EyeOff,
  Globe,
  Heart,
  Mic,
  Music,
  PhoneCall,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Sparkles,
  Video,
} from 'lucide-react';
import { BrandWordmark, WaveMarkLogo } from '@/components/AvatarArt';
import { BLOG_POSTS } from '@/lib/blogPosts';

const ANDROID_APP_URL =
  process.env.NEXT_PUBLIC_ANDROID_APP_URL ||
  'https://play.google.com/store/apps/details?id=com.webtooliner.webtooliner_mobile';

const LANGUAGES_LIST = [
  'Malayalam',
  'Tamil',
  'Hindi',
  'Telugu',
  'Kannada',
  'English',
  'Bengali',
  'Marathi',
  'Gujarati',
  'Punjabi',
  'Odia',
  'Urdu',
];

const VIBES = [
  { label: 'Chill Talk', desc: 'Lighthearted everyday conversation', bg: 'bg-[#f3eeff]', color: 'text-[#6d28d9]' },
  { label: 'Music & Films', desc: 'Share favorite songs and cinema', bg: 'bg-[#fff1f4]', color: 'text-[#f43f5e]' },
  { label: 'Late Night', desc: 'Calm friendly voice after dark', bg: 'bg-[#ecfdf5]', color: 'text-[#107758]' },
  { label: 'English Practice', desc: 'Speak fluently with zero pressure', bg: 'bg-[#fff9eb]', color: 'text-[#b45309]' },
];

const PUBLIC_PACKS = [
  { title: 'Welcome Offer', hearts: '300 Hearts', price: '₹19', tag: 'First recharge 2x' },
  { title: 'Starter Pack', hearts: '450 Hearts', price: '₹49', tag: 'Popular' },
  { title: 'Popular Pack', hearts: '900 Hearts', price: '₹99', tag: 'Value' },
  { title: 'Super Talker', hearts: '2,400 Hearts', price: '₹249', tag: '+150 Bonus' },
  { title: 'Royal Club', hearts: '5,000 Hearts', price: '₹499', tag: '+500 Bonus' },
];

const FAQS = [
  {
    q: 'Is random stranger voice calling free on CareNlove?',
    a: 'Yes! You get free stranger matching and a 15-second free intro preview on every call so you can check the vibe before any paid coins apply. Download the CareNlove Android app to enjoy free stranger calls anytime.',
  },
  {
    q: 'How does random auto-match protect my privacy?',
    a: 'CareNlove connects verified 18+ people automatically by language and mood using anonymous handles only. Your real phone number and personal details remain hidden at all times.',
  },
  {
    q: 'Are video calls hidden until both people agree?',
    a: 'Yes. Every session begins voice-first with zero camera frames sent. Live video activates only after mutual two-way consent.',
  },
  {
    q: 'Where can I download the CareNlove Android mobile app?',
    a: 'Tap Download Android App or Start Free Stranger Call anywhere on this page to open the CareNlove Android app download link.',
  },
];

export function SeoLandingSections() {
  return (
    <div className="mx-auto mt-6 max-w-6xl space-y-8 px-4 pb-24 sm:mt-10 sm:space-y-12 sm:px-6 sm:pb-16">
      {/* 3-Second Quick Start Ease Bar */}
      <section
        aria-label="Quick start steps"
        className="rounded-[24px] border border-[#e9e5f2] bg-gradient-to-r from-[#f3eeff]/70 via-white to-[#ecfdf5]/70 p-4 sm:rounded-[28px] sm:p-6"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-xs">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6d28d9] text-xs font-extrabold text-white">
              1
            </span>
            <div>
              <p className="text-xs font-extrabold text-[#161224]">Choose Language</p>
              <p className="text-[11px] text-[#6b657d]">Pick your comfort tongue above</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-xs">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#107758] text-xs font-extrabold text-white">
              2
            </span>
            <div>
              <p className="text-xs font-extrabold text-[#161224]">Tap Stranger Call</p>
              <p className="text-[11px] text-[#6b657d]">Instant 1-tap live pairing</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-xs">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f43f5e] text-xs font-extrabold text-white">
              3
            </span>
            <div>
              <p className="text-xs font-extrabold text-[#161224]">Talk Anonymously</p>
              <p className="text-[11px] text-[#6b657d]">Switch next or block anytime</p>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile App Showcase Section */}
      <section
        id="mobile-app"
        aria-labelledby="mobile-app-heading"
        className="rounded-[24px] border border-[#e9e5f2] bg-white p-5 shadow-sm sm:rounded-[28px] sm:p-10"
      >
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-8">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#f3eeff] px-3.5 py-1 text-xs font-bold text-[#6d28d9]">
              <Smartphone className="h-3.5 w-3.5" />
              CareNlove Android Mobile App
            </div>
            <h2
              id="mobile-app-heading"
              className="text-2xl font-extrabold tracking-tight text-[#161224] sm:text-3xl"
            >
              Take private stranger calling everywhere with the CareNlove mobile app
            </h2>
            <p className="text-sm leading-relaxed text-[#6b657d]">
              Built for smooth 1-on-1 audio and consent video talks on Android. Match effortlessly with people who
              speak your language and enjoy free stranger calling behind a private alias.
            </p>

            <ul className="grid grid-cols-1 gap-2.5 pt-1 text-xs font-semibold text-[#242035] sm:grid-cols-2">
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Free auto-match stranger voice calls
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Two-way video consent protection
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                22+ Indian languages and English
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Instant 1-tap report and block safety
              </li>
            </ul>

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <a
                href={ANDROID_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#161224] px-5 py-3 text-xs font-bold text-white hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                Download CareNlove Android App
              </a>
              <a
                href="#stranger-call"
                className="btn-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-5 py-3 text-xs font-bold text-[#6d28d9] hover:bg-[#f3eeff]"
              >
                <Shuffle className="h-4 w-4" />
                Try Stranger Calling Now
              </a>
            </div>
          </div>

          {/* Mobile App Visual Spec Card */}
          <div className="lg:col-span-5">
            <div className="hero-banner rounded-[24px] p-5 text-white sm:p-6">
              <div className="flex items-center justify-between text-xs font-bold text-[#efeaff]">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#25bb88]" />
                  Android 10+ Ready
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5">18+ Verified</span>
              </div>
              <div className="mt-5 flex items-center gap-3">
                <WaveMarkLogo size={48} />
                <div>
                  <p className="text-lg font-extrabold tracking-tight text-white">CareNlove Mobile</p>
                  <p className="text-xs text-[#efeaff]">Anonymous Voice and Consent Video</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5 text-left">
                <div className="rounded-2xl bg-white/12 p-3">
                  <Mic className="h-4 w-4 text-[#8ff0c9]" />
                  <p className="mt-1.5 text-xs font-bold text-white">HD LiveKit Audio</p>
                  <p className="mt-0.5 text-[11px] text-[#efeaff]">Crystal-clear voice even on 4G</p>
                </div>
                <div className="rounded-2xl bg-white/12 p-3">
                  <Video className="h-4 w-4 text-[#ffc359]" />
                  <p className="mt-1.5 text-xs font-bold text-white">Zero Camera Leak</p>
                  <p className="mt-0.5 text-[11px] text-[#efeaff]">Camera opens only on mutual yes</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pick Your Conversation Mood Strip */}
      <section aria-labelledby="vibes-heading" className="space-y-4">
        <div className="space-y-1">
          <h2 id="vibes-heading" className="text-xl font-extrabold tracking-tight text-[#161224] sm:text-2xl">
            Pick a mood and talk effortlessly
          </h2>
          <p className="text-xs text-[#6b657d] sm:text-sm">
            Whether you want light banter or late-night calm conversation
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {VIBES.map((vibe, idx) => (
            <div key={vibe.label} className="rounded-[22px] border border-[#e9e5f2] bg-white p-4 shadow-xs">
              <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${vibe.bg} ${vibe.color}`}>
                {idx === 0 ? (
                  <Sparkles className="h-4 w-4" />
                ) : idx === 1 ? (
                  <Music className="h-4 w-4" />
                ) : idx === 2 ? (
                  <Heart className="h-4 w-4" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
              </div>
              <p className="mt-3 text-sm font-extrabold text-[#161224]">{vibe.label}</p>
              <p className="mt-1 text-[11px] leading-snug text-[#6b657d]">{vibe.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How Random Stranger Calling Works */}
      <section aria-labelledby="how-it-works-heading" className="space-y-4">
        <div className="max-w-2xl space-y-1">
          <h2 id="how-it-works-heading" className="text-xl font-extrabold tracking-tight text-[#161224] sm:text-3xl">
            How random stranger calling works on CareNlove
          </h2>
          <p className="text-xs text-[#6b657d] sm:text-sm">
            Designed for spontaneous respectful conversations without exposing personal identities
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f3eeff] text-[#6d28d9]">
              <Globe className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Pick your language</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Select your preferred Indian language or English and pick Audio Call or Consent Video.
            </p>
          </article>

          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ecfdf5] text-[#10b981]">
              <PhoneCall className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Auto-connect in seconds</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Our live queue pairs you automatically with an available speaker so you can start talking free for 15s.
            </p>
          </article>

          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff1f4] text-[#f43f5e]">
              <EyeOff className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Stay private always</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Only your alias is visible. Skip to the next person anytime or report abuse in one tap.
            </p>
          </article>
        </div>
      </section>

      {/* Supported Indian Languages */}
      <section
        aria-labelledby="languages-heading"
        className="rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:rounded-[28px] sm:p-8"
      >
        <h2 id="languages-heading" className="text-lg font-extrabold text-[#161224] sm:text-xl">
          Talk across 22+ Indian languages
        </h2>
        <p className="mt-1 text-xs text-[#6b657d]">
          Find friendly listeners and spontaneous voice conversations in your mother tongue
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {LANGUAGES_LIST.map((lang) => (
            <span
              key={lang}
              className="rounded-full border border-[#e9e5f2] bg-[#f9f8fc] px-3.5 py-1.5 text-xs font-bold text-[#242035]"
            >
              {lang}
            </span>
          ))}
        </div>
      </section>

      {/* Transparent INR Pricing Section (for users & payment verification) */}
      <section
        id="pricing"
        aria-labelledby="pricing-heading"
        className="rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:rounded-[28px] sm:p-8"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 id="pricing-heading" className="text-lg font-extrabold text-[#161224] sm:text-xl">
              Heart Recharge Packs (INR · Inclusive of 18% GST)
            </h2>
            <p className="text-xs text-[#6b657d]">
              Instant digital delivery to your CareNlove wallet for 1-on-1 voice &amp; consent video calls
            </p>
          </div>
          <Link href="/refund-policy" className="text-xs font-bold text-[#6d28d9] hover:underline">
            View Refund Policy
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {PUBLIC_PACKS.map((pack) => (
            <div
              key={pack.title}
              className="rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] p-4"
            >
              <p className="text-[11px] font-bold text-[#6d28d9]">{pack.tag}</p>
              <p className="mt-1 text-sm font-extrabold text-[#161224]">{pack.title}</p>
              <p className="mt-0.5 text-xs font-semibold text-[#6b657d]">{pack.hearts}</p>
              <p className="mt-2 text-lg font-extrabold text-[#161224]">{pack.price}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SEO Blog Highlights */}
      <section aria-labelledby="blog-guides-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 id="blog-guides-heading" className="text-xl font-extrabold tracking-tight text-[#161224] sm:text-2xl">
              Stranger calling guides &amp; voice chat tips
            </h2>
            <p className="text-xs text-[#6b657d] sm:text-sm">
              Learn how free random voice calls, consent video, and caller privacy work online
            </p>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:underline"
          >
            Read all guides
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {BLOG_POSTS.slice(0, 3).map((post) => (
            <article
              key={post.slug}
              className="card-interactive flex flex-col justify-between rounded-[24px] border border-[#e9e5f2] bg-white p-5 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="rounded-full bg-[#f3eeff] px-2.5 py-0.5 text-[#6d28d9]">{post.category}</span>
                  <span className="text-[#6b657d]">{post.readTime}</span>
                </div>
                <h3 className="text-sm font-extrabold leading-snug text-[#161224] sm:text-base">
                  <Link href={`/blog/${post.slug}`} className="hover:text-[#6d28d9]">
                    {post.title}
                  </Link>
                </h3>
                <p className="text-xs leading-relaxed text-[#6b657d]">{post.excerpt}</p>
              </div>
              <Link
                href={`/blog/${post.slug}`}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:underline"
              >
                Read article
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* Safety & FAQ */}
      <section id="safety" aria-labelledby="faq-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[24px] border border-[#e9e5f2] bg-[#ecfdf5]/60 p-5 sm:rounded-[28px] sm:p-8 lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#107758]">
            <ShieldCheck className="h-4 w-4" />
            18+ Safety and Zero CSAE Policy
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-[#161224]">Built for safe respectful conversations</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#4b5563]">
            CareNlove strictly enforces 18+ eligibility. In-call chat blocks personal mobile numbers and UPI sharing
            automatically.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
            <Link href="/privacy" className="rounded-full bg-white px-3.5 py-2 text-[#161224] hover:text-[#6d28d9]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="rounded-full bg-white px-3.5 py-2 text-[#161224] hover:text-[#6d28d9]">
              Terms of Use
            </Link>
            <Link href="/child-safety" className="rounded-full bg-white px-3.5 py-2 text-[#161224] hover:text-[#6d28d9]">
              Child Safety
            </Link>
            <Link
              href="/delete-account"
              className="rounded-full bg-white px-3.5 py-2 text-[#161224] hover:text-[#6d28d9]"
            >
              Delete Account
            </Link>
          </div>
        </div>

        <div className="rounded-[24px] border border-[#e9e5f2] bg-white p-5 sm:rounded-[28px] sm:p-8 lg:col-span-7">
          <h2 id="faq-heading" className="text-xl font-extrabold text-[#161224]">
            Frequently Asked Questions
          </h2>
          <div className="mt-4 divide-y divide-[#e9e5f2]">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-[#161224]">
                  <span>{item.q}</span>
                  <span className="shrink-0 text-xs font-extrabold text-[#6d28d9] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-[#6b657d]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Semantic SEO Footer */}
      <footer className="flex flex-col items-center justify-between gap-4 border-t border-[#e9e5f2] pt-6 text-xs text-[#6b657d] sm:flex-row">
        <div className="flex flex-wrap items-center justify-center gap-2 font-bold text-[#161224] sm:justify-start">
          <WaveMarkLogo size={26} />
          <BrandWordmark appName="CareNlove" />
          <span className="font-normal text-[#6b657d]">· CYBERRIED STORE (OPC) PRIVATE LIMITED</span>
        </div>
        <nav aria-label="Footer links" className="flex flex-wrap items-center justify-center gap-4 font-semibold">
          <Link href="/blog" className="hover:text-[#161224]">
            Blog
          </Link>
          <Link href="/refund-policy" className="hover:text-[#161224]">
            Refund Policy
          </Link>
          <Link href="/contact" className="hover:text-[#161224]">
            Contact Us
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
          <Link href="/delete-account" className="hover:text-[#161224]">
            Delete Account
          </Link>
          <Link href="/admin" className="hover:text-[#161224]">
            Staff Desk
          </Link>
        </nav>
      </footer>
    </div>
  );
}
