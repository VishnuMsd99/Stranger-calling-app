import React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  EyeOff,
  Globe,
  Mic,
  PhoneCall,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Video,
} from 'lucide-react';
import { BrandWordmark, WaveMarkLogo } from '@/components/AvatarArt';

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

const FAQS = [
  {
    q: 'Is random stranger voice calling free on CareNlove?',
    a: 'Yes! You get free stranger matching and a 15-second free intro preview on every call so you can check the vibe before paid per-second coins apply. Download the CareNlove Android app to start free calls anytime.',
  },
  {
    q: 'How does Omegle-style auto-match work without risking my privacy?',
    a: 'CareNlove connects two verified 18+ people automatically by language and mood using anonymous handles only. Your real phone number, full name, and UPI details are never shared with callers.',
  },
  {
    q: 'Are video calls blurred or hidden until I agree?',
    a: 'Yes. Every call starts voice-first with zero camera frames transmitted. Video switches on only when both participants explicitly accept consent.',
  },
  {
    q: 'Where can I download the CareNlove Android mobile app?',
    a: 'Tap any Download Android App or Start Stranger Call button on this page to open the official CareNlove Android app link, or verify your number with OTP right here on the web.',
  },
];

export function SeoLandingSections() {
  return (
    <div className="mx-auto mt-10 max-w-6xl space-y-12 px-4 pb-16 sm:px-6">
      {/* Mobile App Showcase Section */}
      <section
        id="mobile-app"
        aria-labelledby="mobile-app-heading"
        className="rounded-[28px] border border-[#e9e5f2] bg-white p-6 shadow-sm sm:p-10"
      >
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#f3eeff] px-3.5 py-1 text-xs font-bold text-[#6d28d9]">
              <Smartphone className="h-3.5 w-3.5" />
              CareNlove Android Mobile App · Free Download
            </div>
            <h2
              id="mobile-app-heading"
              className="text-2xl font-extrabold tracking-tight text-[#161224] sm:text-3xl"
            >
              Take private stranger calling everywhere with the CareNlove mobile app
            </h2>
            <p className="text-sm leading-relaxed text-[#6b657d]">
              Built for fast 1-on-1 audio and consent-gated video talks on Android. Match automatically with real
              people who speak your language, enjoy free stranger calling previews, and stay 100% anonymous behind a
              custom alias.
            </p>

            <ul className="grid grid-cols-1 gap-2.5 pt-1 text-xs font-semibold text-[#242035] sm:grid-cols-2">
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Free auto-match stranger voice calls
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Two-way video consent protection
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                22+ Indian languages &amp; English
              </li>
              <li className="flex items-center gap-2 rounded-2xl bg-[#f9f8fc] px-3.5 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />
                Instant 1-tap report &amp; block controls
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={ANDROID_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press inline-flex items-center gap-2 rounded-2xl bg-[#161224] px-5 py-3 text-xs font-bold text-white hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                Download CareNlove Android App
              </a>
              <a
                href="#stranger-call"
                className="btn-press inline-flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-5 py-3 text-xs font-bold text-[#6d28d9] hover:bg-[#f3eeff]"
              >
                <Shuffle className="h-4 w-4" />
                Try Stranger Calling Now
              </a>
            </div>
          </div>

          {/* Mobile App Visual Spec Card */}
          <div className="lg:col-span-5">
            <div className="hero-banner rounded-[24px] p-6 text-white">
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
                  <p className="text-xs text-[#efeaff]">Voice · Consent Video · Anonymous Chat</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5 text-left">
                <div className="rounded-2xl bg-white/12 p-3">
                  <Mic className="h-4 w-4 text-[#8ff0c9]" />
                  <p className="mt-1.5 text-xs font-bold text-white">HD LiveKit Audio</p>
                  <p className="mt-0.5 text-[11px] text-[#efeaff]">Low-latency WebRTC voice even on 4G.</p>
                </div>
                <div className="rounded-2xl bg-white/12 p-3">
                  <Video className="h-4 w-4 text-[#ffc359]" />
                  <p className="mt-1.5 text-xs font-bold text-white">Zero Camera Leak</p>
                  <p className="mt-0.5 text-[11px] text-[#efeaff]">Camera unlocks only on mutual yes.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How Omegle-Style Random Stranger Calling Works */}
      <section aria-labelledby="how-it-works-heading" className="space-y-5">
        <div className="max-w-2xl space-y-1.5">
          <h2 id="how-it-works-heading" className="text-2xl font-extrabold tracking-tight text-[#161224] sm:text-3xl">
            How Omegle-style stranger calling works on CareNlove
          </h2>
          <p className="text-sm text-[#6b657d]">
            Designed for spontaneous, respectful conversations without exposing personal identities.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f3eeff] text-[#6d28d9]">
              <Globe className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Pick your language &amp; mode</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Choose Malayalam, Tamil, Hindi, Telugu, Kannada, or English and tap Voice or Consent Video matching.
            </p>
          </article>

          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ecfdf5] text-[#10b981]">
              <PhoneCall className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Auto-connect in seconds</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Our live queue pairs you automatically with an available verified person or host — start talking for free
              for the first 15 seconds.
            </p>
          </article>

          <article className="card-interactive rounded-[24px] border border-[#e9e5f2] bg-white p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff1f4] text-[#f43f5e]">
              <EyeOff className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#161224]">Stay private &amp; in control</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
              Only your alias is visible. Skip to the next conversation anytime, block, or report abuse in one tap.
            </p>
          </article>
        </div>
      </section>

      {/* Supported Indian Languages */}
      <section aria-labelledby="languages-heading" className="rounded-[28px] border border-[#e9e5f2] bg-white p-6 sm:p-8">
        <h2 id="languages-heading" className="text-lg font-extrabold text-[#161224] sm:text-xl">
          Talk with verified hosts &amp; callers across 22+ Indian languages
        </h2>
        <p className="mt-1 text-xs text-[#6b657d]">
          Find friendly listeners and spontaneous voice conversations in your mother tongue.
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

      {/* Safety & FAQ */}
      <section id="safety" aria-labelledby="faq-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[28px] border border-[#e9e5f2] bg-[#ecfdf5]/60 p-6 sm:p-8 lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#107758]">
            <ShieldCheck className="h-4 w-4" />
            18+ Safety &amp; Zero CSAE Policy
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-[#161224]">Built for safe, respectful conversations</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#4b5563]">
            CareNlove strictly enforces 18+ eligibility, blocks personal mobile/UPI sharing in text chat, and terminates
            offending calls immediately on report.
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

        <div className="rounded-[28px] border border-[#e9e5f2] bg-white p-6 sm:p-8 lg:col-span-7">
          <h2 id="faq-heading" className="text-xl font-extrabold text-[#161224]">
            Frequently Asked Questions
          </h2>
          <div className="mt-4 divide-y divide-[#e9e5f2]">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-[#161224]">
                  <span>{item.q}</span>
                  <span className="shrink-0 text-xs font-extrabold text-[#6d28d9] group-open:rotate-45 transition">+</span>
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-[#6b657d]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Semantic SEO Footer */}
      <footer className="flex flex-col items-center justify-between gap-4 border-t border-[#e9e5f2] pt-6 text-xs text-[#6b657d] sm:flex-row">
        <div className="flex items-center gap-2 font-bold text-[#161224]">
          <WaveMarkLogo size={26} />
          <BrandWordmark appName="CareNlove" />
          <span className="font-normal text-[#6b657d]">· 18+ Private Voice &amp; Stranger Calling</span>
        </div>
        <nav aria-label="Footer links" className="flex flex-wrap items-center justify-center gap-4 font-semibold">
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
