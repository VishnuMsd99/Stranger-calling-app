export function getApiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return window.location.origin;
  }
  return 'http://localhost:4000';
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface SelfProfile {
  id: string;
  phone?: string;
  publicHandle: string;
  nickname: string;
  gender: 'MALE' | 'FEMALE';
  role: 'CALLER' | 'HOST' | 'ADMIN';
  languages: string[];
  moods: string[];
  avatarId: string;
  bio: string;
  availabilityHours?: string;
  voiceIntroUrl: string | null;
  isVerifiedHost: boolean;
  trustScore: number;
  isOnline: boolean;
  isBusy: boolean;
  acceptsAudio?: boolean;
  acceptsVideo?: boolean;
  kycStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  coinBalance: number;
  hostEarningsPaise: number;
  is18PlusConfirmed: boolean;
  termsAcceptedAt: string | null;
}

export interface PublicProfile {
  id: string;
  publicHandle: string;
  nickname: string;
  gender: 'MALE' | 'FEMALE';
  role: 'CALLER' | 'HOST' | 'ADMIN';
  languages: string[];
  moods: string[];
  avatarId: string;
  bio: string;
  availabilityHours?: string;
  voiceIntroUrl: string | null;
  isVerifiedHost: boolean;
  trustScore: number;
  isOnline: boolean;
  isBusy: boolean;
  acceptsAudio?: boolean;
  acceptsVideo?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  completedCalls?: number;
  topVibeTag?: string;
}

export interface MediaSessionInfo {
  mode: 'livekit' | 'webrtc-relay';
  roomName: string;
  livekitUrl: string | null;
  token: string | null;
  iceServers?: RTCIceServer[];
}

export interface ActiveCallSession {
  callId: string;
  roomName: string;
  callType: 'AUDIO' | 'VIDEO';
  topic?: string;
  matchMode?: string;
  language?: string;
  peer: PublicProfile;
  media: MediaSessionInfo;
  freeVibeCheckSeconds: number;
  ratePerMin?: number;
  callStatus?: 'RINGING' | 'ACTIVE' | 'ENDED' | 'KILLED';
  durationSeconds?: number;
  isInitiator: boolean;
}

export interface CallEndSummary {
  callId: string;
  callType: 'AUDIO' | 'VIDEO';
  topic: string;
  language: string;
  peer: PublicProfile;
  durationSeconds: number;
  coinsSpent: number;
  hostEarnedPaise: number;
  freeVibeCheckSeconds: number;
  reason?: string;
}

export interface RecentCallItem {
  callId: string;
  callType: 'AUDIO' | 'VIDEO';
  matchMode: string;
  status: string;
  durationSeconds: number;
  coinsCharged: number;
  hostEarnedPaise: number;
  startedAt: string;
  endedAt: string | null;
  endReason: string | null;
  isInitiator: boolean;
  isFavorite: boolean;
  peer: PublicProfile;
}

export interface FavoriteProfile extends PublicProfile {
  favoritedAt: string;
  note?: string;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiUrl()}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}
