'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export default function ChildSafetyStandardsPage() {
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
          <Link href="/terms" className="text-[#706b80] hover:text-[#242035]">
            Terms of Use
          </Link>
          <Link href="/" className="rounded-full bg-[#f0edff] px-3.5 py-1.5 text-[#5833c6]">
            Back to app
          </Link>
        </div>
      </header>

      <article className="card-interactive space-y-5 rounded-[25px] border border-[#e7e4ed] bg-white p-7 text-sm leading-relaxed text-[#706b80]">
        <div className="flex items-center gap-2.5 text-[#d63647]">
          <ShieldAlert className="h-5 w-5" />
          <h1 className="text-2xl font-bold tracking-tight text-[#242035]">
            Child Safety Standards &amp; CSAE Prevention
          </h1>
        </div>
        <p className="text-xs text-[#706b80]">
          Effective date: December 2026 · Platform: {DEFAULT_APP_NAME} (18+ Adults Only)
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">1. Strict Zero Tolerance for CSAE</h2>
          <p>
            {DEFAULT_APP_NAME} is strictly an <strong>18+ adults-only</strong> social voice and consent-gated video
            platform. We maintain zero tolerance for Child Sexual Abuse and Exploitation (CSAE), grooming, underage
            access, or any harmful behavior involving minors.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">2. Age Verification &amp; Preventive Controls</h2>
          <p>
            Every user must confirm they are 18+ during registration and profile setup. Accounts suspected of underage
            use, impersonation, or policy violations are immediately suspended and banned from the platform.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">3. In-App Reporting, Blocking &amp; Moderation</h2>
          <p>
            Users can immediately end a session, block any participant, and submit an in-app safety report during or
            after any call. Reports are logged in our moderation queue, offending sessions are terminated immediately,
            and severe violations are escalated to relevant authorities as required by law.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">4. Child Safety Point of Contact</h2>
          <p>
            To report child safety concerns, suspected underage accounts, or CSAE violations, contact our dedicated
            safety officer immediately at <strong>contactus@carenlove.in</strong>.
          </p>
        </section>

        <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-4 py-3 text-xs font-bold text-[#107758]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          All reports are reviewed urgently to keep {DEFAULT_APP_NAME} safe and 18+ compliant.
        </div>
      </article>
    </main>
  );
}
