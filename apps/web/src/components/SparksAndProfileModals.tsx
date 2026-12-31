'use client';

import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Heart,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Mic,
  PhoneCall,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AvatarArt, resizeProfilePhoto } from '@/components/AvatarArt';
import { VoiceRecorderButton } from '@/components/VoiceRecorderButton';
import { apiFetch, PublicProfile, SelfProfile } from '@/lib/api';

export interface SparkFeedEntry {
  host: PublicProfile;
  followStatus: 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED';
  isUnlocked: boolean;
  activeCount: number;
  hasUnseen: boolean;
  latestCreatedAt: string | null;
}

export interface SparkItem {
  id: string;
  mediaType: 'TEXT' | 'AUDIO' | 'IMAGE' | 'VIDEO';
  caption: string;
  mediaUrl: string | null;
  bgTone: string;
  expiresAt: string;
  createdAt: string;
  viewedByMe: boolean;
  viewCount?: number;
  myReaction?: string | null;
  reactionCount?: number;
  reactions?: Array<{ emoji: string; count: number }>;
}

export interface ProfileFollowerEntry {
  id: string;
  publicHandle: string;
  nickname: string;
  avatarId: string;
  gender: 'MALE' | 'FEMALE';
  isOnline: boolean;
  acceptedAt: string;
}

export interface ProfileReviewEntry {
  id: string;
  stars: number;
  vibeTag: string;
  createdAt: string;
  rater: ProfileFollowerEntry;
}

export interface UserFullProfile {
  profile: PublicProfile;
  follow: {
    status: 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED';
    incomingStatus: 'NONE' | 'PENDING' | 'ACCEPTED';
  };
  stats: {
    followersCount: number;
    followingCount: number;
    audioSeconds: number;
    videoSeconds: number;
    totalCalls: number;
    ratingAvg: number | null;
    ratingCount: number;
  };
  followers: ProfileFollowerEntry[];
  reviews: ProfileReviewEntry[];
  sparks: {
    isPrivate: boolean;
    isUnlocked: boolean;
    count: number;
    items: SparkItem[];
  } | null;
}

export interface FollowRequestEntry {
  profile: PublicProfile;
  status: 'PENDING' | 'ACCEPTED';
  requestedAt: string;
  audioSeconds: number;
  videoSeconds: number;
  ratingAvg: number | null;
  ratingCount: number;
}

export function formatTalkTimeSeconds(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0s';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function SparksStripSection({
  feed,
  onOpenSparkEntry,
  onOpenProfile,
  onToggleFollow,
}: {
  feed: SparkFeedEntry[];
  onOpenSparkEntry: (entry: SparkFeedEntry) => void;
  onOpenProfile: (userId: string) => void;
  onToggleFollow: (entry: SparkFeedEntry) => void;
}) {
  if (!feed || feed.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <h2 className="text-base font-extrabold text-[#161224] sm:text-lg">Vibes</h2>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {feed.map((entry) => {
          const isLocked = !entry.isUnlocked;
          const isPending = entry.followStatus === 'PENDING';
          return (
            <div
              key={entry.host.id}
              onClick={() => onOpenSparkEntry(entry)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenSparkEntry(entry);
                }
              }}
              className="group flex w-[114px] shrink-0 cursor-pointer flex-col items-center justify-between gap-2 rounded-2xl border border-[#6d28d9]/30 bg-gradient-to-br from-[#281A52] to-[#161224] p-3 text-center transition hover:brightness-110"
            >
              <div className="relative">
                <div
                  className={`rounded-full p-[2.5px] ${
                    entry.isUnlocked
                      ? 'border-2 border-[#f43f5e]'
                      : 'border-2 border-[#10b981]'
                  }`}
                >
                  <AvatarArt avatarId={entry.host.avatarId} nickname={entry.host.nickname} size={52} />
                </div>
                {isLocked && (
                  <span className="absolute -bottom-1.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-white text-[#161224] shadow">
                    <Lock className="h-3 w-3" />
                  </span>
                )}
              </div>

              <span className="w-full truncate text-center text-xs font-extrabold text-white">
                {entry.host.nickname}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isLocked) {
                    onToggleFollow(entry);
                  } else {
                    onOpenSparkEntry(entry);
                  }
                }}
                className={`btn-press w-full rounded-full py-1 text-[11px] font-extrabold ${
                  !isLocked
                    ? 'bg-[#10b981] text-white'
                    : isPending
                      ? 'border border-white/35 bg-white/15 text-white'
                      : 'bg-white text-[#161224]'
                }`}
              >
                {!isLocked ? 'View' : isPending ? '✓ Requested' : '+ Follow'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function LockedSparkModal({
  entry,
  onClose,
  onToggleFollow,
  onOpenProfile,
}: {
  entry: SparkFeedEntry;
  onClose: () => void;
  onToggleFollow: (entry: SparkFeedEntry) => Promise<void>;
  onOpenProfile: (userId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const isPending = entry.followStatus === 'PENDING';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#161224]/55 p-3 backdrop-blur-sm sm:items-center">
      <div className="animate-modal-pop w-full max-w-sm rounded-[26px] border border-[#e9e5f2] bg-[#f8f9fc] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#281A52] to-[#6d28d9] text-white shadow-lg">
          <Lock className="h-8 w-8" />
        </div>
        <h3 className="mt-4 text-lg font-extrabold text-[#161224]">Vibes are for followers</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[#6b657d]">
          {isPending
            ? `Request sent. You’ll see ${entry.host.nickname}’s Vibes as soon as they accept.`
            : `Send a follow request to see ${entry.host.nickname}’s Vibes as soon as they accept.`}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onToggleFollow(entry);
            } finally {
              setBusy(false);
            }
          }}
          className={`btn-press mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold ${
            isPending
              ? 'border border-[#6d28d9]/40 bg-white text-[#161224]'
              : 'bg-[#6d28d9] text-white'
          }`}
        >
          {isPending ? '✓ Requested' : '+ Follow'}
        </button>
        <div className="mt-3 flex items-center justify-between text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile(entry.host.id);
            }}
            className="text-[#6d28d9] hover:underline"
          >
            View {entry.host.nickname}’s profile
          </button>
          <button type="button" onClick={onClose} className="text-[#6b657d] hover:text-[#161224]">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function HostSparksManagerCard({
  me,
  activeCount,
  pendingRequestsCount,
  onOpenComposer,
  onOpenRequests,
  onOpenMyProfile,
}: {
  me: SelfProfile;
  activeCount: number;
  pendingRequestsCount: number;
  onOpenComposer: () => void;
  onOpenRequests: () => void;
  onOpenMyProfile: () => void;
}) {
  if (me.gender !== 'FEMALE') return null;

  return (
    <section className="rounded-[22px] border border-[#e9e5f2] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#161224]">
            <Sparkles className="h-4 w-4 text-[#6d28d9]" />
            Private Vibes &amp; Requests
          </h2>
          <p className="mt-0.5 text-xs text-[#6b657d]">
            Post 24h private Vibes (mood, voice, photo). Only followers you accept can view them.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
            pendingRequestsCount > 0 ? 'bg-[#fff1f4] text-[#f43f5e]' : 'bg-[#f3eeff] text-[#6d28d9]'
          }`}
        >
          {pendingRequestsCount > 0 ? `${pendingRequestsCount} Pending Request(s)` : `${activeCount} Active`}
        </span>
      </div>

      <div className="mt-3.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onOpenComposer}
          className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#6d28d9] px-4 py-2.5 text-xs font-extrabold text-white hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Add Vibe
        </button>
        <button
          type="button"
          onClick={onOpenRequests}
          className={`btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-extrabold ${
            pendingRequestsCount > 0
              ? 'border-[#f43f5e]/40 bg-[#fff1f4] text-[#e11d48]'
              : 'border-[#e9e5f2] bg-[#f8f9fc] text-[#161224]'
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          {pendingRequestsCount > 0 ? `Requests (${pendingRequestsCount})` : 'Followers & Requests'}
        </button>
        <button
          type="button"
          onClick={onOpenMyProfile}
          className="btn-press inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#e9e5f2] bg-white px-4 py-2.5 text-xs font-extrabold text-[#161224] hover:bg-[#f3eeff]"
        >
          <Users className="h-3.5 w-3.5 text-[#6d28d9]" />
          My Profile
        </button>
      </div>
    </section>
  );
}

export function UserProfileModal({
  token,
  meId,
  viewerGender,
  userId,
  onClose,
  onOpenProfile,
  onStartCall,
  onOpenComposer,
  onOpenSparkViewer,
  onChanged,
  notify,
}: {
  token: string;
  meId: string;
  viewerGender?: 'MALE' | 'FEMALE';
  userId: string;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
  onStartCall: (targetUserId: string, callType: 'AUDIO' | 'VIDEO') => void;
  onOpenComposer: () => void;
  onOpenSparkViewer: (host: PublicProfile, sparks: SparkItem[], idx: number) => void;
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const [data, setData] = useState<UserFullProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyFollow, setBusyFollow] = useState(false);
  const [tab, setTab] = useState<'reviews' | 'followers'>('reviews');

  const load = React.useCallback(async () => {
    setLoading((prev) => (data ? prev : true));
    try {
      const res = await apiFetch<UserFullProfile>(`/api/profiles/${userId}`, {}, token);
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load profile');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, userId]);

  useEffect(() => {
    setData(null);
    load();
  }, [load, userId]);

  const isSelf = meId === userId;

  const handleToggleFollow = async () => {
    if (!data || busyFollow) return;
    setBusyFollow(true);
    try {
      if (data.follow.status === 'NONE') {
        await apiFetch(`/api/profiles/${data.profile.id}/follow`, { method: 'POST' }, token);
        notify(`Follow request sent to ${data.profile.nickname}`);
      } else {
        await apiFetch(`/api/profiles/${data.profile.id}/follow`, { method: 'DELETE' }, token);
      }
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Follow action failed');
    } finally {
      setBusyFollow(false);
    }
  };

  const handleRespondIncoming = async (accept: boolean) => {
    if (!data || busyFollow) return;
    setBusyFollow(true);
    try {
      await apiFetch(
        `/api/profiles/follow-requests/${data.profile.id}/respond`,
        { method: 'POST', body: JSON.stringify({ action: accept ? 'ACCEPT' : 'REJECT' }) },
        token
      );
      notify(accept ? `Accepted ${data.profile.nickname}'s request!` : 'Declined request');
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyFollow(false);
    }
  };

  const handleRemoveFollower = async (followerId: string) => {
    try {
      await apiFetch(`/api/profiles/followers/${followerId}`, { method: 'DELETE' }, token);
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove follower');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161224]/55 p-3 backdrop-blur-sm sm:p-4">
      <div className="animate-modal-pop max-h-[90vh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-[26px] border border-[#e9e5f2] bg-[#f8f9fc] p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#e9e5f2] pb-3">
          <h3 className="text-base font-extrabold text-[#161224]">
            {data?.profile.nickname || 'Member Profile'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e9e5f2] bg-white text-[#161224]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading && !data ? (
          <div className="py-12 text-center text-xs font-semibold text-[#6b657d]">Loading profile…</div>
        ) : !data ? (
          <div className="py-12 text-center text-xs font-semibold text-[#6b657d]">Profile unavailable.</div>
        ) : (
          <div className="space-y-4">
            {viewerGender === 'FEMALE' && data.follow.incomingStatus === 'PENDING' && (
              <div className="rounded-2xl border border-[#6d28d9]/25 bg-[#f3eeff] p-4">
                <p className="text-xs font-extrabold text-[#161224]">
                  {data.profile.nickname} sent you a Follow Request
                </p>
                <p className="mt-0.5 text-[11px] text-[#6b657d]">
                  Accepting unlocks your private 24h Vibes for them.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={busyFollow}
                    onClick={() => handleRespondIncoming(true)}
                    className="btn-press flex-1 rounded-xl bg-[#10b981] py-2 text-xs font-extrabold text-white"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyFollow}
                    onClick={() => handleRespondIncoming(false)}
                    className="btn-press flex-1 rounded-xl border border-[#fecdd3] bg-white py-2 text-xs font-extrabold text-[#e11d48]"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {/* Full-Width Tall Hero Photo Header + Name + Available Status */}
            <div className="overflow-hidden rounded-2xl border border-[#e9e5f2] bg-white">
              <div className="relative h-64 w-full overflow-hidden bg-gradient-to-br from-[#0f0a1e] via-[#3b1e7a] to-[#6d28d9]">
                {data.profile.avatarId.startsWith('data:image/') || data.profile.avatarId.startsWith('https://') ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={data.profile.avatarId}
                    alt={data.profile.nickname}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center pb-8">
                    <AvatarArt avatarId={data.profile.avatarId} nickname={data.profile.nickname} size={112} />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
                <div className="absolute bottom-4 left-4 right-4">
                  <div className="flex items-center gap-1.5">
                    <h4 className="truncate text-2xl font-extrabold text-white">{data.profile.nickname}</h4>
                    {data.profile.isVerifiedHost && <BadgeCheck className="h-5 w-5 text-[#34d399]" />}
                  </div>
                  <div className="mt-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white ${
                        !data.profile.isOnline
                          ? 'bg-black/55'
                          : data.profile.isBusy
                            ? 'bg-[#f43f5e]'
                            : 'bg-[#10b981]'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      {!data.profile.isOnline ? 'Offline' : data.profile.isBusy ? 'Busy' : 'Available'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-5">
                {/* 3 Stats Row: Followers · Rating · Reviews */}
                <div className="grid grid-cols-3 divide-x divide-[#e9e5f2] text-center">
                  <div>
                    <p className="text-base font-extrabold text-[#161224] tabular-nums">{data.stats.followersCount}</p>
                    <p className="text-[11px] font-semibold text-[#6b657d]">followers</p>
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-[#b45309] tabular-nums">
                      {data.stats.ratingAvg !== null ? `★ ${data.stats.ratingAvg.toFixed(1)}` : 'New'}
                    </p>
                    <p className="text-[11px] font-semibold text-[#6b657d]">rating</p>
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-[#161224] tabular-nums">{data.stats.ratingCount}</p>
                    <p className="text-[11px] font-semibold text-[#6b657d]">reviews</p>
                  </div>
                </div>

                {data.profile.bio && (
                  <p className="mt-3 text-xs leading-relaxed text-[#6b657d]">{data.profile.bio}</p>
                )}

                <div className="mt-4">
                  {!isSelf && viewerGender !== 'FEMALE' && data.profile.gender === 'FEMALE' ? (
                    <button
                      type="button"
                      disabled={busyFollow}
                      onClick={handleToggleFollow}
                      className={`btn-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold ${
                        data.follow.status === 'ACCEPTED'
                          ? 'border border-[#e9e5f2] bg-[#f8f9fc] text-[#161224]'
                          : data.follow.status === 'PENDING'
                            ? 'border border-[#e9e5f2] bg-[#f8f9fc] text-[#161224]'
                            : 'bg-[#6d28d9] text-white'
                      }`}
                    >
                      {data.follow.status === 'ACCEPTED' ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Following
                        </>
                      ) : data.follow.status === 'PENDING' ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Requested
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" /> Follow
                        </>
                      )}
                    </button>
                  ) : data.profile.gender === 'FEMALE' ? (
                    <button
                      type="button"
                      onClick={onOpenComposer}
                      className="btn-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#6d28d9] py-2.5 text-xs font-extrabold text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> + Post Vibe
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Girls-Only Vibes Section */}
            {data.sparks && (
              <div className="rounded-2xl border border-[#e9e5f2] bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#161224]">Vibes ({data.sparks.count})</span>
                  <span className="text-[#6b657d]">
                    {data.sparks.isUnlocked ? <LockOpen className="h-4 w-4 text-[#059669]" /> : <Lock className="h-4 w-4" />}
                  </span>
                </div>

                {!data.sparks.isUnlocked ? (
                  <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-center">
                    <Lock className="mx-auto h-6 w-6 text-[#6d28d9]" />
                    <p className="mt-2 text-xs font-extrabold text-[#161224]">Vibes are for followers</p>
                    <p className="mt-1 text-[11px] text-[#6b657d]">
                      {data.follow.status === 'PENDING'
                        ? `Request sent. You’ll see ${data.profile.nickname}’s Vibes as soon as they accept.`
                        : `Follow ${data.profile.nickname} to view Vibes once accepted.`}
                    </p>
                  </div>
                ) : data.sparks.items.length === 0 ? (
                  <p className="rounded-xl bg-[#f8f9fc] p-3 text-xs text-[#6b657d]">
                    {isSelf ? 'You have no active Vibes yet.' : `${data.profile.nickname} has no active Vibes right now.`}
                  </p>
                ) : (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {data.sparks.items.map((sp, idx) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpenSparkViewer(data.profile, data.sparks!.items, idx)}
                        className="flex h-24 w-36 shrink-0 flex-col justify-between rounded-2xl bg-gradient-to-br from-[#281A52] to-[#6d28d9] p-3 text-left text-white transition hover:brightness-110"
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold opacity-90">{sp.mediaType}</span>
                          {isSelf && typeof sp.viewCount === 'number' && <span>👁 {sp.viewCount}</span>}
                        </div>
                        <p className="line-clamp-2 text-xs font-bold">
                          {sp.caption ||
                            (sp.mediaType === 'AUDIO'
                              ? 'Voice Vibe'
                              : sp.mediaType === 'VIDEO'
                                ? '60s Video Vibe'
                                : sp.mediaType === 'IMAGE'
                                  ? 'Photo Vibe'
                                  : 'Mood Vibe')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Reviews & Followers Tabs */}
            <div className="rounded-2xl border border-[#e9e5f2] bg-white p-4">
              <div className="mb-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTab('reviews')}
                  className={`rounded-xl py-2 text-xs font-extrabold ${
                    tab === 'reviews' ? 'bg-[#161224] text-white' : 'bg-[#f8f9fc] text-[#6b657d]'
                  }`}
                >
                  Reviews ({data.reviews.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('followers')}
                  className={`rounded-xl py-2 text-xs font-extrabold ${
                    tab === 'followers' ? 'bg-[#161224] text-white' : 'bg-[#f8f9fc] text-[#6b657d]'
                  }`}
                >
                  Followers ({data.followers.length})
                </button>
              </div>

              {tab === 'reviews' ? (
                data.reviews.length === 0 ? (
                  <p className="text-xs text-[#6b657d]">No reviews yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.reviews.map((rev) => (
                      <button
                        key={rev.id}
                        type="button"
                        onClick={() => onOpenProfile(rev.rater.id)}
                        className="flex w-full items-center justify-between rounded-xl bg-[#f8f9fc] p-2.5 text-left hover:bg-[#f3eeff]"
                      >
                        <div className="flex items-center gap-2.5">
                          <AvatarArt avatarId={rev.rater.avatarId} nickname={rev.rater.nickname} size={34} />
                          <div>
                            <p className="text-xs font-extrabold text-[#161224]">{rev.rater.nickname}</p>
                            <p className="text-[11px] text-[#6b657d]">{rev.vibeTag}</p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold text-[#b45309]">
                          <Star className="h-3 w-3 fill-current" />
                          {rev.stars}.0
                        </span>
                      </button>
                    ))}
                  </div>
                )
              ) : data.followers.length === 0 ? (
                <p className="text-xs text-[#6b657d]">No accepted followers yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.followers.map((fol) => (
                    <div
                      key={fol.id}
                      className="flex items-center justify-between rounded-xl bg-[#f8f9fc] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(fol.id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <AvatarArt avatarId={fol.avatarId} nickname={fol.nickname} size={34} />
                        <div>
                          <p className="text-xs font-extrabold text-[#161224] hover:underline">{fol.nickname}</p>
                          <p className="text-[11px] text-[#6b657d]">{fol.publicHandle}</p>
                        </div>
                      </button>
                      {isSelf && (
                        <button
                          type="button"
                          onClick={() => handleRemoveFollower(fol.id)}
                          className="text-[11px] font-bold text-[#e11d48] hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Call Actions (Callers only — Girls receive calls only) */}
            {!isSelf &&
              viewerGender !== 'FEMALE' &&
              data.profile.gender === 'FEMALE' &&
              (data.profile.acceptsAudio || data.profile.acceptsVideo) && (
                <div className="flex items-stretch gap-2.5 pt-1">
                  {data.profile.acceptsAudio && (
                    <button
                      type="button"
                      disabled={!data.profile.isOnline || data.profile.isBusy}
                      onClick={() => {
                        onClose();
                        onStartCall(data.profile.id, 'AUDIO');
                      }}
                      className="btn-press flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#6d28d9] bg-[#6d28d9] py-3 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      <span>Audio</span>
                    </button>
                  )}
                  {data.profile.acceptsVideo && (
                    <button
                      type="button"
                      disabled={!data.profile.isOnline || data.profile.isBusy}
                      onClick={() => {
                        onClose();
                        onStartCall(data.profile.id, 'VIDEO');
                      }}
                      className="btn-press flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#6d28d9] bg-[#f3eeff] py-3 text-xs font-extrabold text-[#6d28d9] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Video className="h-4 w-4 shrink-0" />
                      <span>Video Call</span>
                    </button>
                  )}
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}

export function FollowRequestsModal({
  token,
  onClose,
  onOpenProfile,
  onChanged,
  notify,
}: {
  token: string;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const [requests, setRequests] = useState<FollowRequestEntry[]>([]);
  const [followers, setFollowers] = useState<FollowRequestEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'requests' | 'followers'>('requests');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ requests: FollowRequestEntry[]; followers: FollowRequestEntry[] }>(
        '/api/profiles/me/follow-requests',
        {},
        token
      );
      setRequests(res.requests || []);
      setFollowers(res.followers || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load follow requests');
    } finally {
      setLoading(false);
    }
  }, [token, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (followerId: string, accept: boolean) => {
    try {
      await apiFetch(
        `/api/profiles/follow-requests/${followerId}/respond`,
        { method: 'POST', body: JSON.stringify({ action: accept ? 'ACCEPT' : 'REJECT' }) },
        token
      );
      notify(accept ? 'Follow request accepted!' : 'Declined request');
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed');
    }
  };

  const removeFollower = async (followerId: string) => {
    try {
      await apiFetch(`/api/profiles/followers/${followerId}`, { method: 'DELETE' }, token);
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161224]/55 p-4 backdrop-blur-sm">
      <div className="animate-modal-pop max-h-[88vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[26px] border border-[#e9e5f2] bg-[#f8f9fc] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#e9e5f2] pb-3">
          <h3 className="text-base font-extrabold text-[#161224]">Follow Requests &amp; Followers</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close follow requests"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e9e5f2] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`rounded-xl py-2 text-xs font-extrabold ${
              tab === 'requests' ? 'bg-[#161224] text-white' : 'bg-white text-[#6b657d]'
            }`}
          >
            Requests ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('followers')}
            className={`rounded-xl py-2 text-xs font-extrabold ${
              tab === 'followers' ? 'bg-[#161224] text-white' : 'bg-white text-[#6b657d]'
            }`}
          >
            Followers ({followers.length})
          </button>
        </div>

        {loading ? (
          <p className="py-10 text-center text-xs text-[#6b657d]">Loading…</p>
        ) : tab === 'requests' ? (
          requests.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-center text-xs text-[#6b657d]">No pending follow requests.</p>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div key={r.profile.id} className="rounded-2xl border border-[#e9e5f2] bg-white p-4">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(r.profile.id)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarArt avatarId={r.profile.avatarId} nickname={r.profile.nickname} size={44} />
                      <div>
                        <p className="text-sm font-extrabold text-[#161224]">{r.profile.nickname}</p>
                        <p className="text-[11px] font-semibold text-[#6d28d9]">
                          {r.profile.publicHandle} · View Profile →
                        </p>
                      </div>
                    </div>
                  </button>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] font-bold text-[#5b21b6]">
                    <span className="rounded-full bg-[#f3eeff] px-2.5 py-0.5">
                      Audio: {formatTalkTimeSeconds(r.audioSeconds)}
                    </span>
                    <span className="rounded-full bg-[#f3eeff] px-2.5 py-0.5">
                      Video: {formatTalkTimeSeconds(r.videoSeconds)}
                    </span>
                    <span className="rounded-full bg-[#fffbeb] px-2.5 py-0.5 text-[#b45309]">
                      {r.ratingAvg !== null ? `★ ${r.ratingAvg.toFixed(1)} (${r.ratingCount})` : 'New Member'}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => respond(r.profile.id, true)}
                      className="btn-press flex-1 rounded-xl bg-[#10b981] py-2 text-xs font-extrabold text-white"
                    >
                      <Check className="mr-1 inline h-3.5 w-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => respond(r.profile.id, false)}
                      className="btn-press flex-1 rounded-xl border border-[#fecdd3] bg-[#fff1f2] py-2 text-xs font-extrabold text-[#e11d48]"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : followers.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-xs text-[#6b657d]">No accepted followers yet.</p>
        ) : (
          <div className="space-y-2.5">
            {followers.map((f) => (
              <div
                key={f.profile.id}
                className="flex items-center justify-between rounded-2xl border border-[#e9e5f2] bg-white p-3.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(f.profile.id)}
                  className="flex items-center gap-3 text-left"
                >
                  <AvatarArt avatarId={f.profile.avatarId} nickname={f.profile.nickname} size={40} />
                  <div>
                    <p className="text-xs font-extrabold text-[#161224]">{f.profile.nickname}</p>
                    <p className="text-[11px] text-[#6b657d]">{f.profile.publicHandle}</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeFollower(f.profile.id)}
                  className="text-xs font-bold text-[#e11d48] hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SparkComposerModal({
  token,
  onClose,
  onPosted,
  notify,
}: {
  token: string;
  onClose: () => void;
  onPosted: () => void;
  notify: (msg: string) => void;
}) {
  const [mediaType, setMediaType] = useState<'TEXT' | 'AUDIO' | 'IMAGE' | 'VIDEO'>('TEXT');
  const [caption, setCaption] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [videoMeta, setVideoMeta] = useState('');
  const [bgTone, setBgTone] = useState<'plum' | 'rose' | 'emerald' | 'night'>('plum');
  const [submitting, setSubmitting] = useState(false);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeProfilePhoto(file);
      setMediaUrl(dataUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to resize photo');
    }
  };

  const handleVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('Video exceeds 10 MB limit. Please upload a clip under 60s.');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read video file'));
        reader.readAsDataURL(file);
      });
      const durationSecs = await new Promise<number>((resolve) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
        v.onerror = () => resolve(0);
        v.src = dataUrl;
      });
      if (durationSecs > 62) {
        notify('Please choose a video up to 60 seconds long.');
        return;
      }
      setMediaUrl(dataUrl);
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      setVideoMeta(durationSecs > 0 ? `${Math.round(durationSecs)}s · ${mb} MB` : `${mb} MB`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load video');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(
        '/api/profiles/sparks',
        {
          method: 'POST',
          body: JSON.stringify({
            mediaType,
            caption: caption.trim(),
            mediaUrl: mediaType === 'TEXT' ? undefined : mediaUrl,
            bgTone,
          }),
        },
        token
      );
      notify('Private Vibe posted for 24h!');
      onPosted();
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to post Vibe');
    } finally {
      setSubmitting(false);
    }
  };

  const themeGradient =
    bgTone === 'rose'
      ? 'from-[#881337] to-[#e11d48]'
      : bgTone === 'emerald'
        ? 'from-[#064e3b] to-[#059669]'
        : bgTone === 'night'
          ? 'from-[#0f0a1e] to-[#312e81]'
          : 'from-[#281a52] to-[#6d28d9]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161224]/55 p-4 backdrop-blur-sm">
      <div className="animate-modal-pop max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-[#e9e5f2] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${themeGradient} text-white`}>
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#161224]">Post a Private Vibe</h3>
              <p className="text-[11px] text-[#6b657d]">24h private status · Approved followers only</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e9e5f2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[#f3eeff] p-1">
            {(
              [
                { id: 'TEXT', label: 'Mood', icon: <Sparkles className="h-3.5 w-3.5" /> },
                { id: 'AUDIO', label: 'Voice', icon: <Mic className="h-3.5 w-3.5" /> },
                { id: 'IMAGE', label: 'Photo', icon: <Camera className="h-3.5 w-3.5" /> },
                { id: 'VIDEO', label: '60s Video', icon: <Video className="h-3.5 w-3.5" /> },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMediaType(m.id);
                  setMediaUrl('');
                  setVideoMeta('');
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition ${
                  mediaType === m.id ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6b657d]'
                }`}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>

          {mediaType === 'TEXT' && (
            <div className={`rounded-2xl bg-gradient-to-br ${themeGradient} p-4 text-center text-white shadow-md`}>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
                <Lock className="h-2.5 w-2.5" /> 24h Private Vibe Preview
              </span>
              <p className="mt-3 line-clamp-3 text-sm font-extrabold">
                {caption.trim() || 'Your Vibe story preview appears here...'}
              </p>
            </div>
          )}

          {mediaType === 'AUDIO' && (
            <div className="rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
              <VoiceRecorderButton
                value={mediaUrl || null}
                onChange={(dataUrl) => setMediaUrl(dataUrl || '')}
              />
            </div>
          )}

          {mediaType === 'IMAGE' && (
            mediaUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-[#e9e5f2]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl} alt="Vibe preview" className="h-44 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setMediaUrl('')}
                  className="absolute right-2.5 top-2.5 rounded-full bg-black/65 p-1.5 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-[#6d28d9]/30 bg-[#f3eeff]/60 p-4 text-center text-xs font-extrabold text-[#5b21b6]">
                  <Camera className="mb-1.5 h-5 w-5" />
                  Live Camera
                  <span className="mt-0.5 text-[10px] font-semibold text-[#6b657d]">Snap photo now</span>
                  <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-center text-xs font-extrabold text-[#161224]">
                  <ImageIcon className="mb-1.5 h-5 w-5 text-[#6d28d9]" />
                  Gallery
                  <span className="mt-0.5 text-[10px] font-semibold text-[#6b657d]">Choose saved</span>
                  <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                </label>
              </div>
            )
          )}

          {mediaType === 'VIDEO' && (
            mediaUrl ? (
              <div className="relative overflow-hidden rounded-2xl bg-[#140d24]">
                <video controls src={mediaUrl} className="max-h-48 w-full object-contain" />
                {videoMeta && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    60s Video · {videoMeta}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl('');
                    setVideoMeta('');
                  }}
                  className="absolute right-2.5 top-2.5 rounded-full bg-black/65 p-1.5 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-[#6d28d9]/30 bg-[#f3eeff]/60 p-4 text-center text-xs font-extrabold text-[#5b21b6]">
                  <Video className="mb-1.5 h-5 w-5" />
                  Record Video
                  <span className="mt-0.5 text-[10px] font-semibold text-[#6b657d]">Live cam · max 60s</span>
                  <input type="file" accept="video/mp4,video/webm,video/quicktime" capture="environment" onChange={handleVideo} className="hidden" />
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-center text-xs font-extrabold text-[#161224]">
                  <Video className="mb-1.5 h-5 w-5 text-[#6d28d9]" />
                  Upload Video
                  <span className="mt-0.5 text-[10px] font-semibold text-[#6b657d]">Up to 60s · 10 MB</span>
                  <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleVideo} className="hidden" />
                </label>
              </div>
            )
          )}

          <textarea
            rows={mediaType === 'TEXT' ? 3 : 2}
            maxLength={220}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={mediaType === 'TEXT' ? 'Write your Vibe mood / status...' : 'Caption (optional)'}
            className="w-full rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-3 text-xs font-semibold text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#6b657d]">Background Theme</span>
            <div className="flex items-center gap-2">
              {(['plum', 'rose', 'emerald', 'night'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-label={`Background theme ${t}`}
                  onClick={() => setBgTone(t)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-white ring-offset-2 transition ${
                    t === 'plum'
                      ? 'bg-[#6d28d9]'
                      : t === 'rose'
                        ? 'bg-[#e11d48]'
                        : t === 'emerald'
                          ? 'bg-[#059669]'
                          : 'bg-[#161224]'
                  } ${bgTone === t ? 'ring-2 ring-[#161224]' : ''}`}
                >
                  {bgTone === t && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-press w-full rounded-2xl bg-[#6d28d9] py-3 text-xs font-extrabold text-white"
          >
            {submitting ? 'Posting…' : 'Post Private Vibe'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function SparksViewerModal({
  token,
  meId,
  host,
  sparks,
  initialIndex = 0,
  onClose,
  onOpenProfile,
  onDeleted,
}: {
  token: string;
  meId: string;
  host: PublicProfile;
  sparks: SparkItem[];
  initialIndex?: number;
  onClose: () => void;
  onOpenProfile: () => void;
  onDeleted: () => void;
}) {
  const [idx, setIdx] = useState(initialIndex);
  const spark = sparks[idx];
  const isMine = meId === host.id;
  const [myReaction, setMyReaction] = useState<string | null>(spark?.myReaction ?? null);
  const [reactions, setReactions] = useState<Array<{ emoji: string; count: number }>>(spark?.reactions ?? []);
  const [reactionCount, setReactionCount] = useState<number>(spark?.reactionCount ?? 0);

  useEffect(() => {
    if (!spark) return;
    setMyReaction(spark.myReaction ?? null);
    setReactions(spark.reactions ?? []);
    setReactionCount(spark.reactionCount ?? 0);
    apiFetch(`/api/profiles/sparks/${spark.id}/view`, { method: 'POST' }, token).catch(() => undefined);
  }, [spark, token]);

  if (!spark) return null;

  const handleReact = async (emoji: string) => {
    const res = await apiFetch<{
      myReaction: string | null;
      reactionCount: number;
      reactions: Array<{ emoji: string; count: number }>;
    }>(
      `/api/profiles/sparks/${spark.id}/react`,
      { method: 'POST', body: JSON.stringify({ emoji }) },
      token
    ).catch(() => null);
    if (res) {
      setMyReaction(res.myReaction);
      setReactionCount(res.reactionCount);
      setReactions(res.reactions);
    }
  };

  const toneClass =
    spark.bgTone === 'rose'
      ? 'from-[#881337] to-[#e11d48]'
      : spark.bgTone === 'emerald'
        ? 'from-[#064e3b] to-[#059669]'
        : spark.bgTone === 'night'
          ? 'from-[#0f0a1e] to-[#312e81]'
          : 'from-[#281A52] to-[#6d28d9]';

  const handleDelete = async () => {
    await apiFetch(`/api/profiles/sparks/${spark.id}`, { method: 'DELETE' }, token).catch(() => undefined);
    onDeleted();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        className={`relative flex h-[78vh] w-full max-w-md flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br p-5 text-white shadow-2xl ${toneClass}`}
      >
        <div className="space-y-3">
          <div className="flex gap-1">
            {sparks.map((s, i) => (
              <div
                key={s.id}
                className={`h-1 flex-1 rounded-full ${i <= idx ? 'bg-white' : 'bg-white/30'}`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between">
            <button type="button" onClick={onOpenProfile} className="flex items-center gap-2.5 text-left">
              <AvatarArt avatarId={host.avatarId} nickname={host.nickname} size={36} />
              <div>
                <p className="text-sm font-extrabold">{host.nickname}</p>
                <p className="text-[10px] text-white/80">✨ Private Vibe</p>
              </div>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenProfile}
                className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold hover:bg-white/25"
              >
                View Profile
              </button>
              {isMine && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="rounded-full bg-white/15 p-1.5 hover:bg-rose-500/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
          {spark.mediaType === 'IMAGE' && spark.mediaUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={spark.mediaUrl} alt="Spark" className="max-h-72 rounded-2xl object-contain" />
          )}
          {spark.mediaType === 'VIDEO' && spark.mediaUrl && (
            <video controls autoPlay playsInline src={spark.mediaUrl} className="max-h-72 w-full rounded-2xl bg-black" />
          )}
          {spark.mediaType === 'AUDIO' && spark.mediaUrl && (
            <audio controls autoPlay src={spark.mediaUrl} className="w-full max-w-xs" />
          )}
          {spark.caption && (
            <p className={spark.mediaType === 'TEXT' ? 'text-xl font-extrabold leading-relaxed' : 'text-sm font-semibold'}>
              {spark.caption}
            </p>
          )}
        </div>

        <div className="space-y-3">
          {!isMine ? (
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-1.5 backdrop-blur-sm">
                {(['❤️', '🔥', '😍', '👏', '😂', '✨'] as const).map((emoji) => {
                  const selected = myReaction === emoji;
                  const count = reactions.find((r) => r.emoji === emoji)?.count ?? 0;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleReact(emoji)}
                      className={`btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-base transition ${
                        selected ? 'bg-white text-[#161224]' : 'hover:bg-white/20'
                      }`}
                    >
                      <span>{emoji}</span>
                      {count > 0 && <span className="text-[11px] font-extrabold">{count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : reactions.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-1.5">
              {reactions.map((r) => (
                <span key={r.emoji} className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-extrabold">
                  {r.emoji} {r.count}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="rounded-full bg-white/15 p-2 disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            {isMine ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                <Eye className="h-3.5 w-3.5" /> Seen by {spark.viewCount ?? 0} · {reactionCount} reactions
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80">
                <Heart className="h-3 w-3" /> Private 24h Vibe
              </span>
            )}
            <button
              type="button"
              onClick={() => (idx + 1 < sparks.length ? setIdx((i) => i + 1) : onClose())}
              className="rounded-full bg-white/15 p-2"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
