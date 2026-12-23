export type Gender = 'MALE' | 'FEMALE';
export type UserRole = 'CALLER' | 'HOST' | 'ADMIN';
export type KycStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type CallType = 'AUDIO' | 'VIDEO';
export type MatchMode = 'ROULETTE' | 'DIRECT';

export interface UserRow {
  id: string;
  phone: string;
  public_handle: string;
  nickname: string;
  gender: Gender;
  role: UserRole;
  languages: string;
  moods: string;
  avatar_id: string;
  bio: string;
  availability_hours?: string;
  voice_intro_url: string | null;
  is_verified_host: number;
  kyc_status: KycStatus;
  coin_balance: number;
  host_earnings_paise: number;
  trust_score: number;
  is_online: number;
  is_busy: number;
  accepts_audio?: number;
  accepts_video?: number;
  is_banned: number;
  terms_accepted_at: string | null;
  is_18_plus_confirmed: number;
  deleted_at: string | null;
  created_at: string;
}

/**
 * Strictly redacted profile safe to send to other strangers.
 * Never includes phone number, real identity, or financial balances.
 */
export interface PublicProfile {
  id: string;
  publicHandle: string;
  nickname: string;
  gender: Gender;
  role: UserRole;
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
  acceptsAudio: boolean;
  acceptsVideo: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  completedCalls?: number;
  topVibeTag?: string;
}

export interface SelfProfile extends PublicProfile {
  phone?: string;
  kycStatus: KycStatus;
  coinBalance: number;
  hostEarningsPaise: number;
  is18PlusConfirmed: boolean;
  termsAcceptedAt: string | null;
}

export function safeJsonParseArray(raw: string | null | undefined, fallback: string[] = []): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export function toPublicProfile(row: UserRow): PublicProfile {
  return {
    id: row.id,
    publicHandle: row.public_handle,
    nickname: row.nickname,
    gender: row.gender,
    role: row.role,
    languages: safeJsonParseArray(row.languages, ['ml', 'en']),
    moods: safeJsonParseArray(row.moods, ['Chill Talk']),
    avatarId: row.avatar_id,
    bio: row.bio,
    availabilityHours: row.availability_hours || '',
    voiceIntroUrl: row.voice_intro_url,
    isVerifiedHost: Boolean(row.is_verified_host),
    trustScore: Number(row.trust_score),
    isOnline: Boolean(row.is_online),
    isBusy: Boolean(row.is_busy),
    acceptsAudio: row.accepts_audio === undefined || row.accepts_audio === null ? true : Boolean(row.accepts_audio),
    acceptsVideo: row.accepts_video === undefined || row.accepts_video === null ? true : Boolean(row.accepts_video),
  };
}

export function toSelfProfile(row: UserRow): SelfProfile {
  return {
    ...toPublicProfile(row),
    phone: row.phone,
    kycStatus: row.kyc_status,
    coinBalance: Number(row.coin_balance),
    hostEarningsPaise: Number(row.host_earnings_paise),
    is18PlusConfirmed: Boolean(row.is_18_plus_confirmed),
    termsAcceptedAt: row.terms_accepted_at,
  };
}
