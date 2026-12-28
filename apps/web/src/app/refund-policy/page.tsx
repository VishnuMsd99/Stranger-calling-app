'use client';

import React from 'react';
import Link from 'next/link';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export default function RefundPolicyPage() {
  return (
    <main className="animate-page-enter mx-auto min-h-screen max-w-2xl px-5 py-10">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#242035]">
          <WaveMarkLogo size={32} />
          {DEFAULT_APP_NAME}
        </Link>
        <div className="flex items-center gap-3 text-xs font-bold">
          <Link href="/contact" className="text-[#706b80] hover:text-[#242035]">
            Contact Us
          </Link>
          <Link href="/" className="rounded-full bg-[#f0edff] px-3.5 py-1.5 text-[#5833c6]">
            Back to app
          </Link>
        </div>
      </header>

      <article className="card-interactive space-y-5 rounded-[25px] border border-[#e7e4ed] bg-white p-7 text-sm leading-relaxed text-[#706b80]">
        <div className="flex items-center gap-2.5 text-[#6845d7]">
          <RefreshCw className="h-5 w-5" />
          <h1 className="text-2xl font-bold tracking-tight text-[#242035]">Cancellation &amp; Refund Policy</h1>
        </div>
        <p className="text-xs text-[#706b80]">
          Effective date: December 2026 · Operated by{' '}
          <strong className="text-[#242035]">CYBERRIED STORE (OPC) PRIVATE LIMITED</strong>
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">1. Digital Heart Packs &amp; Instant Delivery</h2>
          <p>
            {DEFAULT_APP_NAME} offers virtual Heart / Coin recharge packs priced in INR (inclusive of 18% GST) for
            1-on-1 voice and consent-based video conversations. Since Hearts are digital service credits credited
            immediately upon payment confirmation, completed recharges that have already been delivered or used are
            generally non-cancellable and non-transferable.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">2. Failed, Debited, or Duplicate Transactions</h2>
          <p>
            If your bank account, UPI, or card is debited due to a network timeout or payment gateway interruption and
            Hearts were not added to your {DEFAULT_APP_NAME} wallet—or if you were charged twice for the same order—you
            are eligible for a 100% refund.
          </p>
          <p>
            Unsettled gateway holds usually reverse automatically. Verified refund requests are processed back to your
            original payment method within <strong className="text-[#242035]">5 to 7 business days</strong>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">3. Google Play Store Purchases</h2>
          <p>
            Purchases made inside the {DEFAULT_APP_NAME} Android app via Google Play Billing are also governed by Google
            Play’s standard refund timelines and policies.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">4. How to Request a Refund</h2>
          <p>
            Share your registered handle or mobile number, transaction date, INR amount, and Razorpay / UPI reference ID
            with our billing desk at <strong className="text-[#242035]">info@cyberriedstore.com</strong> or{' '}
            <strong className="text-[#242035]">admin@webtooliner.com</strong>, or visit our{' '}
            <Link href="/contact" className="font-bold text-[#6845d7] underline">
              Contact Us page
            </Link>
            .
          </p>
        </section>

        <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-4 py-3 text-xs font-bold text-[#107758]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Verified failed or duplicate payments are refunded within 5–7 business days.
        </div>
      </article>
    </main>
  );
}
