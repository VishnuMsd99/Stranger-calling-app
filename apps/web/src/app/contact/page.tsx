'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, Mail, Phone, ShieldCheck } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

export default function ContactPage() {
  return (
    <main className="animate-page-enter mx-auto min-h-screen max-w-2xl px-5 py-10">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#242035]">
          <WaveMarkLogo size={32} />
          {DEFAULT_APP_NAME}
        </Link>
        <div className="flex items-center gap-3 text-xs font-bold">
          <Link href="/refund-policy" className="text-[#706b80] hover:text-[#242035]">
            Refund Policy
          </Link>
          <Link href="/" className="rounded-full bg-[#f0edff] px-3.5 py-1.5 text-[#5833c6]">
            Back to app
          </Link>
        </div>
      </header>

      <article className="card-interactive space-y-5 rounded-[25px] border border-[#e7e4ed] bg-white p-7 text-sm leading-relaxed text-[#706b80]">
        <div className="flex items-center gap-2.5 text-[#6845d7]">
          <Building2 className="h-5 w-5" />
          <h1 className="text-2xl font-bold tracking-tight text-[#242035]">Contact Us &amp; Merchant Details</h1>
        </div>

        <p>
          {DEFAULT_APP_NAME} is an 18+ digital voice and consent-based video communication platform owned and operated by{' '}
          <strong className="text-[#242035]">CYBERRIED STORE (OPC) PRIVATE LIMITED</strong>.
        </p>

        <section className="space-y-3 rounded-2xl border border-[#e7e4ed] bg-[#f9f8fc] p-5">
          <h2 className="text-base font-bold text-[#242035]">Official Business &amp; Support Details</h2>
          <div className="space-y-2 text-xs sm:text-sm">
            <p>
              <strong className="text-[#242035]">Legal Entity Name:</strong> CYBERRIED STORE (OPC) PRIVATE LIMITED
            </p>
            <p>
              <strong className="text-[#242035]">GSTIN:</strong> 32AAMCC4768N1Z3
            </p>
            <p>
              <strong className="text-[#242035]">Registered Jurisdiction:</strong> Kozhikode, Kerala, India
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[#6845d7]" />
              <span>
                <strong className="text-[#242035]">Support Email:</strong> info@cyberriedstore.com ·
                admin@webtooliner.com
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-[#107758]" />
              <span>
                <strong className="text-[#242035]">Business Contact:</strong> +91 9656308998 (Mon–Sat, 10 AM – 6 PM IST)
              </span>
            </p>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#242035]">Grievance Redressal &amp; Policy Links</h2>
          <p>
            For billing queries, safety appeals, or account deletion help, email us or submit a ticket inside{' '}
            <strong className="text-[#242035]">Me → Help &amp; Support</strong>. Responses are typically sent within
            24–48 business hours.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs font-bold">
            <Link href="/refund-policy" className="rounded-full bg-[#f0edff] px-3.5 py-2 text-[#5833c6]">
              Cancellation &amp; Refund Policy
            </Link>
            <Link href="/terms" className="rounded-full bg-[#f0edff] px-3.5 py-2 text-[#5833c6]">
              Terms of Use
            </Link>
            <Link href="/privacy" className="rounded-full bg-[#f0edff] px-3.5 py-2 text-[#5833c6]">
              Privacy Policy
            </Link>
            <Link href="/child-safety" className="rounded-full bg-[#ecf8f1] px-3.5 py-2 text-[#107758]">
              18+ Child Safety Policy
            </Link>
          </div>
        </section>

        <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-4 py-3 text-xs font-bold text-[#107758]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Operated in compliance with Indian digital commerce &amp; 18+ safety standards.
        </div>
      </article>
    </main>
  );
}
