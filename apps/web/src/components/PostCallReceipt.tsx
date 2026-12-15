'use client';

import React, { useState } from 'react';
import { Ban, CheckCircle2, Flag, Heart, Pin, RotateCcw, Star } from 'lucide-react';
import { AvatarArt } from '@/components/AvatarArt';
import { apiFetch, CallEndSummary } from '@/lib/api';

interface Props {
  summary: CallEndSummary;
  userGender: 'MALE' | 'FEMALE';
  token: string;
  initialFavorited?: boolean;
  onFavoriteChange?: (userId: string, favorited: boolean) => void;
  onClose: () => void;
  onReconnected: () => void;
  onBlockedOrReported: (msg: string) => void;
}

export function PostCallReceipt({
  summary,
  userGender,
  token,
  initialFavorited = false,
  onFavoriteChange,
  onClose,
  onReconnected,
  onBlockedOrReported,
}: Props) {
  const [inviteStatus, setInviteStatus] = useState<'IDLE' | 'PENDING' | 'MUTUAL'>('IDLE');
  const [favorited, setFavorited] = useState(initialFavorited);
  const [busy, setBusy] = useState(false);
  const [ratingStars, setRatingStars] = useState(0);
  const [vibeTag, setVibeTag] = useState('Great Listener');
  const [ratingSaved, setRatingSaved] = useState(false);

  const VIBE_TAGS = ['Great Listener', 'Warm Vibe', 'Fun Talk', 'Friendly'];

  async function submitRating(stars: number, tag = vibeTag) {
    setRatingStars(stars);
    setVibeTag(tag);
    try {
      await apiFetch(
        `/api/calls/${summary.callId}/rate`,
        { method: 'POST', body: JSON.stringify({ stars, vibeTag: tag }) },
        token
      );
      setRatingSaved(true);
    } catch {
      // Ignore silent rating failure
    }
  }

  const mm = String(Math.floor(summary.durationSeconds / 60)).padStart(2, '0');
  const ss = String(summary.durationSeconds % 60).padStart(2, '0');
  const paidSeconds = Math.max(0, summary.durationSeconds - summary.freeVibeCheckSeconds);

  async function askToMeetAgain() {
    setBusy(true);
    try {
      const res = await apiFetch<{ status: 'PENDING' | 'MUTUAL' }>(
        `/api/calls/${summary.callId}/reconnect`,
        { method: 'POST', body: JSON.stringify({ topic: summary.topic }) },
        token
      );
      setInviteStatus(res.status);
      onReconnected();
    } finally {
      setBusy(false);
    }
  }

  async function handleBlock() {
    await apiFetch(
      '/api/calls/safety/block',
      { method: 'POST', body: JSON.stringify({ targetUserId: summary.peer.id }) },
      token
    ).catch(() => undefined);
    onBlockedOrReported(`${summary.peer.nickname} blocked`);
  }

  async function handleReportDispute() {
    await apiFetch(
      '/api/calls/safety/report',
      {
        method: 'POST',
        body: JSON.stringify({
          reportedUserId: summary.peer.id,
          callId: summary.callId,
          reason: 'Call receipt / behaviour review requested',
          blockUser: false,
        }),
      },
      token
    ).catch(() => undefined);
    onBlockedOrReported('Case logged in Safety Centre');
  }

  async function toggleFavorite() {
    const next = !favorited;
    setFavorited(next);
    try {
      await apiFetch(
        `/api/calls/favorites/${summary.peer.id}`,
        { method: next ? 'POST' : 'DELETE' },
        token
      );
      onFavoriteChange?.(summary.peer.id, next);
    } catch {
      setFavorited(!next);
    }
  }

  return (
    <main className="animate-page-enter mx-auto max-w-md px-4 py-8">
      <div className="space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="animate-modal-pop">
            <AvatarArt avatarId={summary.peer.avatarId} nickname={summary.peer.nickname} size={96} />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#242035]">Session ended</h1>
          <p className="mt-1 text-sm text-[#706b80] tabular-nums">
            {summary.peer.nickname} · {mm}:{ss} total ({paidSeconds}s paid)
          </p>
        </div>

        <div className="card-interactive space-y-3 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
          {userGender === 'MALE' ? (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#706b80]">Coins charged</span>
              <span className="text-2xl font-bold text-[#242035] tabular-nums">{summary.coinsSpent} Coins</span>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#706b80]">Session reward accrued</span>
              <span className="text-2xl font-bold text-[#107758] tabular-nums">
                ₹{(summary.hostEarnedPaise / 100).toFixed(2)}
              </span>
            </div>
          )}

          <p className="text-xs text-[#706b80]">
            First {summary.freeVibeCheckSeconds}s free intro excluded. Connected seconds only.
          </p>

          <button
            type="button"
            onClick={toggleFavorite}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold transition ${
              favorited
                ? userGender === 'FEMALE'
                  ? 'bg-[#f0edff] text-[#5833c6]'
                  : 'bg-[#ffebed] text-[#d63647]'
                : 'bg-[#fbfaf8] text-[#242035] ring-1 ring-[#e7e4ed]'
            }`}
          >
            {userGender === 'FEMALE' ? (
              <>
                <Pin className={`h-4 w-4 transition ${favorited ? 'rotate-45 fill-current' : ''}`} />
                {favorited ? 'Pinned Caller' : 'Pin Caller'}
              </>
            ) : (
              <>
                <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                {favorited ? 'Saved in Favorites' : 'Add to Favorites'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReportDispute}
            className="w-full rounded-2xl bg-[#f0edff] py-2.5 text-xs font-bold text-[#5833c6] hover:brightness-95"
          >
            Question charge or report session
          </button>
        </div>

        {/* 1-Tap Post-Call Vibe Rating */}
        <div className="space-y-3 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#242035]">Rate the vibe with {summary.peer.nickname}</h2>
            {ratingSaved && (
              <span className="rounded-full bg-[#ecf8f1] px-2.5 py-0.5 text-[11px] font-bold text-[#107758]">
                Saved
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => submitRating(n, vibeTag)}
                aria-label={`Rate ${n} stars`}
                className={`btn-press flex h-10 flex-1 items-center justify-center rounded-xl border transition ${
                  ratingStars >= n
                    ? 'border-[#ffc359] bg-[#fff9eb] text-[#d97706]'
                    : 'border-[#e7e4ed] bg-[#fbfaf8] text-[#706b80]'
                }`}
              >
                <Star className={`h-4 w-4 ${ratingStars >= n ? 'fill-current' : ''}`} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VIBE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setVibeTag(tag);
                  if (ratingStars > 0) submitRating(ratingStars, tag);
                }}
                className={`btn-press rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  vibeTag === tag
                    ? 'bg-[#6845d7] text-white'
                    : 'border border-[#e7e4ed] bg-[#fbfaf8] text-[#706b80]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-[21px] bg-[#f0ecff] p-5">
          <h2 className="text-base font-bold text-[#242035]">Talk again?</h2>
          <p className="text-xs leading-relaxed text-[#706b80]">
            If both of you tap below within 24 hours, you can reconnect by alias in the Again tab. Neither person sees a rejection.
          </p>
          {inviteStatus === 'IDLE' ? (
            <button
              type="button"
              disabled={busy}
              onClick={askToMeetAgain}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6845d7] px-4 py-3 text-sm font-bold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              {busy ? 'Sending invite...' : 'Ask to meet again (24h)'}
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-xs font-bold text-[#107758]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {inviteStatus === 'MUTUAL'
                ? 'Mutual match unlocked! Open the Again tab anytime in the next 24h.'
                : 'Quietly saved! They will see the match only if they also ask to meet again.'}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-press min-h-[48px] w-full rounded-2xl bg-[#242035] py-3 text-sm font-bold text-white"
        >
          Back to Host Live
        </button>

        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={handleReportDispute}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e4ed] bg-white px-4 py-2 text-xs font-bold text-[#242035]"
          >
            <Flag className="h-3.5 w-3.5" />
            Report
          </button>
          <button
            type="button"
            onClick={handleBlock}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e4ed] bg-white px-4 py-2 text-xs font-bold text-[#b62f3d]"
          >
            <Ban className="h-3.5 w-3.5" />
            Block
          </button>
        </div>
      </div>
    </main>
  );
}
