'use client';

import React from 'react';
import Link from 'next/link';
import { FileText, ShieldCheck } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export default function TermsOfUsePage() {
  return (
    <main className="animate-page-enter mx-auto min-h-screen max-w-2xl px-5 py-10">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#242035]">
          <WaveMarkLogo size={32} />
          {DEFAULT_APP_NAME}
        </Link>
        <div className="flex items-center gap-3 text-xs font-bold">
          <Link href="/privacy" className="text-[#706b80] hover:text-[#242035]">
            Privacy Policy
          </Link>
          <Link href="/" className="rounded-full bg-[#f0edff] px-3.5 py-1.5 text-[#5833c6]">
            Back to app
          </Link>
        </div>
      </header>

      <article className="card-interactive space-y-5 rounded-[25px] border border-[#e7e4ed] bg-white p-7 text-sm leading-relaxed text-[#706b80]">
        <div className="flex items-center gap-2.5 text-[#6845d7]">
          <FileText className="h-5 w-5" />
          <h1 className="text-2xl font-bold tracking-tight text-[#242035]">Terms of Use</h1>
        </div>
        <p className="text-xs text-[#706b80]">
          Effective date: December 2026 · Platform: {DEFAULT_APP_NAME} · Operated by CYBERRIED STORE (OPC) PRIVATE LIMITED
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">1. 18+ Eligibility & Account Safety</h2>
          <p>
            You must be at least 18 years old to register or participate in voice or video sessions on {DEFAULT_APP_NAME}.
            Accounts suspected of underage access or impersonation are suspended immediately.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">2. Respectful Conduct & Zero Nudity</h2>
          <p>
            Sexual solicitation, nudity, non-consensual recording, harassment, hate speech, or abuse is strictly
            prohibited. Video sharing activates only after explicit consent from both participants.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">3. Privacy & No External Contact Sharing</h2>
          <p>
            Never request or share personal mobile numbers, WhatsApp, Instagram handles, external payment links, or OTPs.
            In-call chat automatically blocks messages containing phone numbers, links, or UPI IDs.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">4. Coins, Free Intro & Host Rewards</h2>
          <p>
            Calls begin with a free preview window before per-second coin deductions apply to paid callers. Verified
            female listeners join free and accrue service rewards subject to KYC & applicable Indian tax (TDS) rules.
            Purchased coins are non-transferable virtual credits. Please review our{' '}
            <Link href="/refund-policy" className="font-bold text-[#6845d7] underline">
              Cancellation &amp; Refund Policy
            </Link>{' '}
            for failed or duplicate transaction refunds.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">5. Moderation & Account Deletion</h2>
          <p>
            Safety reports immediately terminate offending sessions and apply blocks. You may delete your account anytime
            via <strong>Me → Delete account</strong> or the{' '}
            <Link href="/delete-account" className="font-bold text-[#6845d7] underline">
              Account Deletion page
            </Link>
            .
          </p>
        </section>

        <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-4 py-3 text-xs font-bold text-[#107758]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          All your details are 100% safe and never shown to strangers.
        </div>
      </article>
    </main>
  );
}
