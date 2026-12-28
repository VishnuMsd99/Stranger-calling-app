'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export default function PrivacyPolicyPage() {
  return (
    <main className="animate-page-enter mx-auto min-h-screen max-w-2xl px-5 py-10">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#242035]">
          <WaveMarkLogo size={32} />
          {DEFAULT_APP_NAME}
        </Link>
        <div className="flex items-center gap-3 text-xs font-bold">
          <Link href="/terms" className="text-[#706b80] hover:text-[#242035]">
            Terms of Use
          </Link>
          <Link href="/" className="rounded-full bg-[#f0edff] px-3.5 py-1.5 text-[#5833c6]">
            Back to app
          </Link>
        </div>
      </header>

      <article className="card-interactive space-y-5 rounded-[25px] border border-[#e7e4ed] bg-white p-7 text-sm leading-relaxed text-[#706b80]">
        <div className="flex items-center gap-2.5 text-[#107758]">
          <Lock className="h-5 w-5" />
          <h1 className="text-2xl font-bold tracking-tight text-[#242035]">Privacy Policy</h1>
        </div>
        <p className="text-xs text-[#706b80]">
          Effective date: December 2026 · Platform: {DEFAULT_APP_NAME} · Operated by CYBERRIED STORE (OPC) PRIVATE LIMITED
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">1. What We Collect & Why</h2>
          <p>
            We collect your mobile number solely for OTP / Truecaller authentication, spam prevention, and account
            recovery. Your real phone number and legal name are <strong>never shown</strong> to other callers—only your
            chosen alias and public handle are visible.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">2. Voice, Video & Chat Privacy</h2>
          <p>
            Live audio and consent-gated video streams are routed in real time over encrypted WebRTC/LiveKit media
            channels and are not recorded for public playback. In-call text chat is screened automatically to prevent
            accidental phone/UPI leaks.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">3. KYC & Payment Details</h2>
          <p>
            If you purchase coins via Razorpay / Google Play Billing or submit Host KYC / UPI details for rewards,
            payment verification is handled securely via authorized payment gateways.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">4. Your Control & Data Deletion</h2>
          <p>
            You can block or report any user anytime, manage your profile photo and alias under <strong>Me</strong>, or
            permanently delete your account in-app or via{' '}
            <Link href="/delete-account" className="font-bold text-[#6845d7] underline">
              Web Account Deletion
            </Link>
            . Read our{' '}
            <Link href="/child-safety" className="font-bold text-[#6845d7] underline">
              Child Safety Standards (18+ &amp; CSAE Policy)
            </Link>
            . Contact support at <strong>info@cyberriedstore.com</strong> or visit{' '}
            <Link href="/contact" className="font-bold text-[#6845d7] underline">
              Contact Us
            </Link>
            .
          </p>
        </section>

        <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-4 py-3 text-xs font-bold text-[#107758]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          All your details are 100% safe and secure.
        </div>
      </article>
    </main>
  );
}
