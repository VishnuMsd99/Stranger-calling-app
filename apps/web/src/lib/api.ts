export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface SelfProfile {
  id: string;
  publicHandle: string;
  nickname: string;
  gender: 'MALE' | 'FEMALE';
  role: 'CALLER' | 'HOST' | 'ADMIN';
  languages: string[];
  moods: string[];
  avatarId: string;
  bio: string;
  voiceIntroUrl: string | null;
  isVerifiedHost: boolean;
  trustScore: number;
  isOnline: boolean;
  isBusy: boolean;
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
  voiceIntroUrl: string | null;
  isVerifiedHost: boolean;
  trustScore: number;
  isOnline: boolean;
  isBusy: boolean;
}

export interface MediaSessionInfo {
  mode: 'livekit' | 'webrtc-relay';
  roomName: string;
  livekitUrl: string | null;
  token: string | null;
}

export interface ActiveCallSession {
  callId: string;
  roomName: string;
  callType: 'AUDIO' | 'VIDEO';
  peer: PublicProfile;
  media: MediaSessionInfo;
  freeVibeCheckSeconds: number;
  isInitiator: boolean;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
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
