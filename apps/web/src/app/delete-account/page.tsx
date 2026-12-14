'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Trash2 } from 'lucide-react';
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
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-12">
      <div className="rounded-3xl border border-white/10 bg-[#191624] p-8">
        <div className="flex items-center gap-3 text-[#ff6b4a]">
          <Trash2 className="h-6 w-6" />
          <h1 className="text-2xl font-bold text-white">{DEFAULT_APP_NAME} Account & Data Deletion</h1>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#a8a1ba]">
          In accordance with Google Play Data Safety guidelines, you can delete your account directly inside the{' '}
          {DEFAULT_APP_NAME} mobile app under Profile Settings, or submit a deletion request below without reinstalling the app.
        </p>

        {submitted ? (
          <div className="mt-6 rounded-2xl border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#2dd4bf]">
              <CheckCircle2 className="h-5 w-5" />
              Request Received ({submitted.requestId.slice(0, 8)})
            </div>
            <p className="mt-2 text-sm text-white/90">{submitted.message}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#a8a1ba]">Registered Phone Number or Public Handle</label>
              <input
                required
                value={phoneOrHandle}
                onChange={(e) => setPhoneOrHandle(e.target.value)}
                placeholder="+919876543210 or KD-7741"
                className="mt-1.5 w-full rounded-xl bg-[#0f0d15] px-4 py-3 text-sm outline-none ring-1 ring-white/15 focus:ring-[#ff6b4a]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#a8a1ba]">Reason (Optional)</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Tell us why you are leaving..."
                className="mt-1.5 w-full rounded-xl bg-[#0f0d15] px-4 py-2.5 text-sm outline-none ring-1 ring-white/15 focus:ring-[#ff6b4a]"
              />
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff6b4a] py-3 text-sm font-semibold text-white hover:bg-[#ff5733]"
            >
              Submit Permanent Deletion Request
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-white/10 pt-4 text-xs text-[#a8a1ba]">
          <p>Data deleted: Profile, nickname, bio, voice intro, call metadata, and online presence.</p>
          <p className="mt-1">Retained only as required by Indian tax law: GST/TDS payment invoice logs.</p>
          <Link href="/" className="mt-4 inline-block text-[#ff6b4a] hover:underline">
            Back to {DEFAULT_APP_NAME} App
          </Link>
        </div>
      </div>
    </main>
  );
}
