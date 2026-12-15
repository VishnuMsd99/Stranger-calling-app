'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { WaveMarkLogo } from '@/components/AvatarArt';
import { apiFetch } from '@/lib/api';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

export default function DeleteAccountPublicPage() {
  const [phoneOrHandle, setPhoneOrHandle] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState<{ requestId: string; message: string } | null>(null);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ requestId: string; message: string }>('/api/legal/delete-request', {
        method: 'POST',
        body: JSON.stringify({ phoneOrHandle, reason }),
      });
      setSubmitted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    }
  }

  return (
    <main className="animate-page-enter mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-12">
      <div className="mb-5 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#242035]">
          <WaveMarkLogo size={32} />
          {DEFAULT_APP_NAME}
        </Link>
        <Link href="/" className="text-xs font-bold text-[#6845d7] hover:underline">
          Back to app
        </Link>
      </div>

      <div className="card-interactive rounded-[25px] border border-[#e7e4ed] bg-white p-7">
        <div className="flex items-center gap-2.5 text-[#fc6149]">
          <Trash2 className="h-5 w-5" />
          <h1 className="text-xl font-bold tracking-tight text-[#242035]">Account & Data Deletion</h1>
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-[#706b80]">
          You can delete your account immediately inside {DEFAULT_APP_NAME} under <strong>Me → Delete account</strong>,
          or log a web deletion request below. Ownership verification is completed before final erasure.
        </p>

        {submitted ? (
          <div className="mt-6 rounded-2xl bg-[#ecf8f1] p-5 text-[#107758]">
            <div className="flex items-center gap-2 text-sm font-bold">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              Request logged · Case #{submitted.requestId.slice(0, 8)}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#242035]">{submitted.message}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#242035]">Registered Mobile Number or Public Handle</label>
              <input
                required
                value={phoneOrHandle}
                onChange={(e) => setPhoneOrHandle(e.target.value)}
                placeholder="+91 98765 43210 or KD-7741"
                className="mt-1.5 w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-4 py-3 text-sm text-[#242035] outline-none focus:border-[#6845d7]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242035]">Reason (Optional)</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Optional note..."
                className="mt-1.5 w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-4 py-2.5 text-sm text-[#242035] outline-none focus:border-[#6845d7]"
              />
            </div>
            {error && <p className="text-xs font-bold text-[#b62f3d]">{error}</p>}
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl bg-[#6845d7] py-3 text-sm font-bold text-white hover:brightness-95"
            >
              Request Account Deletion
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#e7e4ed] pt-4 text-xs leading-relaxed text-[#706b80]">
          <p>
            <strong>Erased on completion:</strong> Phone binding, alias, bio, active session tokens, and discovery presence.
          </p>
          <p className="mt-1">
            <strong>Retained for statutory compliance:</strong> Mandatory Indian GST/TDS payment logs and open child-safety/abuse hold records where required by law.
          </p>
        </div>
      </div>
    </main>
  );
}
