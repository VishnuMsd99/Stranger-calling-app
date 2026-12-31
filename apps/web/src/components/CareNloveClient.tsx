'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Coins,
  Download,
  EyeOff,
  FileText,
  Gift,
  Globe,
  Heart,
  Languages,
  Lock,
  LogOut,
  Mic,
  Phone,
  PhoneCall,
  PhoneIncoming,
  Pin,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  User,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { AvatarArt, BrandWordmark, resizeProfilePhoto, VoiceWave, WaveMarkLogo } from '@/components/AvatarArt';
const ActiveCallStage = dynamic(() => import('@/components/ActiveCallStage'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] text-xs font-bold text-[#6845d7]">
      Preparing encrypted call stage…
    </div>
  ),
});
const HostEarningsCalculator = dynamic(
  () => import('@/components/EarningsCalculator').then((m) => m.HostEarningsCalculator),
  { ssr: false }
);
const PostCallReceipt = dynamic(
  () => import('@/components/PostCallReceipt').then((m) => m.PostCallReceipt),
  { ssr: false }
);
import { VoiceRecorderButton } from '@/components/VoiceRecorderButton';
import {
  FollowRequestsModal,
  HostSparksManagerCard,
  LockedSparkModal,
  SparkComposerModal,
  SparkFeedEntry,
  SparkItem,
  SparksStripSection,
  SparksViewerModal,
  UserProfileModal,
} from '@/components/SparksAndProfileModals';
import {
  ActiveCallSession,
  apiFetch,
  CallEndSummary,
  FavoriteProfile,
  getApiUrl,
  PublicProfile,
  RecentCallItem,
  SelfProfile,
} from '@/lib/api';
import { GENERATED_ALIASES, getTopicDeck } from '@/lib/prompts';

interface LanguageMeta {
  code: string;
  label: string;
  native: string;
}

interface CoinPack {
  id: string;
  title: string;
  coins: number;
  bonusCoins: number;
  totalCoins: number;
  priceInrPaise: number;
  priceInr: number;
  originalPriceInrPaise?: number;
  originalPriceInr?: number | null;
}

interface WalletSummary {
  coinBalance: number;
  hostEarningsPaise: number;
  minPayoutPaise: number;
  isFirstRechargeAvailable?: boolean;
  dailyCheckin?: {
    checkedInToday: boolean;
    streakDays: number;
    nextRewardCoins: number;
  };
  dailyStreak?: {
    todayMinutes: number;
    targetMinutes: number;
    bonusPaise: number;
    claimedToday: boolean;
    canClaim: boolean;
  } | null;
  transactions: Array<{
    id: string;
    tx_type: string;
    amount: number;
    description: string;
    created_at: string;
    ledger_type: string;
  }>;
  payouts: Array<{
    id: string;
    gross_paise: number;
    tds_paise: number;
    net_paise: number;
    status: string;
    upi_id: string;
    created_at: string;
  }>;
}

interface ReferralSummary {
  inviteCode: string;
  invitedCount: number;
  totalCoinsEarned: number;
  hasRedeemedInvite: boolean;
}

interface ReconnectInvite {
  id: string;
  callId: string;
  topic: string;
  language: string;
  status: 'PENDING' | 'MUTUAL';
  expiresAt: string;
  peer: PublicProfile;
}

interface SafetyOverview {
  reports: Array<{
    id: string;
    reported_nickname: string;
    reason: string;
    status: string;
    created_at: string;
  }>;
  blocks: Array<{
    blocked_id: string;
    nickname: string;
    public_handle: string;
    avatar_id: string;
    created_at: string;
  }>;
}

interface LeaderboardHost {
  id: string;
  publicHandle: string;
  nickname: string;
  avatarId: string;
  languages: string[];
  isOnline: boolean;
  isBusy: boolean;
  weeklyMinutes: number;
  ratingAvg: number | null;
  ratingCount: number;
  rank: number;
  badge: string;
}

interface SupportTicketItem {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
}

type TabKey = 'meet' | 'again' | 'favorites' | 'wallet' | 'me';

interface SavedAccount {
  userId: string;
  phone: string;
  nickname: string;
  gender: 'MALE' | 'FEMALE';
  avatarId: string;
  token: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';
const GOOGLE_WEB_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  '882201417228-or9mlh9fsidg0e5aff2inio16pk16pop.apps.googleusercontent.com';
const ANDROID_APP_URL =
  process.env.NEXT_PUBLIC_ANDROID_APP_URL ||
  'https://play.google.com/store/apps/details?id=com.webtooliner.webtooliner_mobile';
const AVATAR_OPTIONS = ['avatar-1', 'avatar-lotus', 'avatar-moon', 'avatar-star', 'avatar-wave', 'avatar-petal'];
const SAVED_ACCOUNTS_KEY = 'app_saved_accounts';
const DEFAULT_INDIAN_LANGUAGES: LanguageMeta[] = [
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
  { code: 'as', label: 'Assamese', native: 'অসমীয়া' },
  { code: 'kok', label: 'Konkani', native: 'कोंकणी' },
  { code: 'mai', label: 'Maithili', native: 'मैथिली' },
  { code: 'mni', label: 'Manipuri', native: 'মৈতৈলোন্' },
  { code: 'ks', label: 'Kashmiri', native: 'कॉशुर' },
  { code: 'ne', label: 'Nepali', native: 'नेपाली' },
  { code: 'sa', label: 'Sanskrit', native: 'संस्कृतम्' },
  { code: 'sat', label: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ' },
  { code: 'sd', label: 'Sindhi', native: 'سنڌي' },
  { code: 'brx', label: 'Bodo', native: "बर'" },
  { code: 'doi', label: 'Dogri', native: 'डोगरी' },
];

function readSavedAccounts(): SavedAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

export default function CareNloveClient({ seoLanding }: { seoLanding?: React.ReactNode }) {
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [truecallerPartnerKey, setTruecallerPartnerKey] = useState(
    process.env.NEXT_PUBLIC_TRUECALLER_PARTNER_KEY || ''
  );
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<SelfProfile | null>(null);
  const meRef = useRef<SelfProfile | null>(null);
  meRef.current = me;
  const [tab, setTab] = useState<TabKey>('meet');
  const [toast, setToast] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [webLoginOpen, setWebLoginOpen] = useState(false);
  const [appDownloadOpen, setAppDownloadOpen] = useState(false);
  const [strangerSimMode, setStrangerSimMode] = useState<'AUDIO' | 'VIDEO'>('AUDIO');
  const [strangerSimLang, setStrangerSimLang] = useState('ml');
  const [strangerSearching, setStrangerSearching] = useState(false);

  // Onboarding / Auth state
  const [phone, setPhone] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpResendsRemaining, setOtpResendsRemaining] = useState(2);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [confirm18Plus, setConfirm18Plus] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [truecallerBusy, setTruecallerBusy] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy' | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  // Discovery / Meet state
  const [languages, setLanguages] = useState<LanguageMeta[]>(DEFAULT_INDIAN_LANGUAGES);
  const [moods, setMoods] = useState<string[]>(['Chill Talk', 'Films', 'Football', 'Music', 'English practice']);
  const [rates, setRates] = useState({
    audioCoinsPerMin: 60,
    videoCoinsPerMin: 300,
    genderFilterCoins: 5,
    freeVibeCheckSeconds: 15,
  });
  const [selectedLang, setSelectedLang] = useState('ml');
  const [hostFilterLang, setHostFilterLang] = useState('');
  const [showLanguageGate, setShowLanguageGate] = useState(false);
  const [langGateSelection, setLangGateSelection] = useState('ml');
  const [langSearch, setLangSearch] = useState('');
  const [savingLang, setSavingLang] = useState(false);
  const [selectedMood, setSelectedMood] = useState('Chill Talk');
  const [promptIdx, setPromptIdx] = useState(0);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [twoTakePreviewOpen, setTwoTakePreviewOpen] = useState(false);
  const [twoTakeChoice, setTwoTakeChoice] = useState<number | null>(null);
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [teaBreakReminder, setTeaBreakReminder] = useState(false);
  const [bannerSlide, setBannerSlide] = useState(0);
  const [hideHostOfferBar, setHideHostOfferBar] = useState(false);
  const [offerSlideIdx, setOfferSlideIdx] = useState(0);

  const [rouletteCallType, setRouletteCallType] = useState<'AUDIO' | 'VIDEO'>('AUDIO');
  const [preferredGender, setPreferredGender] = useState<'ANY' | 'FEMALE'>('FEMALE');
  const [searchingRoulette, setSearchingRoulette] = useState(false);
  const [queueWaitSec, setQueueWaitSec] = useState(0);
  const [hosts, setHosts] = useState<PublicProfile[]>([]);
  const [playingHostId, setPlayingHostId] = useState<string | null>(null);

  // Reconnects, Recent Calls, Favorites & Safety Centre state
  const [reconnects, setReconnects] = useState<ReconnectInvite[]>([]);
  const [recentCalls, setRecentCalls] = useState<RecentCallItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteProfile[]>([]);
  const [editingNoteUserId, setEditingNoteUserId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [savingPinNote, setSavingPinNote] = useState(false);
  const [safetyOverview, setSafetyOverview] = useState<SafetyOverview>({ reports: [], blocks: [] });

  // Wallet / Studio / KYC / Rewards / Appeal state
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(null);
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [claimingReferral, setClaimingReferral] = useState(false);
  const [claimingCheckin, setClaimingCheckin] = useState(false);
  const [claimingStreak, setClaimingStreak] = useState(false);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealIdentifier, setAppealIdentifier] = useState('');
  const [appealMessage, setAppealMessage] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);
  const [watchingFreeIds, setWatchingFreeIds] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardHost[]>([]);
  const [announcement, setAnnouncement] = useState<{ text: string; active: boolean }>({ text: '', active: false });
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [claimingPromo, setClaimingPromo] = useState(false);
  const [sparksFeed, setSparksFeed] = useState<SparkFeedEntry[]>([]);
  const [pendingFollowRequestsCount, setPendingFollowRequestsCount] = useState(0);
  const [profileModalUserId, setProfileModalUserId] = useState<string | null>(null);
  const [lockedSparkEntry, setLockedSparkEntry] = useState<SparkFeedEntry | null>(null);
  const [followRequestsModalOpen, setFollowRequestsModalOpen] = useState(false);
  const [sparkComposerOpen, setSparkComposerOpen] = useState(false);
  const [sparkViewerState, setSparkViewerState] = useState<{
    host: PublicProfile;
    sparks: SparkItem[];
    initialIndex: number;
  } | null>(null);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);
  const [supportCategory, setSupportCategory] = useState<
    'Payment / Coins' | 'Host KYC / Payout' | 'Call Quality' | 'Account / Other'
  >('Payment / Coins');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [kycSelfieUrl, setKycSelfieUrl] = useState('');
  const [kycVoiceUrl, setKycVoiceUrl] = useState('');
  const [uploadingKycSelfie, setUploadingKycSelfie] = useState(false);
  const [kycUpiId, setKycUpiId] = useState('');
  const [kycPan, setKycPan] = useState('');
  const [withdrawRupees, setWithdrawRupees] = useState('1200');
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);

  // Profile editor & Me section state
  const [meTabSection, setMeTabSection] = useState<'profile' | 'safety'>('profile');
  const [notifPerm, setNotifPerm] = useState<'default' | 'granted' | 'denied'>('default');
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);
  const [editNickname, setEditNickname] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvailabilityHours, setEditAvailabilityHours] = useState('');
  const [editAvatar, setEditAvatar] = useState('avatar-1');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const introAudioRef = useRef<HTMLAudioElement | null>(null);

  // Call, incoming & receipt state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  activeCallRef.current = activeCall;
  const [callReceipt, setCallReceipt] = useState<CallEndSummary | null>(null);
  const [incomingCall, setIncomingCall] = useState<ActiveCallSession | null>(null);
  const incomingCallRef = useRef<ActiveCallSession | null>(null);
  incomingCallRef.current = incomingCall;
  const [hostsRotation, setHostsRotation] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const prevOnlineFavIdsRef = useRef<Set<string> | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const announceSavedOnline = useCallback(
    (user: Pick<PublicProfile, 'id' | 'nickname'>) => {
      const isFemale = meRef.current?.gender === 'FEMALE';
      const msg = isFemale
        ? `Pinned caller ${user.nickname} is online now!`
        : `Favorite host ${user.nickname} is online now!`;
      notify(msg);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(msg, {
            body: `Open ${appName} to talk with ${user.nickname} right away.`,
            tag: `saved-online-${user.id}`,
          });
        } catch {
          // Ignore browser Notification API error
        }
      }
    },
    [notify, appName]
  );

  const rememberAccount = useCallback((authToken: string, profile: SelfProfile) => {
    if (typeof window === 'undefined') return;
    const entry: SavedAccount = {
      userId: profile.id,
      phone: profile.phone || '',
      nickname: profile.nickname,
      gender: profile.gender,
      avatarId: profile.avatarId || 'avatar-1',
      token: authToken,
    };
    const next = [entry, ...readSavedAccounts().filter((a) => a.userId !== profile.id)].slice(0, 4);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    setSavedAccounts(next);
  }, []);

  const loadSparksFeed = useCallback(async (authToken: string) => {
    try {
      const res = await apiFetch<{ feed: SparkFeedEntry[]; pendingFollowRequestsCount: number }>(
        '/api/profiles/sparks/feed',
        {},
        authToken
      );
      setSparksFeed(res.feed || []);
      setPendingFollowRequestsCount(res.pendingFollowRequestsCount || 0);
    } catch {
      // Ignore transient error
    }
  }, []);

  const refreshProfileAndData = useCallback(async (authToken: string) => {
    const [
      meRes,
      metaRes,
      hostsRes,
      packsRes,
      walletRes,
      refRes,
      reconnectRes,
      recentRes,
      favRes,
      safetyRes,
      lbRes,
      supportRes,
      sparksRes,
    ] = await Promise.all([
      apiFetch<{ user: SelfProfile }>('/api/auth/me', {}, authToken),
      apiFetch<{
        appName?: string;
        truecallerPartnerKey?: string;
        languages: LanguageMeta[];
        moods: string[];
        rates: typeof rates;
        announcement?: { text: string; active: boolean };
      }>('/api/discovery/meta'),
      apiFetch<{ hosts: PublicProfile[]; watchingFreeIds?: string[] }>('/api/discovery/hosts', {}, authToken),
      apiFetch<{ packs: CoinPack[] }>('/api/wallet/packs'),
      apiFetch<WalletSummary>('/api/wallet/summary', {}, authToken),
      apiFetch<ReferralSummary>('/api/auth/referral/summary', {}, authToken).catch(() => null),
      apiFetch<{ invites: ReconnectInvite[] }>('/api/calls/reconnects', {}, authToken).catch(() => ({ invites: [] })),
      apiFetch<{ calls: RecentCallItem[] }>('/api/calls/recent', {}, authToken).catch(() => ({ calls: [] })),
      apiFetch<{ favorites: FavoriteProfile[] }>('/api/calls/favorites', {}, authToken).catch(() => ({
        favorites: [],
      })),
      apiFetch<SafetyOverview>('/api/calls/safety/overview', {}, authToken).catch(() => ({ reports: [], blocks: [] })),
      apiFetch<{ leaderboard: LeaderboardHost[] }>('/api/discovery/leaderboard', {}, authToken).catch(() => ({
        leaderboard: [],
      })),
      apiFetch<{ tickets: SupportTicketItem[] }>('/api/auth/support', {}, authToken).catch(() => ({ tickets: [] })),
      apiFetch<{ feed: SparkFeedEntry[]; pendingFollowRequestsCount: number }>(
        '/api/profiles/sparks/feed',
        {},
        authToken
      ).catch(() => ({ feed: [], pendingFollowRequestsCount: 0 })),
    ]);
    setMe(meRes.user);
    setSparksFeed(sparksRes.feed || []);
    setPendingFollowRequestsCount(sparksRes.pendingFollowRequestsCount || 0);
    setEditNickname(meRes.user.nickname);
    setEditBio(meRes.user.bio || '');
    setEditAvailabilityHours(meRes.user.availabilityHours || '');
    setEditAvatar(meRes.user.avatarId || 'avatar-1');
    if (metaRes.appName) setAppName(metaRes.appName);
    if (metaRes.truecallerPartnerKey) setTruecallerPartnerKey(metaRes.truecallerPartnerKey);
    if (metaRes.announcement) setAnnouncement(metaRes.announcement);
    rememberAccount(authToken, meRes.user);
    setLanguages(metaRes.languages);
    const chosen = typeof window !== 'undefined' ? localStorage.getItem(`app_lang_chosen_${meRes.user.id}`) : null;
    const savedHostFilter = typeof window !== 'undefined' ? localStorage.getItem(`app_host_filter_${meRes.user.id}`) : null;
    if (chosen) {
      setSelectedLang(chosen);
      setHostFilterLang(savedHostFilter === 'ALL' ? '' : savedHostFilter || chosen);
      setLangGateSelection(chosen);
      setShowLanguageGate(false);
    } else {
      const initialCode = meRes.user.languages?.[0] || 'ml';
      setLangGateSelection(initialCode);
      setShowLanguageGate(true);
    }
    setMoods(metaRes.moods);
    setRates(metaRes.rates);
    setHosts(hostsRes.hosts);
    setWatchingFreeIds(hostsRes.watchingFreeIds || []);
    setPacks(packsRes.packs);
    setWalletSummary(walletRes);
    if (refRes) setReferralSummary(refRes);
    setReconnects(reconnectRes.invites);
    setRecentCalls(recentRes.calls);
    setFavorites(favRes.favorites);
    setSafetyOverview(safetyRes);
    setLeaderboard(lbRes.leaderboard);
    setSupportTickets(supportRes.tickets);
  }, [rememberAccount]);

  useEffect(() => {
    setSavedAccounts(readSavedAccounts());
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }
    const saved = localStorage.getItem('app_auth_token');
    if (saved) {
      setToken(saved);
      refreshProfileAndData(saved).catch(() => {
        localStorage.removeItem('app_auth_token');
        setToken(null);
      });
    } else {
      apiFetch<{
        appName?: string;
        truecallerPartnerKey?: string;
        languages: LanguageMeta[];
        moods: string[];
        rates: typeof rates;
      }>('/api/discovery/meta')
        .then((m) => {
          if (m.appName) setAppName(m.appName);
          if (m.truecallerPartnerKey) setTruecallerPartnerKey(m.truecallerPartnerKey);
          setLanguages(m.languages);
          setMoods(m.moods);
          setRates(m.rates);
        })
        .catch(() => undefined);
      apiFetch<{ hosts: PublicProfile[] }>('/api/discovery/hosts/preview')
        .then((d) => setHosts(d.hosts || []))
        .catch(() => undefined);
    }
  }, [refreshProfileAndData]);

  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketState(null);
      setSocketConnected(false);
      prevOnlineFavIdsRef.current = null;
      return;
    }

    const s = io(getApiUrl(), {
      auth: { token },
      transports: ['polling', 'websocket'],
    });
    socketRef.current = s;
    setSocketState(s);

    s.on('connect', () => setSocketConnected(true));
    s.on('disconnect', () => setSocketConnected(false));

    s.on('call:incoming', (payload: Omit<ActiveCallSession, 'isInitiator'>) => {
      if (activeCallRef.current) return;
      setCallReceipt(null);
      setIncomingCall({ ...payload, isInitiator: false });
    });

    s.on('roulette:matched', (payload: ActiveCallSession) => {
      setSearchingRoulette(false);
      setQueueWaitSec(0);
      setCallReceipt(null);
      setActiveCall({
        ...payload,
        callStatus: payload.callStatus ?? 'ACTIVE',
        isInitiator: Boolean(payload.isInitiator),
      });
    });

    s.on('reconnect:updated', () => {
      refreshProfileAndData(token).catch(() => undefined);
    });

    s.on('hosts:changed', () => {
      apiFetch<{ hosts: PublicProfile[]; watchingFreeIds?: string[] }>('/api/discovery/hosts', {}, token)
        .then((res) => {
          setHosts(res.hosts);
          if (res.watchingFreeIds) setWatchingFreeIds(res.watchingFreeIds);
        })
        .catch(() => undefined);
      apiFetch<{ favorites: FavoriteProfile[] }>('/api/calls/favorites', {}, token)
        .then((res) => setFavorites(res.favorites))
        .catch(() => undefined);
    });

    s.on('host:now-free', (payload: { host: PublicProfile }) => {
      if (!payload?.host) return;
      setWatchingFreeIds((prev) => prev.filter((id) => id !== payload.host.id));
      const msg = `${payload.host.nickname} finished their call and is free now!`;
      notify(msg);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(msg, {
            body: `Open ${appName} Host Live to call ${payload.host.nickname}.`,
            tag: `host-free-${payload.host.id}`,
          });
        } catch {
          // Ignore browser Notification API error
        }
      }
      apiFetch<{ hosts: PublicProfile[]; watchingFreeIds?: string[] }>('/api/discovery/hosts', {}, token)
        .then((res) => {
          setHosts(res.hosts);
          if (res.watchingFreeIds) setWatchingFreeIds(res.watchingFreeIds);
        })
        .catch(() => undefined);
    });

    s.on('announcement:updated', (next: { text: string; active: boolean }) => {
      if (!next) return;
      setAnnouncement(next);
      if (next.active && next.text) {
        setAnnouncementDismissed(false);
      }
    });

    s.on('sparks:changed', () => {
      loadSparksFeed(token).catch(() => undefined);
    });

    s.on('follow:request', (payload: { fromUser?: PublicProfile }) => {
      if (payload?.fromUser) {
        notify(`${payload.fromUser.nickname} sent a Follow Request`);
      }
      loadSparksFeed(token).catch(() => undefined);
    });

    s.on('follow:accepted', (payload: { host?: PublicProfile }) => {
      if (payload?.host) {
        notify(`${payload.host.nickname} accepted your Follow Request! Private Vibes unlocked.`);
      }
      loadSparksFeed(token).catch(() => undefined);
    });

    s.on('push:notice', (payload: { title?: string; body?: string; type?: string }) => {
      const msg = payload?.body ? `${payload.title ? `${payload.title}: ` : ''}${payload.body}` : payload?.title;
      if (msg) notify(msg);
      if (payload?.type === 'MISSED_CALL') {
        apiFetch<{ calls: RecentCallItem[] }>('/api/calls/recent', {}, token)
          .then((res) => setRecentCalls(res.calls))
          .catch(() => undefined);
      }
    });

    s.on('favorite:online', (payload: { user: PublicProfile }) => {
      if (!payload?.user) return;
      setFavorites((prev) =>
        prev.map((f) => (f.id === payload.user.id ? { ...f, isOnline: true, isBusy: payload.user.isBusy } : f))
      );
      if (prevOnlineFavIdsRef.current) {
        prevOnlineFavIdsRef.current.add(payload.user.id);
      } else {
        prevOnlineFavIdsRef.current = new Set([payload.user.id]);
      }
      announceSavedOnline(payload.user);
      apiFetch<{ favorites: FavoriteProfile[] }>('/api/calls/favorites', {}, token)
        .then((res) => setFavorites(res.favorites))
        .catch(() => undefined);
    });

    const onIncomingCancelled = (data: { callId: string }) => {
      if (incomingCallRef.current?.callId === data.callId) {
        setIncomingCall(null);
      }
    };
    s.on('call:ended', onIncomingCancelled);
    s.on('call:force-ended', onIncomingCancelled);

    return () => {
      setSocketConnected(false);
      s.disconnect();
    };
  }, [token, refreshProfileAndData, announceSavedOnline]);

  // Alert when favorited (Boys) or pinned (Girls) users come online or are online at session load
  useEffect(() => {
    if (!token || !me) return;
    const onlineSaved = favorites.filter((f) => f.isOnline);
    const currentIds = new Set(onlineSaved.map((f) => f.id));

    if (prevOnlineFavIdsRef.current === null) {
      if (favorites.length === 0) return;
      prevOnlineFavIdsRef.current = currentIds;
      if (onlineSaved.length > 0) {
        const tabLabel = me.gender === 'FEMALE' ? 'Pin' : 'Favorites';
        const names = onlineSaved
          .slice(0, 2)
          .map((f) => f.nickname)
          .join(', ');
        const extra = onlineSaved.length > 2 ? ` +${onlineSaved.length - 2}` : '';
        notify(`${names}${extra} ${onlineSaved.length === 1 ? 'is' : 'are'} online in ${tabLabel}!`);
      }
      return;
    }

    for (const f of onlineSaved) {
      if (!prevOnlineFavIdsRef.current.has(f.id)) {
        announceSavedOnline(f);
      }
    }
    prevOnlineFavIdsRef.current = currentIds;
  }, [favorites, token, me, notify, announceSavedOnline]);

  // Poll incoming/cancelled calls so ringtone stops promptly if caller hangs up
  useEffect(() => {
    if (!token || activeCall) return;
    let cancelled = false;
    const poller = setInterval(async () => {
      try {
        const res = await apiFetch<{ call: ActiveCallSession | null }>('/api/calls/incoming', {}, token);
        if (cancelled || activeCallRef.current) return;
        if (res.call && !res.call.isInitiator && (res.call.callStatus === 'RINGING' || res.call.matchMode === 'ROULETTE')) {
          setSearchingRoulette(false);
          setQueueWaitSec(0);
          setIncomingCall(res.call);
        } else if ((!res.call || res.call.isInitiator) && incomingCallRef.current) {
          setIncomingCall(null);
        }
      } catch {
        // Ignore transient poll error
      }
    }, 3500);
    return () => {
      cancelled = true;
      clearInterval(poller);
    };
  }, [token, activeCall]);

  // Live refresh & rotation of online hosts on the Host Live home page
  useEffect(() => {
    if (!token || tab !== 'meet' || activeCall) return;
    const liveRefresh = setInterval(() => {
      apiFetch<{ hosts: PublicProfile[] }>('/api/discovery/hosts', {}, token)
        .then((res) => setHosts(res.hosts))
        .catch(() => undefined);
    }, 10000);
    const rotator = setInterval(() => {
      setHostsRotation((r) => r + 1);
    }, 20000);
    return () => {
      clearInterval(liveRefresh);
      clearInterval(rotator);
    };
  }, [token, tab, activeCall]);

  // Incoming Call Ringtone (Louder melodic phone chime + vibration) & Browser Notification
  useEffect(() => {
    if (!incomingCall || activeCall) return;

    let closed = false;
    let ctx: AudioContext | null = null;
    let masterGain: GainNode | null = null;
    let activeOscs: OscillatorNode[] = [];
    let ringNotification: Notification | null = null;

    function playChime() {
      if (closed || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctx) {
          ctx = new AudioCtx();
          masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.65, ctx.currentTime);
          masterGain.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => undefined);
        }
        if (!masterGain) return;
        const now = ctx.currentTime;
        // Crisp two-pulse uplifting bell-phone ringtone (E5 -> A5 -> B5 -> E6)
        const pattern = [
          { freq: 659.25, offset: 0 },
          { freq: 880.0, offset: 0.11 },
          { freq: 987.77, offset: 0.22 },
          { freq: 1318.51, offset: 0.33 },
          { freq: 880.0, offset: 0.56 },
          { freq: 1318.51, offset: 0.67 },
        ];

        pattern.forEach(({ freq, offset }) => {
          if (!ctx || !masterGain) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + offset);
          gain.gain.setValueAtTime(0.001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.75, now + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.24);
          activeOscs.push(osc);
        });
      } catch {
        // Browser may block audio until first user gesture
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([260, 120, 260, 120, 260]);
        } catch {
          // Ignore unsupported vibration
        }
      }
    }

    playChime();
    const ringInterval = setInterval(playChime, 2000);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        ringNotification = new Notification(`Incoming ${incomingCall.callType.toLowerCase()} call`, {
          body: `${incomingCall.peer.nickname} is calling on ${appName}`,
          tag: `incoming-${incomingCall.callId}`,
          requireInteraction: true,
        });
        ringNotification.onclick = () => {
          window.focus();
          ringNotification?.close();
        };
      } catch {
        // Ignore notification errors
      }
    }

    return () => {
      closed = true;
      clearInterval(ringInterval);
      if (masterGain && ctx) {
        try {
          masterGain.gain.setValueAtTime(0, ctx.currentTime);
        } catch {
          // Ignore
        }
      }
      for (const osc of activeOscs) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped
        }
      }
      activeOscs = [];
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(0);
        } catch {
          // Ignore
        }
      }
      ctx?.close().catch(() => undefined);
      ringNotification?.close();
    };
  }, [incomingCall, activeCall, appName]);

  useEffect(() => {
    if (!searchingRoulette) {
      setQueueWaitSec(0);
      return;
    }
    const timer = setInterval(() => setQueueWaitSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [searchingRoulette]);

  useEffect(() => {
    if (tab !== 'meet' || searchingRoulette || activeCall || callReceipt) return;
    const slider = setInterval(() => {
      setBannerSlide((prev) => (prev + 1) % 3);
    }, 5000);
    return () => clearInterval(slider);
  }, [tab, searchingRoulette, activeCall, callReceipt]);

  useEffect(() => {
    if (tab !== 'meet' || me?.gender !== 'MALE' || hideHostOfferBar || searchingRoulette || activeCall || callReceipt || packs.length <= 1) {
      return;
    }
    const timer = setInterval(() => {
      setOfferSlideIdx((prev) => prev + 1);
    }, 3500);
    return () => clearInterval(timer);
  }, [tab, me?.gender, hideHostOfferBar, searchingRoulette, activeCall, callReceipt, packs.length]);

  function pickRandomAlias() {
    const idx = GENERATED_ALIASES.indexOf(nickname);
    setNickname(GENERATED_ALIASES[(idx + 1) % GENERATED_ALIASES.length]);
  }

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  // Auto-focus OTP input and activate WebOTP SMS autofill when OTP step opens
  useEffect(() => {
    if (!otpSent) return;
    const focusTimer = setTimeout(() => otpInputRef.current?.focus(), 60);
    if (typeof window === 'undefined' || !('OTPCredential' in window)) {
      return () => clearTimeout(focusTimer);
    }
    const ac = new AbortController();
    (navigator.credentials as unknown as {
      get: (opts: Record<string, unknown>) => Promise<{ code?: string } | null>;
    })
      .get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then((cred) => {
        if (cred?.code) {
          setOtpCode(cred.code.replace(/\D/g, '').slice(0, 6));
        }
      })
      .catch(() => undefined);
    return () => {
      clearTimeout(focusTimer);
      ac.abort();
    };
  }, [otpSent]);

  function cleanLocalPhoneInput(rawVal: string): string {
    const digits = rawVal.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith('91')) return digits.slice(2, 12);
    if (digits.length > 10 && digits.startsWith('0')) return digits.slice(1, 11);
    return digits.slice(0, 10);
  }

  async function requestOtpForNumber(rawNumber?: string) {
    const digits = (rawNumber ?? phone).replace(/\D/g, '');
    if (digits.length < 10) {
      notify('Enter a valid 10-digit mobile number.');
      phoneInputRef.current?.focus();
      return;
    }
    setSendingOtp(true);
    setOtpError(null);
    try {
      const normalized = digits.length === 10 ? `+91${digits}` : `+${digits}`;
      const res = await apiFetch<{ phone: string; devOtp?: string; resendsRemaining?: number }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: normalized }),
      });
      setOtpPhone(res.phone);
      setOtpSent(true);
      setOtpCooldown(30);
      if (typeof res.resendsRemaining === 'number') setOtpResendsRemaining(res.resendsRemaining);
      setDevOtpHint(res.devOtp ?? null);
      setOtpCode(res.devOtp ?? '');
      notify(res.devOtp ? `Test OTP: ${res.devOtp}` : 'OTP sent to your mobile number');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send OTP';
      setOtpError(msg);
      notify(msg);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (sendingOtp) return;
    await requestOtpForNumber();
  }

    const handleGoogleCredential = useCallback(
      async (credential?: string) => {
        if (!credential) return;
        setVerifyingOtp(true);
        setOtpError(null);
        try {
          const res = await apiFetch<{
            token?: string;
            isNewUser?: boolean;
            requiresProfileSetup?: boolean;
            registrationToken?: string;
            user?: SelfProfile;
          }>('/api/auth/google', {
            method: 'POST',
            body: JSON.stringify({ idToken: credential }),
          });
          if (res.requiresProfileSetup && res.registrationToken) {
            setOtpPhone('Google Account');
            setOtpSent(true);
            setRegistrationToken(res.registrationToken);
            setConfirm18Plus(false);
            return;
          }
          if (!res.token || !res.user) {
            throw new Error('Unexpected Google login response');
          }
          localStorage.setItem('app_auth_token', res.token);
          rememberAccount(res.token, res.user);
          setWebLoginOpen(false);
          setShowLanguageGate(false);
          setToken(res.token);
          await refreshProfileAndData(res.token);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Google login failed';
          setOtpError(msg);
          notify(msg);
        } finally {
          setVerifyingOtp(false);
        }
      },
      [notify, refreshProfileAndData, rememberAccount]
    );

    useEffect(() => {
      if (!webLoginOpen || otpSent || !GOOGLE_WEB_CLIENT_ID) return;
      let cancelled = false;
      const tryRender = () => {
        if (cancelled) return true;
        const gsi = window.google?.accounts?.id;
        const container = googleBtnRef.current;
        if (!gsi || !container) return false;
        container.innerHTML = '';
        gsi.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          callback: (resp) => {
            handleGoogleCredential(resp.credential);
          },
        });
        const btnWidth = Math.min(340, Math.max(220, container.clientWidth || 260));
        gsi.renderButton(container, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: btnWidth,
        });
        return true;
      };
      if (tryRender()) return;
      const timer = setInterval(() => {
        if (tryRender()) clearInterval(timer);
      }, 250);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [webLoginOpen, otpSent, handleGoogleCredential]);

    async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setOtpError(null);

    if (registrationToken) {
      if (!confirm18Plus) {
        setOtpError('Confirm you are 18+ to continue.');
        return;
      }
      setVerifyingOtp(true);
      try {
        const res = await apiFetch<{ token: string; isNewUser?: boolean; user: SelfProfile }>(
          '/api/auth/otp/complete-registration',
          {
            method: 'POST',
            body: JSON.stringify({
              registrationToken,
              nickname: nickname.trim() || undefined,
              gender,
              languages: [selectedLang, 'en'],
              acceptTerms: true,
              confirm18Plus,
            }),
          }
        );
        localStorage.setItem('app_auth_token', res.token);
        rememberAccount(res.token, res.user);
        setRegistrationToken(null);
        setLangGateSelection(res.user.languages?.[0] || selectedLang || 'ml');
        setShowLanguageGate(true);
        setToken(res.token);
        await refreshProfileAndData(res.token);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed';
        setOtpError(msg);
        notify(msg);
      } finally {
        setVerifyingOtp(false);
      }
      return;
    }

    const cleanedOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanedOtp.length < 4) {
      setOtpError('Enter the 6-digit OTP code.');
      otpInputRef.current?.focus();
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await apiFetch<{
        token?: string;
        isNewUser?: boolean;
        requiresProfileSetup?: boolean;
        registrationToken?: string;
        user?: SelfProfile;
      }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone: otpPhone || phone,
          code: cleanedOtp,
        }),
      });
      if (res.requiresProfileSetup && res.registrationToken) {
        setRegistrationToken(res.registrationToken);
        setConfirm18Plus(false);
        return;
      }
      if (!res.token || !res.user) {
        throw new Error('Unexpected login response');
      }
      localStorage.setItem('app_auth_token', res.token);
      rememberAccount(res.token, res.user);
      const alreadyChosen =
        typeof window !== 'undefined' ? localStorage.getItem(`app_lang_chosen_${res.user.id}`) : null;
      if (res.isNewUser || !alreadyChosen) {
        setLangGateSelection(res.user.languages?.[0] || selectedLang || 'ml');
        setShowLanguageGate(true);
      } else {
        setShowLanguageGate(false);
      }
      setToken(res.token);
      await refreshProfileAndData(res.token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed';
      setOtpError(msg);
      notify(msg);
      if (msg.toLowerCase().includes('suspended')) {
        setAppealIdentifier(otpPhone || phone);
        setAppealSuccess(null);
        setAppealOpen(true);
      }
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function quickResumeAccount(acc: SavedAccount) {
    try {
      localStorage.setItem('app_auth_token', acc.token);
      if (typeof window !== 'undefined' && !localStorage.getItem(`app_lang_chosen_${acc.userId}`)) {
        localStorage.setItem(`app_lang_chosen_${acc.userId}`, selectedLang || 'ml');
      }
      setShowLanguageGate(false);
      setToken(acc.token);
      await refreshProfileAndData(acc.token);
    } catch {
      localStorage.removeItem('app_auth_token');
      setToken(null);
      setPhone(acc.phone.replace(/^\+91/, ''));
      setGender(acc.gender);
      notify('Session expired — tap Get OTP to verify your number.');
    }
  }

  function removeSavedAccount(userId: string) {
    const next = savedAccounts.filter((a) => a.userId !== userId);
    setSavedAccounts(next);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }

  function handleTruecallerLogin() {
    if (!truecallerPartnerKey) {
      phoneInputRef.current?.focus();
      notify('Tap your saved mobile number below or enter number for instant OTP.');
      return;
    }

    const requestId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `tc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    setTruecallerBusy(true);
    const deepLink = `truecallersdk://truesdk/web_verify?type=btmsheet&requestNonce=${encodeURIComponent(
      requestId
    )}&partnerKey=${encodeURIComponent(truecallerPartnerKey)}&partnerName=${encodeURIComponent(
      appName
    )}&lang=en&title=Login&skipOption=useAnotherMethod`;

    window.location.href = deepLink;

    let attempts = 0;
    const poller = setInterval(async () => {
      attempts += 1;
      if (attempts > 24) {
        clearInterval(poller);
        setTruecallerBusy(false);
        notify('Truecaller did not respond. Please continue with OTP below.');
        return;
      }
      try {
        const res = await apiFetch<{ status: 'PENDING' | 'VERIFIED' | 'REJECTED'; token?: string; user?: SelfProfile }>(
          `/api/auth/truecaller/status/${requestId}`
        );
        if (res.status === 'VERIFIED' && res.token && res.user) {
          clearInterval(poller);
          setTruecallerBusy(false);
          localStorage.setItem('app_auth_token', res.token);
          rememberAccount(res.token, res.user);
          const alreadyChosen =
            typeof window !== 'undefined' ? localStorage.getItem(`app_lang_chosen_${res.user.id}`) : null;
          if (!alreadyChosen) {
            setLangGateSelection(res.user.languages?.[0] || selectedLang || 'ml');
            setShowLanguageGate(true);
          } else {
            setShowLanguageGate(false);
          }
          setToken(res.token);
          await refreshProfileAndData(res.token);
        } else if (res.status === 'REJECTED') {
          clearInterval(poller);
          setTruecallerBusy(false);
          notify('Truecaller verification cancelled. Enter mobile number for OTP.');
        }
      } catch {
        // Keep polling while app opens
      }
    }, 1500);
  }

  function logout() {
    localStorage.removeItem('app_auth_token');
    setToken(null);
    setMe(null);
    setActiveCall(null);
    setCallReceipt(null);
    setOtpSent(false);
    setShowLanguageGate(false);
    setHostFilterLang('');
  }

  function selectAllHostsFilter() {
    setHostFilterLang('');
    if (me?.id && typeof window !== 'undefined') {
      try {
        localStorage.setItem(`app_host_filter_${me.id}`, 'ALL');
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  async function applyLanguageChoice(langCode: string, closeGate = false) {
    setSelectedLang(langCode);
    setHostFilterLang(langCode);
    setLangGateSelection(langCode);
    if (me?.id && typeof window !== 'undefined') {
      try {
        localStorage.setItem(`app_lang_chosen_${me.id}`, langCode);
        localStorage.setItem(`app_host_filter_${me.id}`, langCode);
      } catch {
        // Ignore storage quota errors
      }
    }
    const chosenMeta = languages.find((l) => l.code === langCode);
    if (token && me) {
      setSavingLang(true);
      const updatedLangs = Array.from(new Set([langCode, ...(me.languages || []).filter((c) => c !== langCode)]));
      await apiFetch(
        '/api/auth/me',
        { method: 'PATCH', body: JSON.stringify({ languages: updatedLangs }) },
        token
      ).catch(() => undefined);
      setMe((prev) => (prev ? { ...prev, languages: updatedLangs } : prev));
      setSavingLang(false);
    }
    if (closeGate) {
      setShowLanguageGate(false);
      setTab('meet');
    }
    if (chosenMeta) {
      notify(`Language set to ${chosenMeta.label} (${chosenMeta.native})`);
    }
  }

  async function startDirectCall(hostId: string, callType: 'AUDIO' | 'VIDEO', topicLabel?: string) {
    if (!token) return;
    const minNeeded =
      callType === 'VIDEO'
        ? Math.max(1, Math.round(rates.videoCoinsPerMin / 60))
        : Math.max(1, Math.round(rates.audioCoinsPerMin / 60));
    if (me?.gender === 'MALE' && me.coinBalance < minNeeded) {
      setTab('wallet');
      notify(`Need at least ${minNeeded} ❤️ to start a ${callType === 'VIDEO' ? 'video' : 'voice'} call — add Hearts in Wallet.`);
      return;
    }
    try {
      const res = await apiFetch<Omit<ActiveCallSession, 'isInitiator'>>(
        '/api/calls/start',
        {
          method: 'POST',
          body: JSON.stringify({ targetUserId: hostId, callType, language: selectedLang }),
        },
        token
      );
      setCallReceipt(null);
      setActiveCall({ ...res, topic: topicLabel || selectedMood, language: selectedLang, isInitiator: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect call';
      if (msg.toLowerCase().includes('coin') || msg.toLowerCase().includes('need at least')) {
        setTab('wallet');
      }
      notify(msg);
    }
  }

  async function toggleRoulette() {
    if (!token) return;
    if (searchingRoulette) {
      await apiFetch('/api/calls/roulette/leave', { method: 'POST' }, token).catch(() => undefined);
      setSearchingRoulette(false);
      return;
    }
    const minNeeded =
      rouletteCallType === 'VIDEO'
        ? Math.max(1, Math.round(rates.videoCoinsPerMin / 60))
        : Math.max(1, Math.round(rates.audioCoinsPerMin / 60));
    if (me?.gender === 'MALE' && me.coinBalance < minNeeded) {
      setTab('wallet');
      notify(`Need at least ${minNeeded} ❤️ to start a match — add Hearts in Wallet.`);
      return;
    }
    try {
      setSearchingRoulette(true);
      const res = await apiFetch<{ matched: false; queueSize: number } | ({ matched: true } & ActiveCallSession)>(
        '/api/calls/roulette/join',
        {
          method: 'POST',
          body: JSON.stringify({
            callType: rouletteCallType,
            language: selectedLang,
            mood: selectedMood,
            preferredGender: me?.gender === 'MALE' ? preferredGender : 'ANY',
          }),
        },
        token
      );
      if (res.matched) {
        setSearchingRoulette(false);
        setCallReceipt(null);
        setActiveCall({
          callId: res.callId,
          roomName: res.roomName,
          callType: res.callType,
          topic: selectedMood,
          language: selectedLang,
          peer: res.peer,
          media: res.media,
          freeVibeCheckSeconds: res.freeVibeCheckSeconds,
          ratePerMin: res.ratePerMin,
          callStatus: res.callStatus ?? 'ACTIVE',
          durationSeconds: res.durationSeconds ?? 0,
          isInitiator: res.isInitiator ?? me?.gender === 'MALE',
        });
      }
    } catch (err) {
      setSearchingRoulette(false);
      const msg = err instanceof Error ? err.message : 'Could not join queue';
      if (msg.toLowerCase().includes('coin') || msg.toLowerCase().includes('need at least')) {
        setTab('wallet');
      }
      notify(msg);
    }
  }

  async function updateHostCallModes(patch: {
    isOnline?: boolean;
    acceptsAudio?: boolean;
    acceptsVideo?: boolean;
  }) {
    if (!token || !me) return;
    const currentAudio = me.acceptsAudio !== false;
    const currentVideo = me.acceptsVideo !== false;
    const nextOnline = patch.isOnline ?? me.isOnline;
    const nextAudio = patch.acceptsAudio ?? currentAudio;
    const nextVideo = patch.acceptsVideo ?? currentVideo;
    if (!nextAudio && !nextVideo) {
      notify('Keep at least Audio or Video enabled, or switch to Offline.');
      return;
    }
    if (nextOnline && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => undefined);
    }
    try {
      const res = await apiFetch<{ isOnline: boolean; acceptsAudio: boolean; acceptsVideo: boolean }>(
        '/api/discovery/presence',
        { method: 'POST', body: JSON.stringify({ isOnline: nextOnline, acceptsAudio: nextAudio, acceptsVideo: nextVideo }) },
        token
      );
      setMe({
        ...me,
        isOnline: res.isOnline,
        acceptsAudio: res.acceptsAudio,
        acceptsVideo: res.acceptsVideo,
      });
      if (patch.isOnline !== undefined) {
        notify(res.isOnline ? 'You are online for calls' : 'Studio set to offline');
      } else {
        notify(
          res.acceptsAudio && res.acceptsVideo
            ? 'Receiving both Audio & Video calls'
            : res.acceptsVideo
              ? 'Video-only mode enabled (Audio hidden from callers)'
              : 'Audio-only mode enabled (Video hidden from callers)'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update call modes');
    }
  }

  async function toggleHostPresence() {
    if (!me) return;
    await updateHostCallModes({ isOnline: !me.isOnline });
  }

  async function handleBuyPack(pack: CoinPack) {
    if (!token || !me) return;
    try {
      const order = await apiFetch<{
        orderId: string;
        provider: 'RAZORPAY' | 'DEV_TEST';
        providerOrderId: string;
        amountPaise: number;
        razorpayKeyId: string | null;
        coinsToCredit: number;
      }>('/api/wallet/orders/create', { method: 'POST', body: JSON.stringify({ packId: pack.id }) }, token);

      if (order.provider === 'RAZORPAY' && order.razorpayKeyId && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: order.razorpayKeyId,
          amount: order.amountPaise,
          currency: 'INR',
          name: `${appName} Hearts`,
          description: `${pack.title} (${order.coinsToCredit} Hearts)`,
          order_id: order.providerOrderId,
          handler: async (resp: { razorpay_payment_id: string; razorpay_signature: string }) => {
            const verified = await apiFetch<{ coinBalance: number; coinsAdded: number }>(
              '/api/wallet/orders/verify',
              {
                method: 'POST',
                body: JSON.stringify({
                  orderId: order.orderId,
                  providerOrderId: order.providerOrderId,
                  providerPaymentId: resp.razorpay_payment_id,
                  signature: resp.razorpay_signature,
                }),
              },
              token
            );
            notify(`Added ${verified.coinsAdded} Hearts`);
            await refreshProfileAndData(token);
          },
        });
        rzp.open();
        return;
      }

      const verified = await apiFetch<{ coinBalance: number; coinsAdded: number }>(
        '/api/wallet/orders/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: order.orderId,
            providerOrderId: order.providerOrderId,
            providerPaymentId: `pay_dev_${Date.now()}`,
          }),
        },
        token
      );
      notify(`Added ${verified.coinsAdded} Hearts to your wallet`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Checkout failed');
    }
  }

  async function handleSubmitKyc(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!kycVoiceUrl) {
      notify('Record or upload a 5-sec voice sample first.');
      return;
    }
    try {
      await apiFetch(
        '/api/auth/host-kyc',
        {
          method: 'POST',
          body: JSON.stringify({
            selfieMediaUrl: kycSelfieUrl || undefined,
            voiceSampleUrl: kycVoiceUrl,
            upiId: kycUpiId.trim() || undefined,
            panNumber: kycPan || undefined,
          }),
        },
        token
      );
      notify('KYC submitted for review');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'KYC submission failed');
    }
  }

  async function handleKycSelfieUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingKycSelfie(true);
    try {
      const dataUrl = await resizeProfilePhoto(file, 360);
      setKycSelfieUrl(dataUrl);
      notify('Selfie photo ready for KYC');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Selfie upload failed');
    } finally {
      setUploadingKycSelfie(false);
    }
  }

  async function saveHostVoiceIntro(voiceDataUrl: string | null) {
    if (!token) return;
    try {
      await apiFetch(
        '/api/auth/me',
        { method: 'PATCH', body: JSON.stringify({ voiceIntroUrl: voiceDataUrl }) },
        token
      );
      notify(voiceDataUrl ? 'Voice intro saved to your profile!' : 'Voice intro removed');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save voice intro');
    }
  }

  async function handleDailyCheckin() {
    if (!token || claimingCheckin) return;
    setClaimingCheckin(true);
    try {
      const res = await apiFetch<{ coinsAwarded: number; coinBalance: number; streakDays: number }>(
        '/api/wallet/checkin',
        { method: 'POST' },
        token
      );
      setWalletSummary((prev) =>
        prev
          ? {
              ...prev,
              coinBalance: res.coinBalance,
              dailyCheckin: {
                checkedInToday: true,
                streakDays: res.streakDays,
                nextRewardCoins: prev.dailyCheckin?.nextRewardCoins ?? 10,
              },
            }
          : prev
      );
      notify(`+${res.coinsAwarded} daily bonus hearts claimed! (Day ${res.streakDays})`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setClaimingCheckin(false);
    }
  }

  async function handleClaimHostStreak() {
    if (!token || claimingStreak) return;
    setClaimingStreak(true);
    try {
      const res = await apiFetch<{ bonusPaise: number }>(
        '/api/wallet/streak/claim',
        { method: 'POST' },
        token
      );
      notify(`+₹${(res.bonusPaise / 100).toFixed(0)} daily talk streak bonus added!`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not claim streak bonus');
    } finally {
      setClaimingStreak(false);
    }
  }

  async function handleClaimReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !referralCodeInput.trim() || claimingReferral) return;
    setClaimingReferral(true);
    try {
      const res = await apiFetch<{ inviteeBonusCoins: number; inviterNickname: string }>(
        '/api/auth/referral/claim',
        { method: 'POST', body: JSON.stringify({ code: referralCodeInput.trim() }) },
        token
      );
      setReferralCodeInput('');
      notify(`+${res.inviteeBonusCoins} referral bonus hearts added via ${res.inviterNickname}!`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not apply invite code');
    } finally {
      setClaimingReferral(false);
    }
  }

  async function handleSubmitAppeal(e: React.FormEvent) {
    e.preventDefault();
    if (submittingAppeal) return;
    setSubmittingAppeal(true);
    setAppealSuccess(null);
    try {
      const res = await apiFetch<{ appealId: string; message: string }>('/api/auth/appeal', {
        method: 'POST',
        body: JSON.stringify({ phoneOrUserId: appealIdentifier.trim(), message: appealMessage.trim() }),
      });
      setAppealSuccess(`Appeal #${res.appealId.slice(0, 6)} submitted. Moderation will review within 24h.`);
      setAppealMessage('');
      notify('Moderation appeal submitted');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit appeal');
    } finally {
      setSubmittingAppeal(false);
    }
  }

  async function toggleWatchFree(hostId: string, nicknameLabel: string) {
    if (!token) return;
    try {
      const res = await apiFetch<{ watching: boolean }>(`/api/discovery/watch-free/${hostId}`, { method: 'POST' }, token);
      setWatchingFreeIds((prev) =>
        res.watching ? Array.from(new Set([...prev, hostId])) : prev.filter((id) => id !== hostId)
      );
      notify(res.watching ? `Alert set! We'll notify you when ${nicknameLabel} is free.` : `Alert removed for ${nicknameLabel}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update availability alert');
    }
  }

  async function handleClaimPromo(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !promoCodeInput.trim() || claimingPromo) return;
    setClaimingPromo(true);
    try {
      const res = await apiFetch<{ code: string; coinsAwarded: number }>(
        '/api/wallet/promo/claim',
        { method: 'POST', body: JSON.stringify({ code: promoCodeInput.trim() }) },
        token
      );
      setPromoCodeInput('');
      notify(`Promo ${res.code} applied! +${res.coinsAwarded} hearts added`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid promo code');
    } finally {
      setClaimingPromo(false);
    }
  }

  async function handleSubmitSupport(e: React.FormEvent) {
    e.preventDefault();
    if (!token || submittingSupport) return;
    setSubmittingSupport(true);
    try {
      const res = await apiFetch<{ ticketId: string }>(
        '/api/auth/support',
        {
          method: 'POST',
          body: JSON.stringify({
            category: supportCategory,
            subject: supportSubject.trim(),
            message: supportMessage.trim(),
          }),
        },
        token
      );
      setSupportSubject('');
      setSupportMessage('');
      notify(`Support ticket #${res.ticketId.slice(0, 6)} submitted`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send support ticket');
    } finally {
      setSubmittingSupport(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    try {
      const amountPaise = Math.round(Number(withdrawRupees) * 100);
      const res = await apiFetch<{ netPaise: number; tdsPaise: number; tdsRatePercent: number }>(
        '/api/wallet/payouts/request',
        { method: 'POST', body: JSON.stringify({ amountPaise }) },
        token
      );
      setPayoutModalOpen(false);
      notify(`Payout requested: ₹${(res.netPaise / 100).toFixed(0)} net (${res.tdsRatePercent}% TDS)`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Withdrawal failed');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSavingProfile(true);
    try {
      await apiFetch(
        '/api/auth/me',
        {
          method: 'PATCH',
          body: JSON.stringify({
            nickname: editNickname,
            bio: editBio,
            availabilityHours: isFemaleUser ? editAvailabilityHours : undefined,
            avatarId: editAvatar,
          }),
        },
        token
      );
      notify('Profile updated');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeProfilePhoto(file, 256);
      setEditAvatar(dataUrl);
      await apiFetch('/api/auth/me', { method: 'PATCH', body: JSON.stringify({ avatarId: dataUrl }) }, token);
      notify('Profile photo updated (256×256)');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleUnblock(blockedId: string) {
    if (!token) return;
    await apiFetch(`/api/calls/safety/blocks/${blockedId}`, { method: 'DELETE' }, token).catch(() => undefined);
    notify('Account unblocked');
    await refreshProfileAndData(token);
  }

  async function handleRemoveReconnect(inviteId: string) {
    if (!token) return;
    await apiFetch(`/api/calls/reconnects/${inviteId}`, { method: 'DELETE' }, token).catch(() => undefined);
    notify('Connection removed');
    await refreshProfileAndData(token);
  }

  async function toggleFavoriteUser(targetUserId: string) {
    if (!token) return;
    const isFav = favorites.some((f) => f.id === targetUserId);
    const isFemale = me?.gender === 'FEMALE';
    try {
      await apiFetch(`/api/calls/favorites/${targetUserId}`, { method: isFav ? 'DELETE' : 'POST' }, token);
      notify(
        isFemale
          ? isFav
            ? 'Removed from Pin'
            : 'Pinned to your Pin tab!'
          : isFav
            ? 'Removed from Favorites'
            : 'Added to Favorites'
      );
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : isFemale ? 'Could not update Pin' : 'Could not update favorites');
    }
  }

  async function savePinNoteInTab(targetUserId: string) {
    if (!token || savingPinNote) return;
    setSavingPinNote(true);
    try {
      await apiFetch(
        `/api/calls/favorites/${targetUserId}/note`,
        { method: 'PUT', body: JSON.stringify({ note: editingNoteText.trim() }) },
        token
      );
      setEditingNoteUserId(null);
      setEditingNoteText('');
      notify('Note saved!');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save note');
    } finally {
      setSavingPinNote(false);
    }
  }

  function playDemoVoiceIntro(host: Pick<PublicProfile, 'id' | 'nickname' | 'voiceIntroUrl'>) {
    if (introAudioRef.current) {
      introAudioRef.current.pause();
      introAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (playingHostId === host.id) {
      setPlayingHostId(null);
      return;
    }
    setPlayingHostId(host.id);
    if (host.voiceIntroUrl && (host.voiceIntroUrl.startsWith('data:audio/') || host.voiceIntroUrl.startsWith('https://'))) {
      const audio = new Audio(host.voiceIntroUrl);
      introAudioRef.current = audio;
      audio.onended = () => setPlayingHostId(null);
      audio.onerror = () => setPlayingHostId(null);
      audio.play().catch(() => setPlayingHostId(null));
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(
        `Hi, I am ${host.nickname} on ${appName}. Choose a topic and let us talk cleanly without sharing numbers.`
      );
      utter.rate = 0.96;
      utter.onend = () => setPlayingHostId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setTimeout(() => setPlayingHostId(null), 3500);
    }
  }

  async function handleDeleteOwnAccount() {
    if (!token || !confirm(`Permanently delete your ${appName} account and alias?`)) return;
    await apiFetch('/api/auth/account', { method: 'DELETE' }, token);
    if (me) removeSavedAccount(me.id);
    logout();
    notify('Your account has been deleted');
  }

  const deck = getTopicDeck(selectedMood);
  const currentPrompt = deck.prompts[promptIdx % deck.prompts.length];
  const currentLang = languages.find((l) => l.code === selectedLang) || languages[0];
  const currentRate = rouletteCallType === 'VIDEO' ? rates.videoCoinsPerMin : rates.audioCoinsPerMin;
  const coinsPerSec = Math.max(1, Math.round(currentRate / 60));
  const filteredHosts = hostFilterLang ? hosts.filter((h) => h.languages.includes(hostFilterLang)) : hosts;
  const onlineAvailableHosts = filteredHosts.filter((h) => h.isOnline && !h.isBusy);
  const busyHosts = filteredHosts.filter((h) => h.isBusy);
  const offlineHosts = filteredHosts.filter((h) => !h.isOnline && !h.isBusy);
  const shift = onlineAvailableHosts.length > 1 ? hostsRotation % onlineAvailableHosts.length : 0;
  const rotatedOnlineHosts =
    shift > 0 ? [...onlineAvailableHosts.slice(shift), ...onlineAvailableHosts.slice(0, shift)] : onlineAvailableHosts;

  const favoriteIdSet = new Set(favorites.map((f) => f.id));
  const sortedFavorites = [...favorites].sort((a, b) => {
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    if (a.isBusy !== b.isBusy) return a.isBusy ? 1 : -1;
    return new Date(b.favoritedAt).getTime() - new Date(a.favoritedAt).getTime();
  });
  const onlineFavoritesCount = sortedFavorites.filter((f) => f.isOnline).length;

  // ACTIVE CALL BOOTH
  if (activeCall && me && token) {
    return (
      <ActiveCallStage
        session={activeCall}
        me={me}
        token={token}
        socket={socketState}
        initialFavorited={favoriteIdSet.has(activeCall.peer.id)}
        onFavoriteChange={() => {
          if (token) refreshProfileAndData(token).catch(() => undefined);
        }}
        onBalanceChange={(coins) => setMe((prev) => (prev ? { ...prev, coinBalance: coins } : prev))}
        onCallEnded={(reason, summary) => {
          setActiveCall(null);
          if (reason === 'INSUFFICIENT_COINS') notify('Call ended because coin balance reached 0');
          else if (reason === 'ADMIN_KILL_SWITCH') notify('Call ended by safety moderation');
          else if (reason === 'SAFETY_REPORT') notify('User reported and blocked');
          else if (reason === 'PEER_ENDED' || reason === 'PEER_DISCONNECTED') notify('Call ended by peer');
          else if (reason === 'REJECTED') notify('Call was declined');

          if (summary && reason !== 'BLOCKED' && reason !== 'SAFETY_REPORT' && reason !== 'REJECTED') {
            setCallReceipt(summary);
          }
          if (token) refreshProfileAndData(token).catch(() => undefined);
        }}
      />
    );
  }

  // POST-CALL RECEIPT & MUTUAL RECONNECT SCREEN
  if (callReceipt && me && token) {
    return (
      <div className="min-h-screen">
        <PostCallReceipt
          summary={callReceipt}
          userGender={me.gender}
          token={token}
          initialFavorited={favoriteIdSet.has(callReceipt.peer.id)}
          onFavoriteChange={() => {
            refreshProfileAndData(token).catch(() => undefined);
          }}
          onClose={() => {
            setCallReceipt(null);
            refreshProfileAndData(token).catch(() => undefined);
          }}
          onReconnected={() => refreshProfileAndData(token).catch(() => undefined)}
          onBlockedOrReported={(msg) => {
            notify(msg);
            setCallReceipt(null);
            refreshProfileAndData(token).catch(() => undefined);
          }}
        />
      </div>
    );
  }

  // GUEST MODE HOME PREVIEW (Browse Host Live & rates without signing in)
  if (!token && guestMode) {
    const promptGuestSignIn = (reason?: string) => {
      setGuestMode(false);
      setWebLoginOpen(true);
      notify(reason || 'Sign in with your mobile number to continue');
    };
    const guestHosts = hosts.filter(
      (h) => !hostFilterLang || h.languages.includes(hostFilterLang)
    );
    const guestOnlineHosts = guestHosts.filter((h) => h.isOnline && !h.isBusy);
    const guestOtherHosts = guestHosts.filter((h) => !h.isOnline || h.isBusy);

    return (
      <div className="min-h-screen bg-[#fbfaf8] pb-24 sm:pb-10">
        {toast && (
          <div className="fixed left-1/2 top-4 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-full bg-[#242035] px-4 py-2.5 text-center text-xs font-bold text-white shadow-lg">
            {toast}
          </div>
        )}

        <header className="sticky top-0 z-30 border-b border-[#e7e4ed] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3">
            <div className="flex items-center gap-2">
              <WaveMarkLogo size={32} />
              <BrandWordmark appName={appName} />
              <span className="rounded-full bg-[#f0edff] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6845d7]">
                Guest
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => promptGuestSignIn('Sign in with your mobile number to unlock calls & wallet')}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[#6845d7] px-4 py-2 text-xs font-bold text-white hover:brightness-105"
              >
                Log in / Sign up
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-5 px-3.5 pt-4 sm:px-6">
          {/* Guest Hero Banner */}
          <section className="hero-banner rounded-[24px] p-4 text-white sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
                    <span className="h-2 w-2 rounded-full bg-[#25bb88]" />
                    {rates.freeVibeCheckSeconds}s free · {rates.audioCoinsPerMin}♥/min audio · {rates.videoCoinsPerMin}♥/min video
                  </span>
                </div>
                <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                  Browse verified hosts live in your language
                </h2>
                <p className="text-xs text-[#efeaff]">
                  Guest preview · Sign in with OTP anytime to start a private call or save favorites.
                </p>
              </div>
              <button
                type="button"
                onClick={() => promptGuestSignIn('Sign in with your mobile number for Quick Match')}
                className="btn-press inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#242035] hover:brightness-95"
              >
                <Mic className="h-3.5 w-3.5 text-[#6845d7]" />
                Quick Match
              </button>
            </div>
          </section>

          {/* Host Live Header & Language Quick Bar */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-[-0.03em] text-[#242035] sm:text-2xl">
                  Host <span className="text-[#107758]">Live</span>
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecf8f1] px-2.5 py-0.5 text-xs font-bold text-[#107758]">
                  <span className="h-2 w-2 rounded-full bg-[#25bb88]" />
                  {guestOnlineHosts.length} online
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHostFilterLang('')}
                className={`btn-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  hostFilterLang === '' ? 'bg-[#242035] text-white' : 'border border-[#e7e4ed] bg-white text-[#6e6782]'
                }`}
              >
                All hosts
              </button>
              {languages.slice(0, 6).map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setHostFilterLang(l.code)}
                  className={`btn-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    hostFilterLang === l.code
                      ? 'bg-[#242035] text-white'
                      : 'border border-[#e7e4ed] bg-white text-[#6e6782]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {guestHosts.length === 0 ? (
              <div className="rounded-[24px] border border-[#e7e4ed] bg-white p-8 text-center">
                <p className="text-sm font-bold text-[#242035]">No hosts found for this language yet</p>
                <p className="mt-1 text-xs text-[#6e6782]">
                  Try All hosts or sign in to get notified when hosts come online.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {[...guestOnlineHosts, ...guestOtherHosts].map((host) => {
                  const isPlaying = playingHostId === host.id;
                  const isLive = host.isOnline && !host.isBusy;
                  const primaryLang =
                    languages.find((l) => l.code === host.languages[0])?.label ||
                    host.languages[0]?.toUpperCase() ||
                    '';
                  return (
                    <article
                      key={host.id}
                      className="card-interactive flex flex-col justify-between gap-4 rounded-[24px] border border-[#e7e4ed] bg-white p-4 sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="relative shrink-0">
                            <div
                              className={`rounded-2xl bg-[#fbfaf8] p-0.5 ring-2 ${
                                isLive ? 'ring-[#25bb88]/45' : 'ring-[#e7e4ed]'
                              }`}
                            >
                              <AvatarArt avatarId={host.avatarId} nickname={host.nickname} size={60} />
                            </div>
                            <span
                              className={`absolute -bottom-1 -right-1 flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ring-2 ring-white ${
                                isLive ? 'bg-[#107758]' : host.isBusy ? 'bg-[#f59e0b]' : 'bg-[#6e6782]'
                              }`}
                            >
                              {isLive ? 'Online' : host.isBusy ? 'Busy' : 'Offline'}
                            </span>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <h2 className="truncate text-base font-bold tracking-tight text-[#242035]">
                                {host.nickname}
                              </h2>
                              <BadgeCheck className="h-4 w-4 shrink-0 text-[#107758]" />
                              {typeof host.ratingAvg === 'number' && host.ratingCount ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fff9eb] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  {host.ratingAvg.toFixed(1)}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                              {primaryLang && (
                                <span className="rounded-full bg-[#fbfaf8] px-2.5 py-0.5 text-[#242035] ring-1 ring-[#e7e4ed]">
                                  {primaryLang}
                                </span>
                              )}
                              {(host.topVibeTag || host.moods[0]) && (
                                <span className="rounded-full bg-[#ffe6d7]/70 px-2.5 py-0.5 text-[#4b2331]">
                                  {host.topVibeTag || host.moods[0]}
                                </span>
                              )}
                              {host.completedCalls ? (
                                <span className="text-[10px] font-semibold text-[#6e6782]">
                                  {host.completedCalls}+ calls
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => promptGuestSignIn('Sign in to save favorite hosts')}
                          title="Sign in to add to Favorites"
                          className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782] hover:bg-[#f0edff]"
                        >
                          <Heart className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {host.bio && <p className="line-clamp-2 text-xs leading-relaxed text-[#6e6782]">{host.bio}</p>}
                        <button
                          type="button"
                          onClick={() => playDemoVoiceIntro(host)}
                          className={`btn-press flex w-full items-center justify-between rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                            isPlaying
                              ? 'bg-[#242035] text-white'
                              : 'bg-[#fbfaf8] text-[#5833c6] ring-1 ring-[#e7e4ed] hover:bg-[#f0edff]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <VoiceWave active={isPlaying} />
                            <span>
                              {isPlaying
                                ? 'Playing voice sample'
                                : host.voiceIntroUrl
                                  ? 'Hear real voice intro'
                                  : 'Hear voice preview'}
                            </span>
                          </span>
                          <span className="text-[11px] font-semibold opacity-75">
                            {isPlaying ? 'Stop' : host.voiceIntroUrl ? 'Recorded' : '5s clip'}
                          </span>
                        </button>
                      </div>

                      <div
                        className={`grid gap-2 ${
                          host.acceptsAudio !== false && host.acceptsVideo !== false ? 'grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        {host.acceptsAudio !== false && (
                          <button
                            type="button"
                            onClick={() => promptGuestSignIn(`Sign in to start an audio call with ${host.nickname}`)}
                            className="btn-press inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#6845d7] px-3 py-2.5 text-xs font-bold text-white"
                          >
                            <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                            <span>Audio ({rates.audioCoinsPerMin}♥)</span>
                          </button>
                        )}
                        {host.acceptsVideo !== false && (
                          <button
                            type="button"
                            onClick={() => promptGuestSignIn(`Sign in to start a video call with ${host.nickname}`)}
                            className="btn-press inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#f0edff] px-3 py-2.5 text-xs font-bold text-[#5833c6]"
                          >
                            <Video className="h-3.5 w-3.5 shrink-0" />
                            <span>Video ({rates.videoCoinsPerMin}♥)</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        {/* Bottom Guest CTA Bar on Mobile */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e7e4ed] bg-white/95 px-4 py-3 backdrop-blur sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#242035]">Browsing as Guest</p>
              <p className="truncate text-[11px] text-[#6e6782]">First {rates.freeVibeCheckSeconds}s free on OTP login</p>
            </div>
            <button
              type="button"
              onClick={() => promptGuestSignIn('Sign in with your mobile number to start calling')}
              className="btn-press shrink-0 rounded-xl bg-[#6845d7] px-4 py-2 text-xs font-bold text-white"
            >
              Sign in →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // LOGGED-OUT ENTRY, STRANGER CALL LANDING & OTP GATE
  if (!token || !me) {
    const startLandingStrangerCall = () => {
      if (strangerSearching) return;
      setStrangerSearching(true);
      setTimeout(() => {
        setStrangerSearching(false);
        setAppDownloadOpen(true);
      }, 950);
    };

    const selectedSimLangLabel =
      languages.find((l) => l.code === strangerSimLang)?.label || 'Malayalam';

    return (
      <div className="min-h-screen">
        <header className="sticky top-0 z-30 border-b border-[#e9e5f2]/80 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#161224]">
              <WaveMarkLogo size={34} />
              <BrandWordmark appName={appName} />
            </div>
            <nav aria-label="Primary navigation" className="flex items-center gap-2 text-xs font-bold">
              <a
                href="#stranger-call"
                className="hidden rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224] md:inline-block"
              >
                Stranger Call
              </a>
              <a
                href="#mobile-app"
                className="hidden rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224] md:inline-block"
              >
                Mobile App
              </a>
              <a
                href="#safety"
                className="hidden rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224] md:inline-block"
              >
                Safety
              </a>
              <Link
                href="/blog"
                className="rounded-full px-3 py-2 text-[#6b657d] hover:text-[#161224]"
              >
                Blog
              </Link>
              <button
                type="button"
                onClick={() => setWebLoginOpen(true)}
                className="btn-press inline-flex items-center rounded-full border border-[#e9e5f2] bg-white px-3.5 py-2 text-[#6d28d9] hover:bg-[#f3eeff]"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => setAppDownloadOpen(true)}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[#161224] px-3.5 py-2 text-white hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Get App
              </button>
              <Link
                href="/admin"
                className="hidden rounded-full border border-[#e9e5f2] bg-white px-3.5 py-2 text-[#161224] hover:bg-[#f3eeff] hover:text-[#6d28d9] sm:inline-block"
              >
                Staff desk
              </Link>
            </nav>
          </div>
        </header>

        <main className="animate-page-enter mx-auto max-w-6xl px-4 pb-6 pt-5 sm:px-6 sm:pt-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: SEO Hero + Random Stranger Calling Widget */}
            <section id="stranger-call" className="space-y-5 lg:col-span-7">
              <div className="flex justify-center sm:justify-start">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#e9e5f2] bg-white px-3.5 py-1.5 text-xs font-bold text-[#107758] shadow-xs">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#25bb88]" />
                  <span>
                    {hosts.filter((h) => h.isOnline).length > 0
                      ? `${hosts.filter((h) => h.isOnline).length} live speakers ready now`
                      : 'Live voice and video rooms open'}
                  </span>
                </div>
              </div>

              <div className="space-y-3 text-center sm:text-left">
                <h1 className="text-[30px] font-extrabold leading-[1.1] tracking-tight text-[#161224] sm:text-5xl">
                  Talk freely in your own language
                </h1>
                <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#6b657d] sm:mx-0 sm:text-base">
                  Connect 1-on-1 for spontaneous voice chats or consent video calls on CareNlove. Your mobile number
                  stays completely hidden behind an anonymous alias.
                </p>
              </div>

              {/* Random Stranger Auto-Match Card */}
              <div className="hero-banner rounded-[28px] p-4.5 text-white shadow-lg sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#8ff0c9]">
                    <Shuffle className="h-4 w-4" />
                    Instant Random Auto Match
                  </span>
                  <div className="flex rounded-xl bg-white/15 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setStrangerSimMode('AUDIO')}
                      className={`rounded-lg px-3 py-1.5 transition ${
                        strangerSimMode === 'AUDIO' ? 'bg-white text-[#6845d7]' : 'text-white/90'
                      }`}
                    >
                      Audio Call
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrangerSimMode('VIDEO')}
                      className={`rounded-lg px-3 py-1.5 transition ${
                        strangerSimMode === 'VIDEO' ? 'bg-white text-[#6845d7]' : 'text-white/90'
                      }`}
                    >
                      Consent Video
                    </button>
                  </div>
                </div>

                {/* Smooth Language Picker Strip */}
                <div className="no-scrollbar mt-4 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                  {languages.slice(0, 6).map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setStrangerSimLang(lang.code)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        strangerSimLang === lang.code
                          ? 'bg-white text-[#242035] shadow-xs'
                          : 'bg-white/12 text-white/90 hover:bg-white/20'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>

                {/* Quick Vibe Selector */}
                <div className="no-scrollbar mt-2.5 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                  {['Chill Talk', 'Music & Films', 'Late Night', 'Friendship'].map((moodLabel) => (
                    <button
                      key={moodLabel}
                      type="button"
                      onClick={() => setSelectedMood(moodLabel)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                        selectedMood === moodLabel
                          ? 'bg-[#25bb88] text-white'
                          : 'border border-white/20 bg-white/5 text-white/85 hover:bg-white/15'
                      }`}
                    >
                      {moodLabel}
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={startLandingStrangerCall}
                    disabled={strangerSearching}
                    className="btn-press inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#161224] shadow-sm hover:brightness-95"
                  >
                    {strangerSearching ? (
                      <>
                        <VoiceWave active />
                        <span>Finding live match in {selectedSimLangLabel}...</span>
                      </>
                    ) : (
                      <>
                        {strangerSimMode === 'VIDEO' ? (
                          <Video className="h-4 w-4 text-[#6d28d9]" />
                        ) : (
                          <PhoneCall className="h-4 w-4 text-[#6d28d9]" />
                        )}
                        <span>Start Free Stranger Call</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuestMode(true)}
                    className="btn-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <Sparkles className="h-4 w-4" />
                    Browse Live Hosts
                  </button>
                </div>

                <p className="mt-3 text-center text-[11px] text-[#efeaff] sm:text-left">
                  18+ anonymous alias protection enabled with instant skip and block controls
                </p>
              </div>
            </section>

            {/* Right Column: Sleek Mobile App Phone Frame Preview */}
            <section className="relative w-full lg:col-span-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-6 -z-10 h-72 rounded-full bg-gradient-to-br from-[#6d28d9]/25 via-[#f43f5e]/20 to-[#10b981]/20 blur-3xl"
              />
              <div className="mx-auto w-full max-w-[340px] rounded-[36px] border-[6px] border-[#161224] bg-[#f9f8fc] p-4 shadow-2xl">
                <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-[#e0dbea]" />

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <WaveMarkLogo size={28} />
                    <BrandWordmark appName={appName} className="text-sm font-extrabold" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[10px] font-bold text-[#107758]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#25bb88]" />
                    Free App
                  </span>
                </div>

                <div className="hero-banner mt-3.5 rounded-[22px] p-3.5 text-white">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#8ff0c9]">
                    <span>RANDOM STRANGER CALL</span>
                    <span>{selectedSimLangLabel}</span>
                  </div>
                  <p className="mt-1 text-sm font-extrabold">Auto-connect in 1 tap</p>
                  <div className="mt-2.5 flex items-center justify-between rounded-xl bg-white/15 px-3 py-2 text-[11px] font-bold">
                    <span className="flex items-center gap-2">
                      <VoiceWave active />
                      {selectedMood}
                    </span>
                    <span className="rounded-lg bg-white px-2 py-0.5 text-[#6d28d9]">Free</span>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5 rounded-[22px] border border-[#e9e5f2] bg-white p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <AvatarArt avatarId="avatar-lotus" nickname="Verified Speaker" size={38} />
                      <div>
                        <p className="flex items-center gap-1 text-xs font-bold text-[#161224]">
                          Verified Speaker
                          <BadgeCheck className="h-3.5 w-3.5 text-[#107758]" />
                        </p>
                        <p className="text-[10px] font-semibold text-[#6b657d]">
                          {selectedSimLangLabel} speaker online
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[10px] font-bold text-[#107758]">
                      Live
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl bg-[#f9f8fc] px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <AvatarArt avatarId="avatar-moon" nickname="Ananya" size={30} />
                      <div>
                        <p className="text-[11px] font-bold text-[#161224]">Ananya</p>
                        <p className="text-[10px] text-[#6b657d]">15s free preview</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#f3eeff] px-2 py-0.5 text-[10px] font-bold text-[#6d28d9]">
                      Ready
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setAppDownloadOpen(true)}
                      className="btn-press rounded-xl bg-[#6d28d9] py-2 text-[11px] font-bold text-white"
                    >
                      Audio Call
                    </button>
                    <button
                      type="button"
                      onClick={() => setAppDownloadOpen(true)}
                      className="btn-press rounded-xl bg-[#f3eeff] py-2 text-[11px] font-bold text-[#5833c6]"
                    >
                      Video Call
                    </button>
                  </div>
                </div>

                <a
                  href={ANDROID_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#161224] px-4 py-2.5 text-xs font-bold text-white hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Android App
                </a>
              </div>
            </section>
          </div>

          {/* 4-Card Smooth Ease & Trust Strip */}
          <section className="mt-8 w-full sm:mt-10">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-[22px] border border-[#e9e5f2] bg-white p-4 shadow-xs">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f3eeff] text-[#6d28d9]">
                  <Shuffle className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-xs font-extrabold text-[#161224]">1-Tap Match</p>
                <p className="mt-1 text-[11px] leading-snug text-[#6b657d]">
                  Pick a language and start talking in seconds
                </p>
              </div>
              <div className="rounded-[22px] border border-[#e9e5f2] bg-white p-4 shadow-xs">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#ecfdf5] text-[#107758]">
                  <Mic className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-xs font-extrabold text-[#161224]">Free Intro</p>
                <p className="mt-1 text-[11px] leading-snug text-[#6b657d]">
                  First {rates.freeVibeCheckSeconds} seconds free plus free mobile calls
                </p>
              </div>
              <div className="rounded-[22px] border border-[#e9e5f2] bg-white p-4 shadow-xs">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff1f4] text-[#f43f5e]">
                  <EyeOff className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-xs font-extrabold text-[#161224]">Consent Video</p>
                <p className="mt-1 text-[11px] leading-snug text-[#6b657d]">
                  Camera stays hidden until both speakers accept
                </p>
              </div>
              <div className="rounded-[22px] border border-[#e9e5f2] bg-white p-4 shadow-xs">
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff9eb] text-[#b45309]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <p className="mt-2.5 text-xs font-extrabold text-[#161224]">Hidden Phone</p>
                <p className="mt-1 text-[11px] leading-snug text-[#6b657d]">
                  Real mobile number is never shared with anyone
                </p>
              </div>
            </div>
          </section>
        </main>

        {/* SSR SEO Landing Sections (Mobile App Details, How Stranger Calling Works, Safety, FAQ) */}
        {seoLanding}

        {/* Sticky Mobile App CTA Bar */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e9e5f2] bg-white/95 px-4 py-2.5 backdrop-blur sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <WaveMarkLogo size={32} />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-[#161224]">{appName} Mobile App</p>
                <p className="truncate text-[10px] font-semibold text-[#107758]">Free Random Stranger Calls</p>
              </div>
            </div>
            <a
              href={ANDROID_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#6d28d9] px-3.5 py-2 text-xs font-bold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Get App
            </a>
          </div>
        </div>

        {/* Web OTP Login Modal (Opened only from Guest Mode or Download Modal Web option) */}
        {webLoginOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#201635]/55 p-4 backdrop-blur-sm">
            <div className="animate-modal-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[24px] border border-[#e9e5f2] bg-white p-5 shadow-2xl sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-[#161224]">Verify Mobile Number</h2>
                  <p className="text-xs text-[#6b657d]">Strangers only see your anonymous alias.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWebLoginOpen(false)}
                  aria-label="Close login dialog"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e9e5f2] bg-[#f9f8fc]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!otpSent && savedAccounts.length > 0 && (
                <div className="mt-4 space-y-2 rounded-2xl bg-[#fbfaf8] p-3 ring-1 ring-[#e7e4ed]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#706b80]">
                    1-Tap Connected Number
                  </p>
                  {savedAccounts.slice(0, 2).map((acc) => (
                    <div
                      key={acc.userId}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white p-2 ring-1 ring-[#e7e4ed]"
                    >
                      <button
                        type="button"
                        onClick={() => quickResumeAccount(acc)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <AvatarArt avatarId={acc.avatarId} nickname={acc.nickname} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#242035]">{acc.nickname}</p>
                          <p className="truncate text-[11px] font-medium text-[#706b80]">{acc.phone}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#ecf8f1] px-2.5 py-1 text-[11px] font-bold text-[#107758]">
                          Enter
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedAccount(acc.userId)}
                        title="Remove shortcut"
                        className="p-1 text-[#706b80] hover:text-[#b62f3d]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {!otpSent ? (
                <form onSubmit={handleSendOtp} className="mt-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#161224]">Mobile number</label>
                    <div className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] focus-within:border-[#6d28d9]">
                      <span className="border-r border-[#e9e5f2] bg-white px-3 py-3 text-xs font-bold text-[#161224]">
                        +91
                      </span>
                      <input
                        ref={phoneInputRef}
                        required
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => setPhone(cleanLocalPhoneInput(e.target.value))}
                        placeholder="Enter your phone number"
                        className="w-full bg-transparent px-3.5 py-3 text-sm font-bold tracking-wide text-[#161224] outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={sendingOtp}
                    className="btn-press min-h-[48px] w-full rounded-2xl bg-[#6d28d9] py-3 text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-60"
                  >
                    {sendingOtp ? 'Sending OTP...' : 'Get OTP →'}
                  </button>

                  {GOOGLE_WEB_CLIENT_ID && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center gap-3 text-[11px] font-bold text-[#706b80]">
                        <span className="h-px flex-1 bg-[#e9e5f2]" />
                        <span>OR</span>
                        <span className="h-px flex-1 bg-[#e9e5f2]" />
                      </div>
                      <div ref={googleBtnRef} className="flex min-h-[44px] w-full justify-center overflow-hidden" />
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="animate-page-enter mt-4 space-y-4">
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#fbfaf8] px-3.5 py-2.5 ring-1 ring-[#e7e4ed]">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#706b80]">
                        {registrationToken ? 'New account · Mobile verified' : 'OTP sent to'}
                      </p>
                      <p className="truncate text-sm font-bold text-[#242035]">{otpPhone || `+91 ${phone}`}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setRegistrationToken(null);
                        setOtpError(null);
                        setTimeout(() => phoneInputRef.current?.focus(), 60);
                      }}
                      className="shrink-0 rounded-xl bg-[#f0edff] px-3 py-1.5 text-xs font-bold text-[#5833c6] hover:brightness-95"
                    >
                      Edit
                    </button>
                  </div>

                  {!registrationToken ? (
                    <>
                      {devOtpHint && (
                        <button
                          type="button"
                          onClick={() => {
                            setOtpCode(devOtpHint);
                            setOtpError(null);
                          }}
                          className="flex w-full items-center justify-between rounded-2xl bg-[#ecf8f1] px-3.5 py-2 text-xs font-bold text-[#107758]"
                        >
                          <span>Test OTP ready: {devOtpHint}</span>
                          <span className="underline">Tap to fill</span>
                        </button>
                      )}

                      <div>
                        <label className="mb-2 block text-xs font-bold text-[#242035]">Enter 6-digit OTP</label>
                        <div
                          onClick={() => otpInputRef.current?.focus()}
                          className="relative cursor-text select-none"
                        >
                          <input
                            ref={otpInputRef}
                            type="tel"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => {
                              setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              if (otpError) setOtpError(null);
                            }}
                            aria-label="6-digit OTP code"
                            className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
                          />
                          <div className="grid grid-cols-6 gap-2">
                            {[0, 1, 2, 3, 4, 5].map((idx) => {
                              const digit = otpCode[idx] || '';
                              const isActive = idx === Math.min(otpCode.length, 5);
                              return (
                                <div
                                  key={idx}
                                  className={`flex h-12 items-center justify-center rounded-2xl border text-lg font-bold transition ${
                                    otpError
                                      ? 'border-[#fc6149] bg-[#fff6f7] text-[#b62f3d]'
                                      : isActive
                                        ? 'border-[#6845d7] bg-[#f0edff]/60 text-[#242035] ring-2 ring-[#6845d7]/20'
                                        : digit
                                          ? 'border-[#6845d7]/40 bg-white text-[#242035]'
                                          : 'border-[#e7e4ed] bg-[#fbfaf8] text-[#706b80]'
                                  }`}
                                >
                                  {digit || (isActive ? <span className="h-5 w-0.5 animate-pulse bg-[#6845d7]" /> : '•')}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {otpError && (
                        <p className="rounded-xl bg-[#fff1f4] px-3 py-2 text-xs font-bold text-[#f43f5e]">{otpError}</p>
                      )}

                      <button
                        type="submit"
                        disabled={verifyingOtp || otpCode.length < 4}
                        className="btn-press min-h-[48px] w-full rounded-2xl bg-[#6d28d9] py-3 text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-50"
                      >
                        {verifyingOtp ? 'Verifying...' : 'Verify & Continue'}
                      </button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-[#706b80]">Didn’t receive code?</span>
                        <button
                          type="button"
                          disabled={otpCooldown > 0 || sendingOtp || otpResendsRemaining <= 0}
                          onClick={() => requestOtpForNumber(otpPhone || phone)}
                          className="font-bold text-[#6d28d9] hover:underline disabled:text-[#6b657d] disabled:no-underline"
                        >
                          {otpCooldown > 0
                            ? `Resend in ${otpCooldown}s`
                            : sendingOtp
                              ? 'Sending...'
                              : otpResendsRemaining <= 0
                                ? 'Limit reached (15m)'
                                : `Resend OTP (${otpResendsRemaining} left)`}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-2xl bg-[#f3eeff] px-3.5 py-2.5 text-xs font-semibold text-[#5833c6]">
                        Are you 18+? Choose your profile once to create your new account.
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <div className="flex items-center justify-between">
                            <label className="block text-xs font-bold text-[#161224]">Alias (Optional)</label>
                            <button
                              type="button"
                              onClick={pickRandomAlias}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6d28d9] hover:underline"
                            >
                              <Shuffle className="h-3 w-3" />
                              Random
                            </button>
                          </div>
                          <input
                            value={nickname}
                            onChange={(e) => setNickname(e.target.value)}
                            placeholder="e.g. Violet Fox"
                            className="mt-1 w-full rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-3 py-2 text-xs font-medium text-[#161224] outline-none focus:border-[#6d28d9]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#161224]">Joining as (Boy / Girl)</label>
                          <div className="mt-1 grid grid-cols-2 gap-1 rounded-2xl bg-[#f3eeff] p-1">
                            <button
                              type="button"
                              onClick={() => setGender('MALE')}
                              className={`rounded-xl py-1.5 text-[11px] font-bold transition ${
                                gender === 'MALE' ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6b657d]'
                              }`}
                            >
                              Boy / Male
                            </button>
                            <button
                              type="button"
                              onClick={() => setGender('FEMALE')}
                              className={`rounded-xl py-1.5 text-[11px] font-bold transition ${
                                gender === 'FEMALE' ? 'bg-white text-[#f43f5e] shadow-sm' : 'text-[#6b657d]'
                              }`}
                            >
                              Girl / Female
                            </button>
                          </div>
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-3.5 py-2.5 text-xs font-bold text-[#161224]">
                        <input
                          type="checkbox"
                          checked={confirm18Plus}
                          onChange={(e) => setConfirm18Plus(e.target.checked)}
                          className="h-4 w-4 accent-[#6d28d9]"
                        />
                        <span>I confirm I am 18+ years old</span>
                      </label>

                      {otpError && (
                        <p className="rounded-xl bg-[#fff1f4] px-3 py-2 text-xs font-bold text-[#f43f5e]">{otpError}</p>
                      )}

                      <button
                        type="submit"
                        disabled={verifyingOtp || !confirm18Plus}
                        className="btn-press min-h-[48px] w-full rounded-2xl bg-[#6d28d9] py-3 text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-50"
                      >
                        {verifyingOtp ? 'Creating account...' : 'Confirm & Enter'}
                      </button>
                    </>
                  )}
                </form>
              )}

              <p className="mt-4 text-center text-[11px] leading-relaxed text-[#706b80]">
                By tapping, you confirm 18+ and agree to our{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('terms')}
                  className="font-bold text-[#6845d7] underline"
                >
                  Terms
                </button>{' '}
                &amp;{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('privacy')}
                  className="font-bold text-[#6845d7] underline"
                >
                  Privacy
                </button>
                .{' '}
                <button
                  type="button"
                  onClick={() => {
                    setWebLoginOpen(false);
                    setAppealIdentifier(phone ? `+91${phone}` : '');
                    setAppealSuccess(null);
                    setAppealOpen(true);
                  }}
                  className="font-bold text-[#6e6782] underline hover:text-[#242035]"
                >
                  Appeal
                </button>
              </p>
            </div>
          </div>
        )}

        {/* Suspended Account Appeal Modal */}
        {appealOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleSubmitAppeal}
              className="animate-modal-pop w-full max-w-md space-y-4 rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#242035]">Account Suspension Appeal</h3>
                <button
                  type="button"
                  onClick={() => setAppealOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#6e6782]">
                Enter your registered phone number or handle and explain why your account should be reviewed.
              </p>
              <input
                required
                value={appealIdentifier}
                onChange={(e) => setAppealIdentifier(e.target.value)}
                placeholder="+91 98765 43210 or KD-7741"
                className="w-full rounded-2xl border border-[#e7e4ed] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#6845d7]"
              />
              <textarea
                required
                minLength={10}
                maxLength={500}
                rows={3}
                value={appealMessage}
                onChange={(e) => setAppealMessage(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full rounded-2xl border border-[#e7e4ed] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#6845d7]"
              />
              {appealSuccess && (
                <p className="rounded-xl bg-[#ecf8f1] px-3 py-2 text-xs font-bold text-[#107758]">{appealSuccess}</p>
              )}
              <button
                type="submit"
                disabled={submittingAppeal}
                className="btn-press min-h-[46px] w-full rounded-2xl bg-[#6845d7] py-3 text-sm font-bold text-white disabled:opacity-60"
              >
                {submittingAppeal ? 'Submitting appeal...' : 'Submit appeal'}
              </button>
            </form>
          </div>
        )}

        {/* Mobile App Download & Stranger Call Connect Modal */}
        {appDownloadOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/55 p-4 backdrop-blur-sm">
            <div className="animate-modal-pop w-full max-w-md space-y-4 rounded-[28px] bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <WaveMarkLogo size={42} />
                  <div>
                    <h3 className="text-lg font-extrabold text-[#161224]">Get CareNlove Mobile App</h3>
                    <p className="text-xs text-[#6b657d]">Free random stranger calling on Android</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAppDownloadOpen(false)}
                  aria-label="Close app download dialog"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e9e5f2] bg-[#f9f8fc]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#f3eeff] p-4 text-xs leading-relaxed text-[#242035]">
                <p className="font-bold text-[#5833c6]">
                  Live {strangerSimMode === 'VIDEO' ? 'consent video' : 'voice'} queue ready in{' '}
                  {selectedSimLangLabel}!
                </p>
                <p className="mt-1 text-[#6b657d]">
                  Download the dedicated CareNlove Android app for free stranger calls and instant 1-tap auto matching
                  with background call alerts or verify with OTP on web.
                </p>
              </div>

              <div className="space-y-2.5">
                <a
                  href={ANDROID_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6d28d9] px-4 py-3 text-sm font-bold text-white hover:brightness-95"
                >
                  <Download className="h-4 w-4" />
                  Download CareNlove Android App
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setAppDownloadOpen(false);
                    setSelectedLang(strangerSimLang);
                    setRouletteCallType(strangerSimMode);
                    setWebLoginOpen(true);
                    setTimeout(() => phoneInputRef.current?.focus(), 120);
                  }}
                  className="btn-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-4 py-2.5 text-xs font-bold text-[#161224] hover:bg-[#f3eeff] hover:text-[#6d28d9]"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-[#6d28d9]" />
                  Or Continue with Google / OTP on Web
                </button>
              </div>
            </div>
          </div>
        )}

        {(rulesModalOpen || legalModalTab) && (
          <LegalRulesModal
            initialTab={legalModalTab || 'terms'}
            onClose={() => {
              setRulesModalOpen(false);
              setLegalModalTab(null);
            }}
          />
        )}

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="animate-modal-pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-[#242035] px-4 py-2.5 text-xs font-bold text-white shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    );
  }

  // NEXT PAGE AFTER LOGIN: LANGUAGE SELECTION (ALL INDIAN LANGUAGES + ENGLISH)
  if (showLanguageGate) {
    const query = langSearch.trim().toLowerCase();
    const matchingLanguages = languages.filter(
      (l) => !query || l.label.toLowerCase().includes(query) || l.native.toLowerCase().includes(query) || l.code.includes(query)
    );
    const chosenObj = languages.find((l) => l.code === langGateSelection) || languages[0];

    return (
      <div className="min-h-screen bg-[#fbfaf8] pb-28">
        <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2 text-base font-bold tracking-tight text-[#242035]">
            <WaveMarkLogo size={32} />
            <span>{appName}</span>
          </div>
          <span className="rounded-full bg-[#f0edff] px-3 py-1 text-xs font-bold text-[#6845d7]">
            Choose Language
          </span>
        </header>

        <main className="animate-page-enter mx-auto max-w-3xl space-y-5 px-4 pt-2 sm:px-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#242035] sm:text-3xl">
              Select your conversation language
            </h1>
            <p className="text-xs leading-relaxed text-[#706b80] sm:text-sm">
              Pick any Indian language or English. Your Host Live list & Quick Match will show people speaking{' '}
              <strong className="text-[#242035]">{chosenObj?.label}</strong>.
            </p>
          </div>

          <input
            value={langSearch}
            onChange={(e) => setLangSearch(e.target.value)}
            placeholder="Search language... (Malayalam, Tamil, Hindi, English, Bengali...)"
            className="w-full rounded-2xl border border-[#e7e4ed] bg-white px-4 py-3 text-sm text-[#242035] outline-none focus:border-[#6845d7]"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {matchingLanguages.map((lang) => {
              const selected = langGateSelection === lang.code;
              const liveCount = hosts.filter((h) => h.languages.includes(lang.code) && h.isOnline).length;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLangGateSelection(lang.code)}
                  className={`card-interactive flex flex-col justify-between rounded-[20px] border p-3.5 text-left transition ${
                    selected
                      ? 'border-[#6845d7] bg-[#f0edff] ring-2 ring-[#6845d7]/20'
                      : 'border-[#e7e4ed] bg-white hover:border-[#6845d7]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-base font-bold text-[#242035]">{lang.native}</span>
                    {selected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#6845d7] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#706b80]">{lang.label}</span>
                    {liveCount > 0 && (
                      <span className="rounded-full bg-[#ecf8f1] px-2 py-0.5 text-[10px] font-bold text-[#107758]">
                        {liveCount} live
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {matchingLanguages.length === 0 && (
            <div className="rounded-2xl border border-[#e7e4ed] bg-white p-5 text-center text-xs text-[#706b80]">
              No matching language found for &ldquo;{langSearch}&rdquo;.
            </div>
          )}
        </main>

        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#e7e4ed] bg-[#fbfaf8]/95 p-4 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <button
              type="button"
              disabled={savingLang}
              onClick={() => applyLanguageChoice(langGateSelection, true)}
              className="btn-press min-h-[48px] flex-1 rounded-2xl bg-[#6845d7] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-95 disabled:opacity-60"
            >
              {savingLang
                ? 'Applying language...'
                : `Continue in ${chosenObj?.label} (${chosenObj?.native})`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // LOGGED-IN 5-TAB APP SHELL
  const isFemaleUser = me.gender === 'FEMALE';
  const firstTabLabel = isFemaleUser ? 'Go Live' : 'Host Live';
  const thirdTabLabel = isFemaleUser ? 'Pin' : 'Favorites';
  const fourthTabLabel = isFemaleUser ? 'Earnings' : 'Wallet';

  return (
    <div
      className={`min-h-screen overflow-x-hidden ${
        tab === 'meet' && !isFemaleUser && !hideHostOfferBar && packs.length > 0
          ? 'pb-48 md:pb-32'
          : 'pb-24 md:pb-12'
      }`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#e7e4ed] bg-[#fbfaf8]/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 text-base font-extrabold tracking-tight text-[#161224]">
            <WaveMarkLogo size={32} />
            <BrandWordmark appName={appName} className="truncate" />
            <span
              className={`ml-1 hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold sm:inline-flex ${
                socketConnected ? 'bg-[#ecf8f1] text-[#107758]' : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span className="relative flex h-1.5 w-1.5">
                {socketConnected && (
                  <span className="animate-online-ring absolute inline-flex h-full w-full rounded-full bg-[#25bb88]" />
                )}
                <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${socketConnected ? 'bg-[#25bb88]' : 'bg-amber-500'}`} />
              </span>
              {socketConnected ? 'Live' : 'Sync'}
            </span>
          </div>

          {/* Desktop 5-tab pill bar */}
          <nav className="hidden items-center gap-1 rounded-full border border-[#e7e4ed] bg-white p-1 md:flex">
            {[
              { key: 'meet', label: firstTabLabel },
              { key: 'again', label: 'Calls' },
              { key: 'favorites', label: thirdTabLabel },
              { key: 'wallet', label: fourthTabLabel },
              { key: 'me', label: 'Me' },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key as TabKey)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  tab === item.key ? 'bg-[#6845d7] text-white' : 'text-[#706b80] hover:text-[#242035]'
                }`}
              >
                {item.key === 'favorites' &&
                  (isFemaleUser ? (
                    <Pin className="h-3.5 w-3.5 rotate-45" />
                  ) : (
                    <Heart className="h-3.5 w-3.5" />
                  ))}
                {item.label}
                {item.key === 'favorites' && onlineFavoritesCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      tab === 'favorites' ? 'bg-[#25bb88] text-white' : 'bg-[#ecf8f1] text-[#107758]'
                    }`}
                  >
                    {onlineFavoritesCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {me.gender === 'MALE' ? (
              <button
                onClick={() => setTab('wallet')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#fff0f2] px-3 py-1.5 text-xs font-bold text-[#d63647] tabular-nums"
              >
                <Heart className="h-3.5 w-3.5 fill-current" />
                {me.coinBalance} ♥
              </button>
            ) : (
              <button
                onClick={() => setTab('wallet')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#ecf8f1] px-3 py-1.5 text-xs font-bold text-[#107758] tabular-nums"
              >
                <Wallet className="h-3.5 w-3.5" />
                ₹{(me.hostEarningsPaise / 100).toFixed(0)}
              </button>
            )}

            <button
              onClick={() => setTab('me')}
              title="Safety & Settings"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white text-[#242035] hover:bg-[#f0edff] hover:text-[#6845d7]"
            >
              <Shield className="h-4 w-4" />
            </button>
            <button onClick={() => setTab('me')} aria-label="My alias & profile">
              <AvatarArt avatarId={me.avatarId} nickname={me.nickname} size={38} />
            </button>
          </div>
        </div>
      </header>

      {/* Admin Live Announcement Banner */}
      {announcement.active && announcement.text && !announcementDismissed && !incomingCall && (
        <div className="mx-auto mt-3 max-w-5xl px-3.5 sm:px-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#ffc359] bg-[#fffaf0] px-3.5 py-2.5 text-xs text-[#242035]">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#fc6149]" />
              <p className="truncate font-bold sm:whitespace-normal">{announcement.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="shrink-0 p-1 text-[#6e6782] hover:text-[#242035]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Push Alert Permission Prompt */}
      {!notifBannerDismissed && notifPerm === 'default' && !incomingCall && (
        <div className="mx-auto mt-3 max-w-5xl px-3.5 sm:px-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#6845d7]/20 bg-[#f6f3ff] px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Bell className="h-4 w-4 shrink-0 text-[#6845d7]" />
              <p className="truncate font-medium text-[#242035]">
                {isFemaleUser
                  ? 'Turn on alerts to catch incoming calls & pinned users online'
                  : 'Turn on alerts when your favorite hosts come online'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && 'Notification' in window) {
                    Notification.requestPermission()
                      .then((perm) => {
                        setNotifPerm(perm);
                        if (perm === 'granted') notify('Live call & online alerts enabled!');
                      })
                      .catch(() => undefined);
                  }
                }}
                className="btn-press rounded-xl bg-[#6845d7] px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Enable alerts
              </button>
              <button
                type="button"
                onClick={() => setNotifBannerDismissed(true)}
                aria-label="Dismiss notification prompt"
                className="p-1 text-[#6e6782] hover:text-[#242035]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming Call Sheet */}
      {incomingCall && (
        <div className="animate-modal-pop mx-auto mt-4 max-w-5xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[#107758]/30 bg-white p-4 shadow-md">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-[#ecf8f1] text-[#107758]">
                <PhoneIncoming className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#242035]">
                  Incoming {incomingCall.callType.toLowerCase()} call from {incomingCall.peer.nickname}
                </p>
                <p className="text-xs text-[#706b80]">
                  First {rates.freeVibeCheckSeconds}s free preview · Paid session · Identity private
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {me.gender !== 'FEMALE' && (
                <button
                  onClick={() => {
                    socketRef.current?.emit('call:reject', {
                      callId: incomingCall.callId,
                      callerId: incomingCall.peer.id,
                    });
                    setIncomingCall(null);
                  }}
                  className="rounded-2xl bg-[#ffebed] px-4 py-2.5 text-xs font-bold text-[#b62f3d]"
                >
                  Decline
                </button>
              )}
              <button
                onClick={() => {
                  const acceptedCall = incomingCall;
                  setIncomingCall(null);
                  setActiveCall({ ...acceptedCall, callStatus: 'ACTIVE', durationSeconds: 0 });
                  socketRef.current?.emit('call:accept', {
                    callId: acceptedCall.callId,
                    callerId: acceptedCall.peer.id,
                  });
                  apiFetch(`/api/calls/${acceptedCall.callId}/accept`, { method: 'POST' }, token).catch(
                    () => undefined
                  );
                }}
                className="rounded-2xl bg-[#107758] px-5 py-2.5 text-xs font-bold text-white"
              >
                Answer call
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: GIRLS GO LIVE HOME vs BOYS HOST LIVE */}
      {tab === 'meet' && isFemaleUser && (
        <main key="meet-girl" className="animate-page-enter mx-auto max-w-4xl space-y-4 px-3.5 pt-4 sm:space-y-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#161224] sm:text-2xl">
                Welcome, {me.nickname}
              </h1>
              <p className="text-xs font-semibold text-[#6b657d]">{me.publicHandle} · Verified Host Desk</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                me.kycStatus === 'APPROVED' ? 'bg-[#ecfdf5] text-[#059669]' : 'bg-[#f3eeff] text-[#6d28d9]'
              }`}
            >
              {me.kycStatus === 'APPROVED' ? 'KYC Verified' : `KYC: ${me.kycStatus}`}
            </span>
          </div>

          {/* CareNlove Go Live / Go Offline Hero Card */}
          <section
            className={`rounded-[24px] bg-gradient-to-br p-5 text-white shadow-sm sm:p-6 ${
              me.isOnline
                ? 'from-[#064e3b] via-[#047857] to-[#10b981]'
                : 'from-[#4c0519] via-[#9f1239] to-[#e11d48]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                  me.isOnline
                    ? 'border-[#34d399]/70 bg-[#10b981]/25 text-white'
                    : 'border-[#fda4af]/70 bg-[#f43f5e]/25 text-white'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${me.isOnline ? 'bg-[#34d399]' : 'bg-[#fb7185]'}`} />
                {me.isOnline ? 'Online · Receiving Calls' : 'Offline Mode'}
              </span>
              <Mic className="h-5 w-5 text-white/75" />
            </div>
            <h2 className="mt-4 text-xl font-extrabold sm:text-2xl">
              {me.isOnline ? `You are live on ${appName}` : 'Go live to start receiving calls'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#e9e2ff]">
              {me.isOnline
                ? `Callers in ${me.languages.map((c) => c.toUpperCase()).join(', ')} can ring you now. First ${rates.freeVibeCheckSeconds}s are free intro.`
                : 'Toggle online whenever you are free to chat. Decline or report any call anytime.'}
            </p>
            <button
              type="button"
              onClick={toggleHostPresence}
              className={`btn-press mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-white py-2.5 text-sm font-extrabold transition hover:brightness-95 ${
                me.isOnline ? 'text-[#047857]' : 'text-[#be123c]'
              }`}
            >
              <Mic className="h-4 w-4" />
              {me.isOnline ? 'Go Offline' : 'Go Online Now'}
            </button>
          </section>

          {/* Incoming Call Modes Card */}
          <section className="rounded-[22px] border border-[#e9e5f2] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#161224]">Incoming Call Modes</h2>
                <p className="mt-0.5 text-xs text-[#6b657d]">
                  Choose which calls boys see &amp; can ring right now.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  me.acceptsAudio === false || me.acceptsVideo === false
                    ? 'bg-[#fff1f4] text-[#f43f5e]'
                    : 'bg-[#f3eeff] text-[#6d28d9]'
                }`}
              >
                {me.acceptsAudio !== false && me.acceptsVideo !== false
                  ? 'Audio & Video'
                  : me.acceptsVideo !== false
                    ? 'Video Only'
                    : 'Audio Only'}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateHostCallModes({ acceptsAudio: me.acceptsAudio === false })}
                className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                  me.acceptsAudio !== false
                    ? 'border-[#6d28d9]/30 bg-[#f9f8fc]'
                    : 'border-[#e9e5f2] bg-[#f9f8fc] opacity-75'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      me.acceptsAudio !== false ? 'bg-[#f3eeff] text-[#6d28d9]' : 'bg-white text-[#6b657d]'
                    }`}
                  >
                    <PhoneCall className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-[#161224]">Audio Calls</p>
                    <p className="text-[11px] text-[#6b657d]">
                      {me.acceptsAudio !== false ? 'Visible & open for voice' : 'Hidden from callers'}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    me.acceptsAudio !== false ? 'bg-[#6d28d9] text-white' : 'bg-white text-[#6b657d] ring-1 ring-[#e9e5f2]'
                  }`}
                >
                  {me.acceptsAudio !== false ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updateHostCallModes({ acceptsVideo: me.acceptsVideo === false })}
                className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                  me.acceptsVideo !== false
                    ? 'border-[#f43f5e]/30 bg-[#f9f8fc]'
                    : 'border-[#e9e5f2] bg-[#f9f8fc] opacity-75'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      me.acceptsVideo !== false ? 'bg-[#fff1f4] text-[#f43f5e]' : 'bg-white text-[#6b657d]'
                    }`}
                  >
                    <Video className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-[#161224]">Video Calls</p>
                    <p className="text-[11px] text-[#6b657d]">
                      {me.acceptsVideo !== false ? 'Visible · Mutual reveal' : 'Hidden from callers'}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    me.acceptsVideo !== false ? 'bg-[#f43f5e] text-white' : 'bg-white text-[#6b657d] ring-1 ring-[#e9e5f2]'
                  }`}
                >
                  {me.acceptsVideo !== false ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </section>

          {/* Girls-Only Private Sparks & Follow Requests */}
          <HostSparksManagerCard
            me={me}
            activeCount={sparksFeed.find((s) => s.host.id === me.id)?.activeCount || 0}
            pendingRequestsCount={pendingFollowRequestsCount}
            onOpenComposer={() => setSparkComposerOpen(true)}
            onOpenRequests={() => setFollowRequestsModalOpen(true)}
            onOpenMyProfile={() => setProfileModalUserId(me.id)}
          />

          {/* Payout Balance + Daily Bonus Row */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTab('wallet')}
              className="rounded-[20px] border border-[#e9e5f2] bg-white p-4 text-left transition hover:border-[#6d28d9]/30"
            >
              <p className="text-xs font-bold text-[#6b657d]">Payout Balance</p>
              <p className="mt-1 text-2xl font-extrabold text-[#161224] tabular-nums">
                ₹{(me.hostEarningsPaise / 100).toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#6d28d9]">Tap to withdraw UPI →</p>
            </button>
            <button
              type="button"
              onClick={() => setTab('wallet')}
              className="rounded-[20px] border border-[#e9e5f2] bg-white p-4 text-left transition hover:border-[#6d28d9]/30"
            >
              <p className="text-xs font-bold text-[#6b657d]">Daily Bonus</p>
              <p className="mt-1 text-2xl font-extrabold text-[#161224] tabular-nums">
                {walletSummary?.dailyStreak?.todayMinutes ?? 0} / {walletSummary?.dailyStreak?.targetMinutes ?? 30}m
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#f43f5e]">
                {walletSummary?.dailyStreak?.claimedToday ? 'Claimed today ✓' : 'Track streak in Earnings →'}
              </p>
            </button>
          </section>

          {/* Your Caller Card Preview */}
          <section className="rounded-[22px] border border-[#e9e5f2] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#161224]">Your Caller Card Preview</h2>
              <button
                type="button"
                onClick={() => setTab('me')}
                className="text-xs font-bold text-[#6d28d9] hover:underline"
              >
                Edit Profile
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <AvatarArt avatarId={me.avatarId} nickname={me.nickname} size={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-[#161224]">{me.nickname}</p>
                <p className="line-clamp-2 text-xs text-[#6b657d]">
                  {me.bio || 'Add a friendly bio in Edit Profile to attract more calls.'}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="text-[#6b657d]">Boys see:</span>
              {me.acceptsAudio !== false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#6d28d9] px-3 py-1 text-white">
                  <PhoneCall className="h-3 w-3" /> Audio
                </span>
              )}
              {me.acceptsVideo !== false && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#6d28d9]/30 bg-[#f3eeff] px-3 py-1 text-[#5b21b6]">
                  <Video className="h-3 w-3" /> Video Call
                </span>
              )}
            </div>
          </section>

          {/* Pinned Callers Online */}
          <section className="rounded-[22px] border border-[#e9e5f2] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#161224]">Pinned Callers Online</h2>
              <button
                type="button"
                onClick={() => setTab('favorites')}
                className="text-xs font-bold text-[#6d28d9] hover:underline"
              >
                See all ({favorites.length})
              </button>
            </div>
            {favorites.filter((f) => f.isOnline).length === 0 ? (
              <p className="mt-2 text-xs text-[#6b657d]">
                Pin favorite callers from Calls or after any call to see them online here.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {favorites
                  .filter((f) => f.isOnline)
                  .slice(0, 6)
                  .map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setProfileModalUserId(f.id)}
                      className="btn-press inline-flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-3 py-2 text-xs font-bold text-[#161224] hover:border-[#6d28d9]/40"
                    >
                      <AvatarArt avatarId={f.avatarId} nickname={f.nickname} size={28} />
                      <span>{f.nickname}</span>
                      <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                    </button>
                  ))}
              </div>
            )}
          </section>

          {/* App Top Performers Leaderboard */}
          {leaderboard.length > 0 && (
            <section className="rounded-[22px] border border-[#e9e5f2] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#161224]">App Top Performers</h2>
                <span className="text-[11px] font-semibold text-[#6b657d]">Verified &amp; Alias-Only</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {leaderboard.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#e9e5f2] bg-[#f9f8fc] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold ${
                          entry.rank === 1
                            ? 'bg-[#fff1f4] text-[#f43f5e]'
                            : entry.rank === 2
                              ? 'bg-[#f3eeff] text-[#5b21b6]'
                              : 'bg-white text-[#6b657d]'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <AvatarArt avatarId={entry.avatarId} nickname={entry.nickname} size={32} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#161224]">{entry.nickname}</p>
                        <p className="truncate text-[10px] text-[#6b657d]">{entry.badge}</p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#161224] tabular-nums">{entry.weeklyMinutes}m</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      )}

      {/* TAB 1: BOYS HOST LIVE (Compact Sliding Banner + Live Hosts List) */}
      {tab === 'meet' && !isFemaleUser && (
        <main key="meet" className="animate-page-enter mx-auto max-w-5xl space-y-4 px-3.5 pt-3 sm:space-y-5 sm:px-6 sm:pt-4">
          <section className="space-y-2">
            {bannerSlide === 0 && (
              <div key="slide-0" className="animate-page-enter hero-banner rounded-[20px] p-3.5 text-white sm:rounded-[24px] sm:p-5">
                <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        <span className="h-2 w-2 rounded-full bg-[#25bb88]" />
                        {me.gender === 'MALE'
                          ? `${rates.freeVibeCheckSeconds}s free · ${currentRate}c/min after`
                          : `${rates.freeVibeCheckSeconds}s intro · Free for women`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLangModalOpen(true)}
                        className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white"
                      >
                        {currentLang?.label || 'Malayalam'}
                      </button>
                    </div>
                    <h2 className="text-base font-bold tracking-tight text-white sm:text-xl">
                      Who’s on your wave? Instant match
                    </h2>
                    <p className="hidden text-xs text-[#efeaff] sm:block">
                      {me.gender === 'MALE'
                        ? `First ${rates.freeVibeCheckSeconds}s free · ${coinsPerSec}♥/sec after · Identity stays private`
                        : 'Talk anonymously by alias · Camera stays off until both reveal'}
                    </p>
                  </div>

                  <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
                    <div className="flex rounded-xl bg-white/15 p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setRouletteCallType('AUDIO')}
                        className={`rounded-lg px-3 py-1.5 transition ${
                          rouletteCallType === 'AUDIO' ? 'bg-white text-[#6845d7]' : 'text-white/90'
                        }`}
                      >
                        Audio
                      </button>
                      <button
                        type="button"
                        onClick={() => setRouletteCallType('VIDEO')}
                        className={`rounded-lg px-3 py-1.5 transition ${
                          rouletteCallType === 'VIDEO' ? 'bg-white text-[#6845d7]' : 'text-white/90'
                        }`}
                      >
                        Video
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={toggleRoulette}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#242035] hover:brightness-95 sm:flex-initial"
                    >
                      {searchingRoulette ? (
                        <VoiceWave active />
                      ) : rouletteCallType === 'VIDEO' ? (
                        <Video className="h-3.5 w-3.5 text-[#6845d7]" />
                      ) : (
                        <Mic className="h-3.5 w-3.5 text-[#6845d7]" />
                      )}
                      {searchingRoulette ? `Cancel (${queueWaitSec}s)` : 'Quick Match'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {bannerSlide === 1 && (
              <div key="slide-1" className="animate-page-enter rounded-[20px] bg-[#ffe6d7] p-3.5 text-[#4b2331] sm:rounded-[24px] sm:p-5">
                <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#973e2d]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Two takes · {selectedMood}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPromptIdx((i) => i + 1)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#242035]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Next
                      </button>
                    </div>
                    <h2 className="text-sm font-bold leading-snug text-[#242035] sm:text-lg">{currentPrompt.en}</h2>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setTwoTakeChoice(null);
                        setTwoTakePreviewOpen(true);
                      }}
                      className="flex-1 whitespace-nowrap rounded-xl bg-[#242035] px-3.5 py-2 text-white sm:flex-initial"
                    >
                      Play either / or
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-[#812e32]"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      Malayalam
                    </button>
                  </div>
                </div>
              </div>
            )}

            {bannerSlide === 2 && (
              <div key="slide-2" className="animate-page-enter rounded-[20px] border border-[#e7e4ed] bg-[#f0edff] p-3.5 text-[#242035] sm:rounded-[24px] sm:p-5">
                <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#6845d7] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        8 pm IST
                      </span>
                      <span className="text-xs font-bold text-[#5833c6]">Tea break · Evening calls</span>
                    </div>
                    <p className="text-xs text-[#706b80]">
                      Verified hosts come online every evening for relaxed film, music, and everyday conversations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !teaBreakReminder;
                      setTeaBreakReminder(next);
                      notify(next ? 'Evening reminder saved in browser' : 'Reminder cancelled');
                    }}
                    className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#6845d7] px-4 py-2 text-xs font-bold text-white sm:w-auto"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {teaBreakReminder ? 'Reminder set' : 'Remind me'}
                  </button>
                </div>
              </div>
            )}

            {/* Slide Dots + Quick Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Show banner slide ${idx + 1}`}
                    onClick={() => setBannerSlide(idx)}
                    className={`h-2 rounded-full transition-all ${
                      bannerSlide === idx ? 'w-6 bg-[#6845d7]' : 'w-2 bg-[#d5cfe3] hover:bg-[#a69cc2]'
                    }`}
                  />
                ))}
              </div>
              {me.gender === 'MALE' && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="font-medium text-[#706b80]">Match:</span>
                  <button
                    type="button"
                    onClick={() => setPreferredGender(preferredGender === 'FEMALE' ? 'ANY' : 'FEMALE')}
                    className="rounded-full border border-[#e7e4ed] bg-white px-2.5 py-0.5 font-bold text-[#242035]"
                  >
                    {preferredGender === 'FEMALE' ? `Women (+${rates.genderFilterCoins} ♥)` : 'Anyone (0 ♥)'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Scrollable Sparks Strip Above Host Live */}
          <SparksStripSection
            feed={sparksFeed}
            onOpenProfile={(uid) => setProfileModalUserId(uid)}
            onToggleFollow={async (entry) => {
              if (!token) return;
              try {
                if (entry.followStatus === 'NONE') {
                  await apiFetch(`/api/profiles/${entry.host.id}/follow`, { method: 'POST' }, token);
                  notify(`Follow request sent to ${entry.host.nickname}`);
                } else {
                  await apiFetch(`/api/profiles/${entry.host.id}/follow`, { method: 'DELETE' }, token);
                }
                await loadSparksFeed(token);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Follow action failed');
              }
            }}
            onOpenSparkEntry={async (entry) => {
              if (!entry.isUnlocked) {
                setLockedSparkEntry(entry);
                return;
              }
              try {
                if (!token) return;
                const full = await apiFetch<{ sparks?: { items: SparkItem[] } | null; profile: PublicProfile }>(
                  `/api/profiles/${entry.host.id}`,
                  {},
                  token
                );
                if (full.sparks?.items?.length) {
                  setSparkViewerState({ host: full.profile, sparks: full.sparks.items, initialIndex: 0 });
                } else {
                  notify(`${entry.host.nickname} has no active Vibes right now`);
                }
              } catch {
                notify('Could not open Vibe status right now');
              }
            }}
          />

          {/* Main Home Section: Editorial Audio-First Live Lounge */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-[-0.03em] text-[#242035] sm:text-3xl">Host Live</h1>
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#ecf8f1] px-2.5 py-0.5 text-xs font-bold text-[#107758]">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-online-ring absolute inline-flex h-full w-full rounded-full bg-[#25bb88]" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#25bb88]" />
                    </span>
                    {rotatedOnlineHosts.length} available
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6e6782]">
                  {rates.freeVibeCheckSeconds}s free preview first, then {rates.audioCoinsPerMin} hearts/min
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLangModalOpen(true)}
                className="btn-press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e7e4ed] bg-white px-3 py-1.5 text-xs font-bold text-[#242035] hover:border-[#6845d7]/40 hover:text-[#6845d7] sm:px-3.5 sm:py-2"
              >
                <Languages className="h-3.5 w-3.5 text-[#6845d7]" />
                {hostFilterLang ? languages.find((l) => l.code === hostFilterLang)?.label || 'Language' : 'All languages'}
              </button>
            </div>

            {/* Clean Non-Scrolling Language Quick Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={selectAllHostsFilter}
                className={`btn-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  hostFilterLang === '' ? 'bg-[#242035] text-white' : 'border border-[#e7e4ed] bg-white text-[#6e6782]'
                }`}
              >
                All hosts
              </button>
              {[
                ...(hostFilterLang ? languages.filter((l) => l.code === hostFilterLang) : []),
                ...languages.filter((l) => l.code === 'ml' || l.code === 'en'),
              ]
                .filter((l, idx, arr) => arr.findIndex((x) => x.code === l.code) === idx)
                .slice(0, 3)
                .map((l) => (
                  <button
                    key={l.code}
                    onClick={() => applyLanguageChoice(l.code, false)}
                    className={`btn-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      hostFilterLang === l.code
                        ? 'bg-[#242035] text-white'
                        : 'border border-[#e7e4ed] bg-white text-[#6e6782]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setLangModalOpen(true)}
                className="btn-press inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#6845d7]/30 bg-[#f0edff] px-3 py-1.5 text-xs font-bold text-[#5833c6]"
              >
                +{Math.max(0, languages.length - 3)} more
              </button>
            </div>

            {/* Tier 1: Live Now Editorial Portrait Stage */}
            {rotatedOnlineHosts.length > 0 && (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {rotatedOnlineHosts.map((host, idx) => {
                  const isPlaying = playingHostId === host.id;
                  const primaryLang =
                    languages.find((l) => l.code === host.languages[0])?.label || host.languages[0]?.toUpperCase() || '';
                  return (
                    <article
                      key={host.id}
                      className={`card-interactive relative flex flex-col justify-between gap-4 rounded-[24px] border p-4 sm:p-5 ${
                        idx === 0
                          ? 'border-[#6845d7]/30 bg-gradient-to-br from-white via-white to-[#f6f3ff]'
                          : 'border-[#e7e4ed] bg-white'
                      }`}
                    >
                      {/* Top Header: Portrait + Name + Docked Favorite Heart */}
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setProfileModalUserId(host.id)}
                          className="flex min-w-0 items-center gap-3.5 text-left"
                        >
                          <div className="relative shrink-0">
                            <div className="rounded-2xl bg-[#fbfaf8] p-0.5 ring-2 ring-[#25bb88]/45">
                              <AvatarArt avatarId={host.avatarId} nickname={host.nickname} size={60} />
                            </div>
                            <span className="absolute -bottom-1 -right-1 flex items-center gap-1 rounded-full bg-[#107758] px-2 py-0.5 text-[10px] font-bold text-white ring-2 ring-white">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#8ff0c9]" />
                              Live
                            </span>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <h2 className="truncate text-base font-bold tracking-tight text-[#242035] hover:underline">
                                {host.nickname}
                              </h2>
                              <BadgeCheck className="h-4 w-4 shrink-0 text-[#107758]" />
                              {typeof host.ratingAvg === 'number' && host.ratingCount ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fff9eb] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  {host.ratingAvg.toFixed(1)}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                              {primaryLang && (
                                <span className="rounded-full bg-[#fbfaf8] px-2.5 py-0.5 text-[#242035] ring-1 ring-[#e7e4ed]">
                                  {primaryLang}
                                </span>
                              )}
                              {host.topVibeTag ? (
                                <span className="rounded-full bg-[#ffe6d7]/70 px-2.5 py-0.5 text-[#4b2331]">
                                  {host.topVibeTag}
                                </span>
                              ) : host.moods[0] ? (
                                <span className="rounded-full bg-[#ffe6d7]/70 px-2.5 py-0.5 text-[#4b2331]">
                                  {host.moods[0]}
                                </span>
                              ) : null}
                              {host.completedCalls ? (
                                <span className="text-[10px] font-semibold text-[#6e6782]">
                                  {host.completedCalls}+ calls
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </button>

                        {!isFemaleUser && (
                          <button
                            type="button"
                            onClick={() => toggleFavoriteUser(host.id)}
                            title={favoriteIdSet.has(host.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                            className={`btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
                              favoriteIdSet.has(host.id)
                                ? 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                                : 'border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782] hover:bg-[#f0edff]'
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${favoriteIdSet.has(host.id) ? 'fill-current' : ''}`} />
                          </button>
                        )}
                      </div>

                      {/* Bio + Interactive Voice Sample Player Strip */}
                      <div className="space-y-2.5">
                        {host.bio && <p className="line-clamp-2 text-xs leading-relaxed text-[#6e6782]">{host.bio}</p>}

                        <button
                          type="button"
                          onClick={() => playDemoVoiceIntro(host)}
                          className={`btn-press flex w-full items-center justify-between rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                            isPlaying
                              ? 'bg-[#242035] text-white'
                              : 'bg-[#fbfaf8] text-[#5833c6] ring-1 ring-[#e7e4ed] hover:bg-[#f0edff]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <VoiceWave active={isPlaying} />
                            <span>
                              {isPlaying
                                ? 'Playing voice sample'
                                : host.voiceIntroUrl
                                  ? 'Hear real voice intro'
                                  : 'Hear voice preview'}
                            </span>
                          </span>
                          <span className="text-[11px] font-semibold opacity-75">
                            {isPlaying ? 'Stop' : host.voiceIntroUrl ? 'Recorded' : '5s clip'}
                          </span>
                        </button>
                      </div>

                      {/* Voice & Video Stage Actions (Callers only — Hosts receive calls only) */}
                      {!isFemaleUser && (
                        <div
                          className={`grid items-stretch gap-2 ${
                            host.acceptsAudio !== false && host.acceptsVideo !== false ? 'grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {host.acceptsAudio !== false && (
                            <button
                              onClick={() => startDirectCall(host.id, 'AUDIO', host.moods[0])}
                              className="btn-press inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#6845d7] px-3 py-2 text-xs font-bold text-white"
                            >
                              <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                              <span>Audio (❤️ {Math.max(1, Math.round(rates.audioCoinsPerMin / 60))}/sec)</span>
                            </button>
                          )}
                          {host.acceptsVideo !== false && (
                            <button
                              onClick={() => startDirectCall(host.id, 'VIDEO', host.moods[0])}
                              className="btn-press inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#6845d7] bg-[#f0edff] px-3 py-2 text-xs font-bold text-[#5833c6]"
                            >
                              <Video className="h-3.5 w-3.5 shrink-0" />
                              <span>Video Call (❤️ {Math.max(1, Math.round(rates.videoCoinsPerMin / 60))}/sec)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Tier 2: Quiet Compact Rows for Busy / Offline Hosts */}
            {[...busyHosts, ...offlineHosts].length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold text-[#6e6782]">In a call or offline</h2>
                  <span className="text-[11px] text-[#6e6782]">
                    {[...busyHosts, ...offlineHosts].length} hosts
                  </span>
                </div>
                <div className="divide-y divide-[#e7e4ed] overflow-hidden rounded-[20px] border border-[#e7e4ed] bg-white">
                  {[...busyHosts, ...offlineHosts].map((host) => (
                    <div key={host.id} className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="relative shrink-0 opacity-85">
                          <AvatarArt avatarId={host.avatarId} nickname={host.nickname} size={42} />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                              host.isBusy ? 'bg-amber-400' : 'bg-zinc-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#242035]">{host.nickname}</span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                host.isBusy ? 'bg-amber-50 text-amber-800' : 'bg-[#f4f2f7] text-[#6e6782]'
                              }`}
                            >
                              {host.isBusy ? 'In call' : 'Offline'}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-[#6e6782]">
                            {languages.find((l) => l.code === host.languages[0])?.label || host.languages[0]}
                            {host.moods[0] ? ` · ${host.moods[0]}` : ''}
                            {!host.isOnline && host.availabilityHours ? ` · Usual: ${host.availabilityHours}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {!isFemaleUser && (
                          <button
                            type="button"
                            onClick={() => toggleFavoriteUser(host.id)}
                            title={favoriteIdSet.has(host.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                              favoriteIdSet.has(host.id)
                                ? 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                                : 'border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782]'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${favoriteIdSet.has(host.id) ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        {host.isBusy ? (
                          <button
                            type="button"
                            onClick={() => toggleWatchFree(host.id, host.nickname)}
                            className={`btn-press inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold ${
                              watchingFreeIds.includes(host.id)
                                ? 'bg-[#ecf8f1] text-[#107758] ring-1 ring-[#107758]/25'
                                : 'bg-[#fff9eb] text-[#b45309] ring-1 ring-[#ffc359]/40'
                            }`}
                          >
                            <Bell className="h-3 w-3" />
                            {watchingFreeIds.includes(host.id) ? 'Alert set' : 'Notify me'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="cursor-not-allowed rounded-xl bg-[#f4f2f7] px-3 py-2 text-xs font-bold text-[#6e6782] opacity-70"
                          >
                            Offline
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rotatedOnlineHosts.length === 0 && (
              <div className="space-y-3 rounded-[22px] border border-[#e7e4ed] bg-white p-5 text-center">
                <p className="text-xs font-medium text-[#6e6782]">
                  {hostFilterLang ? (
                    <>
                      No hosts are live right now for{' '}
                      <strong className="text-[#242035]">
                        {languages.find((l) => l.code === hostFilterLang)?.label || currentLang?.label || 'this language'}
                      </strong>
                      .
                    </>
                  ) : (
                    'All verified hosts are currently in a call or offline right now.'
                  )}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={toggleRoulette}
                    className="btn-press rounded-2xl bg-[#6845d7] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Try Quick Match in {currentLang?.label}
                  </button>
                  {hostFilterLang && (
                    <button
                      type="button"
                      onClick={selectAllHostsFilter}
                      className="btn-press rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-4 py-2.5 text-xs font-bold text-[#242035]"
                    >
                      Show all hosts
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Weekly Top Voices & Badges Leaderboard */}
            {leaderboard.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 fill-[#f59e0b] text-[#f59e0b]" />
                    <h2 className="text-xs font-bold text-[#242035]">Top Voices This Week</h2>
                  </div>
                  <span className="text-[11px] text-[#6e6782]">Verified & Alias-Only</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {leaderboard.slice(0, 4).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2.5 rounded-[18px] border border-[#e7e4ed] bg-white px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                            entry.rank === 1
                              ? 'bg-[#fff9eb] text-[#b45309] ring-1 ring-[#ffc359]'
                              : 'bg-[#f0edff] text-[#5833c6]'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <AvatarArt avatarId={entry.avatarId} nickname={entry.nickname} size={36} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-[#242035]">{entry.nickname}</span>
                            <span className="shrink-0 rounded-full bg-[#f0edff] px-2 py-0.5 text-[9px] font-bold text-[#5833c6]">
                              {entry.badge}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-[#6e6782] tabular-nums">
                            {entry.weeklyMinutes}m this week
                            {typeof entry.ratingAvg === 'number' ? ` · ★ ${entry.ratingAvg.toFixed(1)}` : ''}
                          </p>
                        </div>
                      </div>

                      {!isFemaleUser && entry.isBusy ? (
                        <button
                          type="button"
                          onClick={() => toggleWatchFree(entry.id, entry.nickname)}
                          className="btn-press shrink-0 rounded-xl bg-[#fff9eb] px-2.5 py-1.5 text-[11px] font-bold text-[#b45309]"
                        >
                          {watchingFreeIds.includes(entry.id) ? 'Alert set' : 'Notify'}
                        </button>
                      ) : !isFemaleUser && entry.isOnline ? (
                        <button
                          type="button"
                          onClick={() => startDirectCall(entry.id, 'AUDIO')}
                          className="btn-press shrink-0 rounded-xl bg-[#6845d7] px-2.5 py-1.5 text-[11px] font-bold text-white"
                        >
                          Call
                        </button>
                      ) : (
                        <span className="shrink-0 text-[10px] font-semibold text-[#6e6782]">
                          {entry.isOnline ? 'Online' : 'Offline'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Topic Selector Strip (Clean Wrapped Pills — No Scrollbar) */}
            <div className="pt-2">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#242035]">Pick a conversation topic</h3>
                <span className="text-[11px] text-[#6e6782]">Used in Quick Match</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {moods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setSelectedMood(m);
                      setPromptIdx(0);
                    }}
                    className={`btn-press whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                      selectedMood === m
                        ? 'border-[#242035] bg-[#242035] text-white'
                        : 'border-[#e7e4ed] bg-white text-[#242035] hover:bg-[#f0edff]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* TAB 2: AGAIN (EDITORIAL 24H RECONNECTS + GROUPED CALL HISTORY) */}
      {tab === 'again' && (
        <main key="again" className="animate-page-enter mx-auto max-w-3xl space-y-6 px-3.5 pt-5 sm:px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-[-0.03em] text-[#242035] sm:text-3xl">Calls</h1>
            <p className="mt-1 text-xs text-[#6e6782]">
              {isFemaleUser
                ? 'Call back recent people, pin favorites, or accept 24-hour mutual invites.'
                : 'Recent talks, quick favorites, and 24-hour mutual alias reconnects.'}
            </p>
          </div>

          {/* Highlighted Mutual Reconnects First */}
          {reconnects.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#242035]">24-hour reconnect invites</h2>
                <span className="rounded-full bg-[#f0edff] px-2.5 py-0.5 text-[11px] font-bold text-[#5833c6]">
                  {reconnects.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {reconnects.map((item) => (
                  <div
                    key={item.id}
                    className={`card-interactive flex flex-col justify-between gap-3 rounded-[22px] border p-4 ${
                      item.status === 'MUTUAL'
                        ? 'border-[#25bb88]/35 bg-[#fcfffd]'
                        : 'border-[#e7e4ed] bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <AvatarArt avatarId={item.peer.avatarId} nickname={item.peer.nickname} size={48} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#242035]">{item.peer.nickname}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.status === 'MUTUAL'
                                ? 'bg-[#ecf8f1] text-[#107758]'
                                : 'bg-[#f0edff] text-[#6845d7]'
                            }`}
                          >
                            {item.status === 'MUTUAL' ? 'Mutual match' : 'Pending'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#6e6782]">{item.topic}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!isFemaleUser && item.status === 'MUTUAL' && (
                        <>
                          <button
                            disabled={!item.peer.isOnline || item.peer.isBusy}
                            onClick={() => startDirectCall(item.peer.id, 'AUDIO', item.topic)}
                            className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6845d7] px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            Audio
                          </button>
                          <button
                            disabled={!item.peer.isOnline || item.peer.isBusy}
                            onClick={() => startDirectCall(item.peer.id, 'VIDEO', item.topic)}
                            className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f0edff] px-3 py-2 text-xs font-bold text-[#5833c6] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Video
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleRemoveReconnect(item.id)}
                        className="rounded-xl border border-[#e7e4ed] bg-white px-3 py-2 text-xs font-bold text-[#6e6782] hover:text-[#b62f3d]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Grouped Recent Call History */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#242035]">Recent calls</h2>
            {recentCalls.length === 0 ? (
              <div className="space-y-3 rounded-[22px] bg-[#f0ecff] p-6">
                <p className="text-xs leading-relaxed text-[#6e6782]">
                  No calls yet. Start a call on <strong>Host Live</strong> to see your recent calls here.
                </p>
                <button
                  onClick={() => setTab('meet')}
                  className="btn-press rounded-2xl bg-[#6845d7] px-5 py-2.5 text-xs font-bold text-white"
                >
                  Browse Host Live
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#e7e4ed] overflow-hidden rounded-[22px] border border-[#e7e4ed] bg-white">
                {recentCalls.map((item) => {
                  const durMm = String(Math.floor(item.durationSeconds / 60)).padStart(2, '0');
                  const durSs = String(item.durationSeconds % 60).padStart(2, '0');
                  const isFav = favoriteIdSet.has(item.peer.id);
                  return (
                    <div
                      key={item.callId}
                      className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <AvatarArt avatarId={item.peer.avatarId} nickname={item.peer.nickname} size={46} />
                          {item.peer.isOnline && !item.peer.isBusy && (
                            <span className="animate-online-ring absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#25bb88]" />
                          )}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                              item.peer.isBusy ? 'bg-amber-400' : item.peer.isOnline ? 'bg-[#25bb88]' : 'bg-zinc-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[#242035]">{item.peer.nickname}</span>
                            {item.peer.isOnline && (
                              <span className="rounded-full bg-[#ecf8f1] px-2 py-0.5 text-[10px] font-bold text-[#107758]">
                                Online
                              </span>
                            )}
                            <span className="rounded-full bg-[#f0edff] px-2 py-0.5 text-[10px] font-bold text-[#5833c6]">
                              {item.callType} {durMm}:{durSs}
                            </span>
                            {(item.status === 'MISSED' || item.status === 'NO_ANSWER' || item.durationSeconds === 0) && (
                              <span className="rounded-full bg-[#fff1f4] px-2 py-0.5 text-[10px] font-bold text-[#e11d48]">
                                Missed
                              </span>
                            )}
                            {me.gender === 'MALE' ? (
                              <span className="text-[11px] font-bold text-[#6e6782] tabular-nums">
                                {item.coinsCharged}c
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-[#107758] tabular-nums">
                                +₹{(item.hostEarnedPaise / 100).toFixed(2)}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6e6782]">
                            {new Date(item.startedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFavoriteUser(item.peer.id)}
                          title={
                            isFemaleUser
                              ? isFav
                                ? 'Unpin caller'
                                : 'Pin caller'
                              : isFav
                                ? 'Remove from Favorites'
                                : 'Add to Favorites'
                          }
                          className={`btn-press flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                            isFav
                              ? isFemaleUser
                                ? 'border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                                : 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                              : 'border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782] hover:bg-[#f0edff]'
                          }`}
                        >
                          {isFemaleUser ? (
                            <Pin className={`h-4 w-4 transition ${isFav ? 'rotate-45 fill-current' : ''}`} />
                          ) : (
                            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                          )}
                        </button>
                        {!isFemaleUser && item.peer.acceptsAudio !== false && (
                          <button
                            disabled={!item.peer.isOnline || item.peer.isBusy}
                            onClick={() => startDirectCall(item.peer.id, 'AUDIO', item.peer.moods?.[0])}
                            className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6845d7] px-3.5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45 sm:flex-initial"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            Audio
                          </button>
                        )}
                        {!isFemaleUser && item.peer.acceptsVideo !== false && (
                          <button
                            disabled={!item.peer.isOnline || item.peer.isBusy}
                            onClick={() => startDirectCall(item.peer.id, 'VIDEO', item.peer.moods?.[0])}
                            className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f0edff] px-3.5 py-2 text-xs font-bold text-[#5833c6] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-initial"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Video
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      )}

      {/* TAB 3: PIN (FEMALE) / FAVORITES (MALE) — TWO-TIER ONLINE FIRST */}
      {tab === 'favorites' && (
        <main key="favorites" className="animate-page-enter mx-auto max-w-3xl space-y-5 px-3.5 pt-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                    isFemaleUser ? 'bg-[#f0edff] text-[#6845d7]' : 'bg-[#ffebed] text-[#d63647]'
                  }`}
                >
                  {isFemaleUser ? (
                    <Pin className="h-5 w-5 rotate-45 fill-current" />
                  ) : (
                    <Heart className="h-5 w-5 fill-current" />
                  )}
                </span>
                <h1 className="text-2xl font-bold tracking-[-0.03em] text-[#242035] sm:text-3xl">{thirdTabLabel}</h1>
                {onlineFavoritesCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecf8f1] px-2.5 py-1 text-[11px] font-bold text-[#107758]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#25bb88]" />
                    {onlineFavoritesCount} online now
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#6e6782]">
                {isFemaleUser
                  ? 'Pin callers from any call or Calls. Online pinned callers always rise to the top with instant alerts.'
                  : 'Your saved hosts. Online hosts always appear first so you can call right away.'}
              </p>
            </div>
          </div>

          {sortedFavorites.length === 0 ? (
            <div className="space-y-4 rounded-[22px] bg-[#f0ecff] p-6">
              <div className="flex items-center gap-2.5">
                {isFemaleUser ? (
                  <Pin className="h-5 w-5 rotate-45 text-[#6845d7]" />
                ) : (
                  <Heart className="h-5 w-5 text-[#d63647]" />
                )}
                <h2 className="text-base font-bold text-[#242035]">
                  {isFemaleUser ? 'No pinned callers yet' : 'No favorites saved yet'}
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#6e6782]">
                {isFemaleUser
                  ? 'Tap Pin during a call, on your session receipt, or in Calls to keep favorite callers here.'
                  : 'Tap the heart on any host in Host Live, during a call, or on your receipt to save them here.'}
              </p>
              <button
                onClick={() => setTab(isFemaleUser ? 'again' : 'meet')}
                className="btn-press rounded-2xl bg-[#6845d7] px-5 py-3 text-xs font-bold text-white"
              >
                {isFemaleUser ? 'Open Recent Calls' : 'Browse Host Live'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Tier 1: Online Right Now */}
              {sortedFavorites.some((f) => f.isOnline) && (
                <div className="space-y-2.5">
                  <h2 className="text-xs font-bold text-[#107758]">Online right now</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {sortedFavorites
                      .filter((f) => f.isOnline)
                      .map((fav) => (
                        <div
                          key={fav.id}
                          className="card-interactive flex flex-col justify-between gap-3.5 rounded-[22px] border border-[#25bb88]/40 bg-[#fcfffd] p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                <AvatarArt avatarId={fav.avatarId} nickname={fav.nickname} size={52} />
                                {!fav.isBusy && (
                                  <span className="animate-online-ring absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#25bb88]" />
                                )}
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
                                    fav.isBusy ? 'bg-amber-400' : 'bg-[#25bb88]'
                                  }`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-bold text-[#242035]">{fav.nickname}</span>
                                  {fav.isVerifiedHost && <BadgeCheck className="h-4 w-4 shrink-0 text-[#107758]" />}
                                </div>
                                <span
                                  className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    fav.isBusy ? 'bg-amber-50 text-amber-800' : 'bg-[#ecf8f1] text-[#107758]'
                                  }`}
                                >
                                  {fav.isBusy ? 'In call' : 'Online now'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleFavoriteUser(fav.id)}
                              title={isFemaleUser ? 'Unpin caller' : 'Remove from Favorites'}
                              className={`btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                                isFemaleUser
                                  ? 'border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                                  : 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                              }`}
                            >
                              {isFemaleUser ? (
                                <Pin className="h-4 w-4 rotate-45 fill-current" />
                              ) : (
                                <Heart className="h-4 w-4 fill-current" />
                              )}
                            </button>
                          </div>

                          {!isFemaleUser && (
                            <div
                              className={`grid gap-2 ${
                                fav.acceptsAudio !== false && fav.acceptsVideo !== false
                                  ? 'grid-cols-2'
                                  : 'grid-cols-1'
                              }`}
                            >
                              {fav.acceptsAudio !== false && (
                                <button
                                  disabled={fav.isBusy}
                                  onClick={() => startDirectCall(fav.id, 'AUDIO', fav.moods?.[0])}
                                  className="btn-press inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl bg-[#6845d7] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                                >
                                  <PhoneCall className="h-3.5 w-3.5" />
                                  Audio
                                </button>
                              )}
                              {fav.acceptsVideo !== false && (
                                <button
                                  disabled={fav.isBusy}
                                  onClick={() => startDirectCall(fav.id, 'VIDEO', fav.moods?.[0])}
                                  className="btn-press inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl bg-[#f0edff] px-3 py-2 text-xs font-bold text-[#5833c6] disabled:opacity-50"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  Video
                                </button>
                              )}
                            </div>
                          )}

                          {/* Private Pin Note (Girls only) */}
                          {isFemaleUser &&
                            (editingNoteUserId === fav.id ? (
                              <div className="flex gap-1.5">
                                <input
                                  value={editingNoteText}
                                  maxLength={240}
                                  onChange={(e) => setEditingNoteText(e.target.value)}
                                  placeholder="Add a personal note..."
                                  className="min-w-0 flex-1 rounded-xl border border-[#e7e4ed] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#6845d7]"
                                />
                                <button
                                  type="button"
                                  disabled={savingPinNote}
                                  onClick={() => savePinNoteInTab(fav.id)}
                                  className="rounded-xl bg-[#6845d7] px-2.5 py-1.5 text-[11px] font-bold text-white"
                                >
                                  {savingPinNote ? '...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteUserId(null)}
                                  className="rounded-xl border border-[#e7e4ed] bg-white px-2 py-1.5 text-[11px] font-bold text-[#6e6782]"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f7f4ff] px-3 py-1.5 text-xs">
                                <span className="truncate text-[#4f4763]">
                                  {fav.note ? `📝 ${fav.note}` : 'No note yet'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteUserId(fav.id);
                                    setEditingNoteText(fav.note ?? '');
                                  }}
                                  className="shrink-0 text-[11px] font-bold text-[#5833c6] hover:underline"
                                >
                                  {fav.note ? 'Edit' : '+ Note'}
                                </button>
                              </div>
                            ))}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Tier 2: Currently Offline */}
              {sortedFavorites.some((f) => !f.isOnline) && (
                <div className="space-y-2">
                  <h2 className="text-xs font-bold text-[#6e6782]">Currently offline</h2>
                  <div className="divide-y divide-[#e7e4ed] overflow-hidden rounded-[20px] border border-[#e7e4ed] bg-white">
                    {sortedFavorites
                      .filter((f) => !f.isOnline)
                      .map((fav) => (
                        <div key={fav.id} className="space-y-2 px-4 py-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="relative shrink-0 opacity-85">
                                <AvatarArt avatarId={fav.avatarId} nickname={fav.nickname} size={42} />
                                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-zinc-400 ring-2 ring-white" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-sm font-bold text-[#242035]">{fav.nickname}</span>
                                  {fav.isVerifiedHost && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#107758]" />}
                                </div>
                                <p className="truncate text-[11px] text-[#6e6782]">
                                  {languages.find((l) => l.code === fav.languages[0])?.label || fav.languages[0]}
                                  {fav.moods?.[0] ? ` · ${fav.moods[0]}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {isFemaleUser && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteUserId(fav.id);
                                    setEditingNoteText(fav.note ?? '');
                                  }}
                                  className="rounded-xl border border-[#e7e4ed] bg-[#fbfaf8] px-2.5 py-2 text-[11px] font-bold text-[#5833c6]"
                                >
                                  {fav.note ? 'Edit note' : '+ Note'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleFavoriteUser(fav.id)}
                                title={isFemaleUser ? 'Unpin caller' : 'Remove from Favorites'}
                                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                                  isFemaleUser
                                    ? 'border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                                    : 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                                }`}
                              >
                                {isFemaleUser ? (
                                  <Pin className="h-3.5 w-3.5 rotate-45 fill-current" />
                                ) : (
                                  <Heart className="h-3.5 w-3.5 fill-current" />
                                )}
                              </button>
                              {!isFemaleUser && (
                                <button
                                  type="button"
                                  disabled
                                  className="cursor-not-allowed rounded-xl bg-[#f4f2f7] px-3 py-2 text-xs font-bold text-[#6e6782] opacity-70"
                                >
                                  Offline
                                </button>
                              )}
                            </div>
                          </div>

                          {isFemaleUser &&
                            (editingNoteUserId === fav.id ? (
                              <div className="flex gap-1.5">
                                <input
                                  value={editingNoteText}
                                  maxLength={240}
                                  onChange={(e) => setEditingNoteText(e.target.value)}
                                  placeholder="Add a personal note..."
                                  className="min-w-0 flex-1 rounded-xl border border-[#e7e4ed] bg-[#fbfaf8] px-2.5 py-1.5 text-xs outline-none focus:border-[#6845d7]"
                                />
                                <button
                                  type="button"
                                  disabled={savingPinNote}
                                  onClick={() => savePinNoteInTab(fav.id)}
                                  className="rounded-xl bg-[#6845d7] px-2.5 py-1.5 text-[11px] font-bold text-white"
                                >
                                  {savingPinNote ? '...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteUserId(null)}
                                  className="rounded-xl border border-[#e7e4ed] bg-white px-2 py-1.5 text-[11px] font-bold text-[#6e6782]"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : fav.note ? (
                              <p className="rounded-xl bg-[#f7f4ff] px-3 py-1.5 text-xs text-[#4f4763]">📝 {fav.note}</p>
                            ) : null)}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {/* TAB 3: COINS (MALE) / HOST STUDIO (FEMALE) */}
      {tab === 'wallet' && (
        <main key="wallet" className="animate-page-enter mx-auto max-w-4xl space-y-6 px-4 pt-6 sm:px-6">
          {me.gender === 'MALE' ? (
            <>
              <section className="hero-banner flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6 text-white">
                <div>
                  <p className="text-xs font-medium text-[#efeaff]">Available utility balance (non-transferable)</p>
                  <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{me.coinBalance} Hearts</p>
                  <p className="mt-1 text-xs text-[#efeaff] tabular-nums">
                    Approx. {Math.floor(me.coinBalance / Math.max(1, rates.audioCoinsPerMin))} paid min ready (+
                    {rates.freeVibeCheckSeconds}s free per call)
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-3 text-xs backdrop-blur-sm">
                  <p className="font-bold">
                    Audio & Video: {rates.audioCoinsPerMin}♥/min ({Math.round(rates.audioCoinsPerMin / 60)}♥/sec)
                  </p>
                  <p className="mt-0.5 text-[#fff4b5]">First {rates.freeVibeCheckSeconds}s always free</p>
                </div>
              </section>

              {/* Daily Free Check-In Bonus */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#e7e4ed] bg-white p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ffebed] text-[#fc6149]">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#242035]">Daily Check-In Bonus</p>
                      {(walletSummary?.dailyCheckin?.streakDays ?? 0) > 0 && (
                        <span className="rounded-full bg-[#fff9eb] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                          {walletSummary?.dailyCheckin?.streakDays} day streak
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6e6782]">
                      {walletSummary?.dailyCheckin?.checkedInToday
                        ? 'Today’s bonus claimed — come back tomorrow!'
                        : `Claim +${walletSummary?.dailyCheckin?.nextRewardCoins ?? 10} free hearts today`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={claimingCheckin || Boolean(walletSummary?.dailyCheckin?.checkedInToday)}
                  onClick={handleDailyCheckin}
                  className={`btn-press shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold ${
                    walletSummary?.dailyCheckin?.checkedInToday
                      ? 'bg-[#ecf8f1] text-[#107758]'
                      : 'bg-[#6845d7] text-white'
                  }`}
                >
                  {walletSummary?.dailyCheckin?.checkedInToday
                    ? 'Claimed ✓'
                    : claimingCheckin
                      ? 'Claiming...'
                      : `Claim +${walletSummary?.dailyCheckin?.nextRewardCoins ?? 10} ♥`}
                </button>
              </section>

              {/* Promo / Coupon Code Redemption */}
              <section className="rounded-[22px] border border-[#e7e4ed] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#242035]">Have a Promo Code?</h2>
                    <p className="text-[11px] text-[#6e6782]">Redeem offer codes for instant bonus hearts</p>
                  </div>
                  <span className="rounded-full bg-[#f0edff] px-2.5 py-0.5 text-[10px] font-bold text-[#5833c6]">
                    Try WEBTOOLINER50
                  </span>
                </div>
                <form onSubmit={handleClaimPromo} className="mt-3 flex gap-2">
                  <input
                    aria-label="Promo code"
                    spellCheck={false}
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter promo code…"
                    className="min-w-0 flex-1 rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2 text-sm font-bold uppercase outline-none focus:border-[#6845d7]"
                  />
                  <button
                    type="submit"
                    disabled={claimingPromo || !promoCodeInput.trim()}
                    className="btn-press shrink-0 rounded-2xl bg-[#6845d7] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {claimingPromo ? 'Applying…' : 'Apply'}
                  </button>
                </form>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#242035]">Coin Recharge Store</h2>
                  {walletSummary?.isFirstRechargeAvailable && (
                    <span className="rounded-full bg-[#fff9eb] px-2.5 py-0.5 text-[11px] font-bold text-[#b45309]">
                      First recharge offer unlocked
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {packs
                    .filter((p) => p.id !== 'pack-welcome' || walletSummary?.isFirstRechargeAvailable)
                    .map((p, idx, arr) => {
                      const mins = p.totalCoins / Math.max(1, rates.audioCoinsPerMin);
                      const perMinRs = mins > 0 ? p.priceInr / mins : p.priceInr;
                      const isWelcome = p.id === 'pack-welcome';
                      const isBestValue = idx === arr.length - 1 && arr.length > 2;
                      const hasStrike = typeof p.originalPriceInr === 'number' && p.originalPriceInr > p.priceInr;
                      return (
                        <div
                          key={p.id}
                          className={`card-interactive flex flex-col justify-between gap-3 rounded-[22px] border p-4 ${
                            isWelcome
                              ? 'border-[#ffc359] bg-[#fffaf0]'
                              : idx === 1
                                ? 'border-[#6845d7]/40 bg-[#f0edff]'
                                : isBestValue
                                  ? 'border-[#25bb88]/40 bg-[#fcfffd]'
                                  : 'border-[#e7e4ed] bg-white'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#6e6782]">{p.title}</p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {hasStrike && (
                                  <span className="rounded-full bg-[#ecf8f1] px-2 py-0.5 text-[10px] font-extrabold text-[#107758]">
                                    {Math.round(((p.originalPriceInr! - p.priceInr) / p.originalPriceInr!) * 100)}% OFF
                                  </span>
                                )}
                                {isWelcome && (
                                  <span className="rounded-full bg-[#fc6149] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                    2x First Recharge
                                  </span>
                                )}
                                {!isWelcome && idx === 1 && (
                                  <span className="rounded-full bg-[#6845d7] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                    Popular
                                  </span>
                                )}
                                {!isWelcome && isBestValue && (
                                  <span className="rounded-full bg-[#ecf8f1] px-2.5 py-0.5 text-[10px] font-bold text-[#107758]">
                                    Best value
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fc6149]/12 text-[#fc6149]">
                                <Heart className="h-5 w-5 fill-current" />
                              </span>
                              <div>
                                <p className="text-xl font-black tracking-tight text-[#242035] tabular-nums">
                                  {p.totalCoins} Hearts
                                </p>
                                {p.bonusCoins > 0 && (
                                  <p className="text-[11px] font-bold text-[#107758] tabular-nums">
                                    {p.coins} + {p.bonusCoins} bonus
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-[#e7e4ed]/80 pt-3">
                            <div>
                              <div className="flex items-baseline gap-1.5 tabular-nums">
                                {hasStrike && (
                                  <span className="text-xs font-semibold text-[#948da6] line-through">
                                    ₹{p.originalPriceInr}
                                  </span>
                                )}
                                <span className="text-sm font-extrabold text-[#242035]">₹{p.priceInr}</span>
                              </div>
                              <p className="text-[10.5px] text-[#6e6782] tabular-nums">
                                ~{mins.toFixed(1)} mins · ₹{perMinRs.toFixed(1)}/m
                              </p>
                            </div>
                            <button
                              onClick={() => handleBuyPack(p)}
                              className="btn-press shrink-0 rounded-2xl bg-[#242035] px-4 py-2 text-xs font-bold text-white hover:opacity-90 tabular-nums"
                            >
                              Buy ₹{p.priceInr}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-2xl font-bold tracking-tight text-[#242035]">Host studio</h1>
                  <span className="rounded-full bg-[#ecf8f1] px-3 py-1 text-xs font-bold text-[#107758]">
                    KYC: {me.kycStatus}
                  </span>
                </div>

                <div className="hero-banner space-y-3 rounded-[26px] p-6 text-white">
                  <div className="flex items-center justify-between text-xs text-[#efeaff]">
                    <span>Available payout balance</span>
                    <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                      Min ₹{((walletSummary?.minPayoutPaise ?? 120000) / 100).toFixed(0)}
                    </span>
                  </div>
                  <p className="text-4xl font-bold tracking-tight tabular-nums">
                    ₹{(me.hostEarningsPaise / 100).toFixed(2)}
                  </p>
                  <p className="text-xs text-[#efeaff]">
                    Before TDS / applicable tax deductions. Decline any call freely without ranking penalty.
                  </p>
                  {me.kycStatus === 'APPROVED' && (
                    <button
                      onClick={() => setPayoutModalOpen(true)}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-sm font-bold text-[#242035]"
                    >
                      <Wallet className="h-4 w-4 text-[#6845d7]" />
                      Request UPI payout
                    </button>
                  )}
                </div>

                {/* Daily Talk Streak Target (+₹50 Bonus for 4 Hrs / 240 Paid Mins/Day) */}
                {walletSummary?.dailyStreak && (
                  <div className="space-y-3 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#242035]">Daily Streak Target</p>
                        <p className="text-xs text-[#6e6782]">
                          Talk {walletSummary.dailyStreak.targetMinutes} paid mins today to earn +₹
                          {(walletSummary.dailyStreak.bonusPaise / 100).toFixed(0)} bonus
                        </p>
                      </div>
                      <span className="rounded-full bg-[#fff9eb] px-2.5 py-1 text-xs font-bold text-[#b45309] tabular-nums">
                        {walletSummary.dailyStreak.todayMinutes} / {walletSummary.dailyStreak.targetMinutes}m
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f0edff]">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (walletSummary.dailyStreak.todayMinutes / walletSummary.dailyStreak.targetMinutes) * 100
                            )
                          )}%`,
                        }}
                        className="h-full rounded-full bg-[#6845d7] transition-all duration-500"
                      />
                    </div>
                    {walletSummary.dailyStreak.claimedToday ? (
                      <div className="rounded-xl bg-[#ecf8f1] px-3 py-2 text-center text-xs font-bold text-[#107758]">
                        ₹{(walletSummary.dailyStreak.bonusPaise / 100).toFixed(0)} streak bonus claimed today ✓
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!walletSummary.dailyStreak.canClaim || claimingStreak}
                        onClick={handleClaimHostStreak}
                        className="btn-press w-full rounded-2xl bg-[#107758] py-2.5 text-xs font-bold text-white disabled:opacity-45"
                      >
                        {claimingStreak
                          ? 'Crediting...'
                          : walletSummary.dailyStreak.canClaim
                            ? `Claim ₹${(walletSummary.dailyStreak.bonusPaise / 100).toFixed(0)} Bonus`
                            : `${Math.max(
                                0,
                                walletSummary.dailyStreak.targetMinutes - walletSummary.dailyStreak.todayMinutes
                              )} mins left to unlock ₹${(walletSummary.dailyStreak.bonusPaise / 100).toFixed(0)}`}
                      </button>
                    )}
                  </div>
                )}

                {/* Real Presence Online/Offline Toggle */}
                <div className="space-y-3 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#242035]">
                      {me.isOnline ? 'Available for calls' : 'You’re offline'}
                    </h2>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        me.isOnline ? 'bg-[#ecf8f1] text-[#107758]' : 'bg-[#fff1f2] text-[#be123c]'
                      }`}
                    >
                      {me.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <p className="text-xs text-[#706b80]">
                    Accepting calls earns INR rewards after the first {rates.freeVibeCheckSeconds}s free intro. Leaving
                    or reporting an unsafe caller never hurts your score.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateHostCallModes({ acceptsAudio: me.acceptsAudio === false })}
                      className={`btn-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold ${
                        me.acceptsAudio !== false
                          ? 'bg-[#6845d7] text-white'
                          : 'border border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782]'
                      }`}
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Audio: {me.acceptsAudio !== false ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateHostCallModes({ acceptsVideo: me.acceptsVideo === false })}
                      className={`btn-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold ${
                        me.acceptsVideo !== false
                          ? 'bg-[#fc6149] text-white'
                          : 'border border-[#e7e4ed] bg-[#fbfaf8] text-[#6e6782]'
                      }`}
                    >
                      <Video className="h-3.5 w-3.5" />
                      Video: {me.acceptsVideo !== false ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <button
                    onClick={toggleHostPresence}
                    className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold ${
                      me.isOnline ? 'bg-[#ecf8f1] text-[#047857]' : 'bg-[#fff1f2] text-[#be123c]'
                    }`}
                  >
                    <Mic className="h-4 w-4" />
                    {me.isOnline ? 'Go offline' : 'Go online'}
                  </button>
                </div>

                {/* Host Profile Photo Upload (256x256 square, shown on Host Live & Calls) */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[21px] border border-[#e7e4ed] bg-white p-4">
                  <div className="flex items-center gap-3">
                    <AvatarArt avatarId={me.avatarId} nickname={me.nickname} size={52} />
                    <div>
                      <p className="text-sm font-bold text-[#242035]">Host Profile Picture</p>
                      <p className="text-xs text-[#706b80]">Shown in Host Live & calls (auto-cropped 256×256)</p>
                    </div>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#6845d7] px-4 py-2.5 text-xs font-bold text-white hover:brightness-95">
                    <Camera className="h-3.5 w-3.5" />
                    {uploadingPhoto ? 'Uploading...' : 'Upload photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                {/* Real Voice Intro Recorder (Saved directly to Host Live profile) */}
                <div className="space-y-2.5 rounded-[21px] border border-[#e7e4ed] bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#242035]">Voice Intro Greeting</p>
                      <p className="text-xs text-[#6e6782]">Callers hear this clip directly on Host Live</p>
                    </div>
                    {me.voiceIntroUrl && (
                      <span className="rounded-full bg-[#ecf8f1] px-2.5 py-0.5 text-[10px] font-bold text-[#107758]">
                        Live clip set
                      </span>
                    )}
                  </div>
                  <VoiceRecorderButton
                    value={me.voiceIntroUrl}
                    onChange={saveHostVoiceIntro}
                    maxSeconds={8}
                    label="Record 8s intro"
                  />
                </div>
              </section>

              {me.kycStatus !== 'APPROVED' && (
                <form onSubmit={handleSubmitKyc} className="space-y-4 rounded-[21px] border border-[#e7e4ed] bg-white p-6">
                  <div>
                    <h2 className="text-base font-bold text-[#242035]">Host Verification (KYC)</h2>
                    <p className="mt-1 text-xs text-[#6e6782]">
                      Verified privately to protect hosts & enable UPI payouts. Your photo & UPI stay hidden from callers.
                    </p>
                  </div>

                  {/* Step 1: Voice Sample Recording (Required) */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#242035]">1. Voice sample (5–8s · Required)</p>
                    <VoiceRecorderButton
                      value={kycVoiceUrl || null}
                      onChange={(val) => setKycVoiceUrl(val || '')}
                      maxSeconds={8}
                      label="Record voice sample"
                    />
                  </div>

                  {/* Step 2: Optional Selfie Photo */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] p-3">
                    <div className="flex items-center gap-3">
                      {kycSelfieUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={kycSelfieUrl}
                          alt="KYC Selfie preview"
                          className="h-12 w-12 rounded-xl object-cover ring-1 ring-[#e7e4ed]"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f0edff] text-[#6845d7]">
                          <Camera className="h-5 w-5" />
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-bold text-[#242035]">2. Selfie photo check (Optional)</p>
                        <p className="text-[11px] text-[#6e6782]">
                          {kycSelfieUrl ? 'Selfie attached cleanly' : 'Optional — upload a clear selfie if desired'}
                        </p>
                      </div>
                    </div>
                    <label className="btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6845d7] px-3.5 py-2 text-xs font-bold text-white">
                      <Camera className="h-3.5 w-3.5" />
                      {uploadingKycSelfie ? 'Processing...' : kycSelfieUrl ? 'Change' : 'Capture / Upload'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="user"
                        onChange={handleKycSelfieUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={kycUpiId}
                      onChange={(e) => setKycUpiId(e.target.value)}
                      placeholder="Your UPI ID (optional — add before payout)"
                      className="w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2.5 text-xs outline-none focus:border-[#6845d7]"
                    />
                    <input
                      value={kycPan}
                      onChange={(e) => setKycPan(e.target.value)}
                      placeholder="PAN (optional — avoids 20% TDS)"
                      className="w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2.5 text-xs outline-none focus:border-[#6845d7]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-press min-h-[46px] w-full rounded-2xl bg-[#107758] py-3 text-xs font-bold text-white"
                  >
                    Submit private verification
                  </button>
                </form>
              )}

              <HostEarningsCalculator />
            </>
          )}

          {/* Ledger */}
          <section className="rounded-[21px] border border-[#e7e4ed] bg-white p-5">
            <h3 className="mb-3 text-sm font-bold text-[#242035]">Recent Ledger & Receipts</h3>
            <div className="space-y-2.5 text-xs">
              {walletSummary?.transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between border-b border-[#e7e4ed] pb-2.5">
                  <div>
                    <p className="font-bold text-[#242035]">{t.description}</p>
                    <p className="text-[11px] text-[#706b80]">{t.tx_type}</p>
                  </div>
                  <span className={`font-bold tabular-nums ${t.amount >= 0 ? 'text-[#107758]' : 'text-[#fc6149]'}`}>
                    {t.ledger_type === 'HOST_EARNING'
                      ? `${t.amount >= 0 ? '+' : ''}₹${(t.amount / 100).toFixed(2)}`
                      : `${t.amount >= 0 ? '+' : ''}${t.amount}c`}
                  </span>
                </div>
              ))}
              {(!walletSummary || walletSummary.transactions.length === 0) && (
                <p className="text-[#706b80]">No transactions yet.</p>
              )}
            </div>
          </section>
        </main>
      )}

      {/* TAB 5: ME & SAFETY CENTRE (CLEAN TABBED LAYOUT) */}
      {tab === 'me' && (
        <main key="me" className="animate-page-enter mx-auto max-w-3xl space-y-5 px-3.5 pt-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold tracking-[-0.03em] text-[#242035] sm:text-3xl">Profile & Safety</h1>
            <div className="grid grid-cols-2 gap-1 rounded-full border border-[#e7e4ed] bg-white p-1">
              <button
                type="button"
                onClick={() => setMeTabSection('profile')}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  meTabSection === 'profile' ? 'bg-[#6845d7] text-white' : 'text-[#6e6782]'
                }`}
              >
                Profile & Language
              </button>
              <button
                type="button"
                onClick={() => setMeTabSection('safety')}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  meTabSection === 'safety' ? 'bg-[#6845d7] text-white' : 'text-[#6e6782]'
                }`}
              >
                Safety & Account
              </button>
            </div>
          </div>

          {meTabSection === 'profile' ? (
            <>
              {/* Wallet / Payout Summary Card */}
              <div className="flex items-center justify-between gap-3 rounded-[22px] bg-gradient-to-br from-[#161224] to-[#281a52] p-5 text-white">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                      isFemaleUser ? 'bg-[#6d28d9]/30 text-[#c4b5fd]' : 'bg-[#f43f5e]/20 text-[#f43f5e]'
                    }`}
                  >
                    {isFemaleUser ? <Wallet className="h-5 w-5" /> : <Heart className="h-5 w-5 fill-current" />}
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-[#d6ceeb]">
                      {isFemaleUser ? 'Host Payout Wallet' : 'Wallet Balance'}
                    </p>
                    <p className="text-xl font-extrabold tabular-nums">
                      {isFemaleUser ? `₹${(me.hostEarningsPaise / 100).toFixed(2)}` : `${me.coinBalance} Hearts`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('wallet')}
                  className="btn-press rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#161224]"
                >
                  {isFemaleUser ? 'Earnings' : '+ Add Hearts'}
                </button>
              </div>

              {/* Quick Navigation Shortcuts */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setProfileModalUserId(me.id)}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  <User className="h-4 w-4 text-[#6d28d9]" />
                  <span>My Public Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFollowRequestsModalOpen(true)}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  <Sparkles className="h-4 w-4 text-[#f43f5e]" />
                  <span>
                    {pendingFollowRequestsCount > 0 ? `Requests (${pendingFollowRequestsCount})` : 'Followers & Requests'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('again')}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  <RotateCcw className="h-4 w-4 text-[#6d28d9]" />
                  <span>Recent Calls</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('favorites')}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  {isFemaleUser ? (
                    <Pin className="h-4 w-4 rotate-45 text-[#6d28d9]" />
                  ) : (
                    <Heart className="h-4 w-4 text-[#f43f5e]" />
                  )}
                  <span>{thirdTabLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLangModalOpen(true)}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  <Languages className="h-4 w-4 text-[#6d28d9]" />
                  <span>Language</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMeTabSection('safety')}
                  className="flex items-center gap-2 rounded-2xl border border-[#e9e5f2] bg-white px-3 py-2.5 text-left text-xs font-bold text-[#161224] hover:border-[#6d28d9]/30"
                >
                  <Shield className="h-4 w-4 text-[#f43f5e]" />
                  <span>Safety &amp; Help</span>
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4 rounded-[22px] border border-[#e9e5f2] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5">
                  <AvatarArt avatarId={editAvatar} nickname={editNickname || me.nickname} size={64} />
                  <div>
                    <h2 className="text-lg font-bold text-[#242035]">{me.nickname}</h2>
                    <p className="text-xs text-[#6e6782]">
                      {me.publicHandle} · Trust {me.trustScore}/100
                    </p>
                  </div>
                </div>
                <label className="btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#f0edff] px-3.5 py-2 text-xs font-bold text-[#5833c6] hover:brightness-95">
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'Uploading...' : 'Upload photo'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#242035]">Photo or Buddy Avatar</label>
                  {editAvatar.startsWith('data:image/') && (
                    <button
                      type="button"
                      onClick={() => setEditAvatar('avatar-1')}
                      className="text-[11px] font-bold text-[#b62f3d] hover:underline"
                    >
                      Remove photo
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setEditAvatar(av)}
                      className={`relative rounded-full p-0.5 transition ${
                        editAvatar === av ? 'ring-2 ring-[#6845d7]' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <AvatarArt avatarId={av} nickname={editNickname || me.nickname} size={44} />
                      {editAvatar === av && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#6845d7] text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#fbfaf8] px-4 py-3 ring-1 ring-[#e7e4ed]">
                <div>
                  <p className="text-xs font-bold text-[#242035]">Conversation language</p>
                  <p className="text-[11px] text-[#6e6782]">
                    {currentLang?.label} ({currentLang?.native})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLangModalOpen(true)}
                  className="btn-press rounded-xl bg-[#f0edff] px-3 py-1.5 text-xs font-bold text-[#5833c6]"
                >
                  Change
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#242035]">Public Alias</label>
                <input
                  required
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2.5 text-sm outline-none focus:border-[#6845d7]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#242035]">Short Bio</label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Topics you enjoy talking about..."
                  className="mt-1.5 w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2.5 text-sm outline-none focus:border-[#6845d7]"
                />
              </div>

              {isFemaleUser && (
                <div>
                  <label className="block text-xs font-bold text-[#242035]">Usual Online Hours (shown when offline)</label>
                  <input
                    value={editAvailabilityHours}
                    maxLength={60}
                    onChange={(e) => setEditAvailabilityHours(e.target.value)}
                    placeholder="e.g. 8 PM – 11 PM IST"
                    className="mt-1.5 w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2 text-sm outline-none focus:border-[#6845d7]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {['Morning 9–12', 'Evening 6–9', 'Night 8–11', 'Late Night 10–1'].map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setEditAvailabilityHours(slot)}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                          editAvailabilityHours === slot
                            ? 'bg-[#6845d7] text-white'
                            : 'bg-[#f0edff] text-[#5833c6] hover:brightness-95'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="btn-press min-h-[46px] w-full rounded-2xl bg-[#6845d7] py-2.5 text-sm font-bold text-white"
              >
                {savingProfile ? 'Saving...' : 'Save profile'}
              </button>
              </form>

              <section className="space-y-4 rounded-[22px] border border-[#e7e4ed] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base font-bold text-[#242035]">
                    <Gift className="h-4 w-4 text-[#6845d7]" />
                    Invite Friends & Earn Hearts
                  </div>
                  <span className="rounded-full bg-[#f0edff] px-2.5 py-0.5 text-[11px] font-bold text-[#5833c6]">
                    +50 ♥ you · +30 ♥ friend
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#6e6782]">
                  Share your private invite code. When a friend redeems it, you earn <strong className="text-[#242035]">50 hearts</strong> and they get <strong className="text-[#242035]">30 hearts</strong> instantly.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#fbfaf8] px-4 py-3 ring-1 ring-[#e7e4ed]">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#6e6782]">Your Invite Code</p>
                    <p translate="no" className="mt-0.5 font-mono text-base font-extrabold tracking-wider text-[#242035]">
                      {referralSummary?.inviteCode || me.publicHandle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const code = referralSummary?.inviteCode || me.publicHandle;
                      navigator.clipboard?.writeText(code).then(
                        () => notify('Invite code copied!'),
                        () => notify(`Your invite code: ${code}`)
                      );
                    }}
                    className="btn-press rounded-xl bg-[#6845d7] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    Copy code
                  </button>
                </div>

                {referralSummary && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-[#fbfaf8] px-3.5 py-2.5 ring-1 ring-[#e7e4ed]">
                      <p className="text-[11px] font-semibold text-[#6e6782]">Friends Invited</p>
                      <p className="mt-0.5 text-base font-extrabold text-[#242035]">{referralSummary.invitedCount}</p>
                    </div>
                    <div className="rounded-2xl bg-[#fbfaf8] px-3.5 py-2.5 ring-1 ring-[#e7e4ed]">
                      <p className="text-[11px] font-semibold text-[#6e6782]">Referral Earned</p>
                      <p className="mt-0.5 text-base font-extrabold text-[#107758]">+{referralSummary.totalCoinsEarned} ♥</p>
                    </div>
                  </div>
                )}

                {referralSummary?.hasRedeemedInvite ? (
                  <div className="flex items-center gap-2 rounded-2xl bg-[#ecf8f1] px-3.5 py-2.5 text-xs font-bold text-[#107758]">
                    <Check className="h-4 w-4 shrink-0" />
                    Friend invite code already redeemed on your account.
                  </div>
                ) : (
                  <form onSubmit={handleClaimReferral} className="space-y-2 border-t border-[#efecf4] pt-3">
                    <label className="block text-xs font-bold text-[#242035]">Have a friend&apos;s invite code?</label>
                    <div className="flex gap-2">
                      <input
                        value={referralCodeInput}
                        onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                        placeholder="e.g. KD-1234"
                        className="min-w-0 flex-1 rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2 text-sm font-semibold uppercase outline-none focus:border-[#6845d7]"
                      />
                      <button
                        type="submit"
                        disabled={claimingReferral || !referralCodeInput.trim()}
                        className="btn-press shrink-0 rounded-2xl bg-[#242035] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {claimingReferral ? 'Claiming...' : 'Redeem'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Prominent Log out button on Profile */}
              <button
                type="button"
                onClick={logout}
                className="btn-press flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#f43f5e]/25 bg-[#fff1f4] py-3 text-sm font-extrabold text-[#f43f5e] transition hover:brightness-95"
              >
                <LogOut className="h-4 w-4" />
                Log out
              </button>
            </>
          ) : (
            <section className="space-y-4 rounded-[22px] border border-[#e7e4ed] bg-white p-6">
              <div className="flex items-center gap-2 text-base font-bold text-[#242035]">
                <Shield className="h-4 w-4 text-[#107758]" />
                Safety Centre
              </div>
              <p className="text-xs leading-relaxed text-[#6e6782]">
                Your alias is visible in calls; your phone number stays strictly private. End, block, or report at any
                moment — paid time pauses on report.
              </p>

              {/* My Reports */}
              <div>
                <h3 className="mb-2 text-xs font-bold text-[#6e6782]">My Reports</h3>
                {safetyOverview.reports.length === 0 ? (
                  <p className="text-xs text-[#6e6782]">No reports submitted.</p>
                ) : (
                  <div className="space-y-2">
                    {safetyOverview.reports.slice(0, 5).map((r) => (
                      <div key={r.id} className="rounded-2xl bg-[#fbfaf8] px-3.5 py-2.5 text-xs ring-1 ring-[#e7e4ed]">
                        <div className="flex items-center justify-between font-bold text-[#242035]">
                          <span>Case #{r.id.slice(0, 6)} · {r.reported_nickname}</span>
                          <span className="text-[#6845d7]">{r.status}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6e6782]">{r.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blocked Accounts */}
              <div>
                <h3 className="mb-2 text-xs font-bold text-[#6e6782]">Blocked Accounts</h3>
                {safetyOverview.blocks.length === 0 ? (
                  <p className="text-xs text-[#6e6782]">Your block list is empty.</p>
                ) : (
                  <div className="space-y-2">
                    {safetyOverview.blocks.map((b) => (
                      <div key={b.blocked_id} className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#242035]">
                          {b.nickname} ({b.public_handle})
                        </span>
                        <button
                          onClick={() => handleUnblock(b.blocked_id)}
                          className="rounded-full border border-[#e7e4ed] bg-white px-3 py-1 font-bold text-[#242035] hover:bg-[#f0edff]"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* In-App Help & Payment Support */}
              <div className="border-t border-[#e7e4ed] pt-4">
                <h3 className="text-xs font-bold text-[#242035]">Help & Payment Support</h3>
                <p className="mt-0.5 text-[11px] text-[#6e6782]">
                  Report payment delays, KYC queries, or call issues directly to our team.
                </p>
                <form onSubmit={handleSubmitSupport} className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Support category"
                      value={supportCategory}
                      onChange={(e) =>
                        setSupportCategory(
                          e.target.value as 'Payment / Coins' | 'Host KYC / Payout' | 'Call Quality' | 'Account / Other'
                        )
                      }
                      className="rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3 py-2 text-xs font-semibold text-[#242035] outline-none focus:border-[#6845d7]"
                    >
                      <option>Payment / Coins</option>
                      <option>Host KYC / Payout</option>
                      <option>Call Quality</option>
                      <option>Account / Other</option>
                    </select>
                    <input
                      required
                      aria-label="Support subject"
                      value={supportSubject}
                      onChange={(e) => setSupportSubject(e.target.value)}
                      placeholder="Short subject…"
                      className="rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3 py-2 text-xs text-[#242035] outline-none focus:border-[#6845d7]"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    minLength={8}
                    aria-label="Support message"
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Describe your order, handle, or issue…"
                    className="w-full rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3 py-2 text-xs text-[#242035] outline-none focus:border-[#6845d7]"
                  />
                  <button
                    type="submit"
                    disabled={submittingSupport}
                    className="btn-press rounded-2xl bg-[#242035] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {submittingSupport ? 'Sending…' : 'Send support ticket'}
                  </button>
                </form>

                {supportTickets.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {supportTickets.slice(0, 4).map((t) => (
                      <div key={t.id} className="rounded-2xl bg-[#fbfaf8] px-3.5 py-2.5 text-xs ring-1 ring-[#e7e4ed]">
                        <div className="flex items-center justify-between font-bold text-[#242035]">
                          <span className="truncate">
                            {t.category} · {t.subject}
                          </span>
                          <span className={t.status === 'RESOLVED' ? 'text-[#107758]' : 'text-[#6845d7]'}>
                            {t.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6e6782]">{t.message}</p>
                        {t.admin_reply && (
                          <p className="mt-1 rounded-xl bg-[#ecf8f1] px-2.5 py-1.5 text-[11px] font-medium text-[#107758]">
                            Support Reply: {t.admin_reply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="divide-y divide-[#e7e4ed] border-t border-[#e7e4ed] pt-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(true)}
                  className="flex w-full items-center justify-between py-3 text-left text-[#242035]"
                >
                  <span>Community rules & privacy notice</span>
                  <ChevronRight className="h-4 w-4 text-[#6e6782]" />
                </button>
                <Link href="/admin" className="flex w-full items-center justify-between py-3 text-[#242035]">
                  <span>Staff Moderation & Admin Desk</span>
                  <ChevronRight className="h-4 w-4 text-[#6e6782]" />
                </Link>
                <Link href="/delete-account" className="flex w-full items-center justify-between py-3 text-[#242035]">
                  <span>Web Account Deletion Request</span>
                  <ChevronRight className="h-4 w-4 text-[#6e6782]" />
                </Link>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  onClick={logout}
                  className="btn-press inline-flex items-center gap-1.5 rounded-2xl bg-[#f3eeff] px-4 py-2.5 text-xs font-bold text-[#6d28d9]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Log out
                </button>
                <button
                  onClick={handleDeleteOwnAccount}
                  className="btn-press inline-flex items-center gap-1.5 rounded-2xl bg-[#ffebed] px-4 py-2.5 text-xs font-bold text-[#b62f3d]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete account
                </button>
              </div>
            </section>
          )}
        </main>
      )}

      {/* Sticky Closable Moving Recharge Offers Slider (Host Live · Boys only) */}
      {tab === 'meet' &&
        !isFemaleUser &&
        !hideHostOfferBar &&
        (() => {
          const offers = packs.filter((p) => p.id !== 'pack-welcome' || walletSummary?.isFirstRechargeAvailable);
          if (offers.length === 0) return null;
          const activeSlide = offerSlideIdx % offers.length;
          return (
            <div className="fixed bottom-[74px] left-3 right-3 z-20 mx-auto max-w-xl md:bottom-4">
              <div className="animate-modal-pop rounded-[22px] border border-[#ffc359] bg-[#fffaf0]/95 px-3.5 py-2.5 shadow-[0_12px_32px_rgba(36,32,53,0.18)] backdrop-blur-md">
                <div className="overflow-hidden">
                  <div
                    className="flex transition-transform duration-500 ease-out"
                    style={{ transform: `translateX(-${activeSlide * 100}%)` }}
                  >
                    {offers.map((p, idx) => {
                      const mins = p.totalCoins / Math.max(1, rates.audioCoinsPerMin);
                      const isWelcome = p.id === 'pack-welcome';
                      const isPopular = p.id === 'pack-popular' || (!isWelcome && idx === 1);
                      return (
                        <div key={p.id} className="flex w-full shrink-0 items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white ${
                                isWelcome ? 'bg-[#fc6149]' : isPopular ? 'bg-[#6845d7]' : 'bg-[#242035]'
                              }`}
                            >
                              <Coins className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-xs font-extrabold text-[#242035]">{p.title}</p>
                                {isWelcome && (
                                  <span className="rounded-full bg-[#fc6149] px-2 py-0.5 text-[9px] font-bold text-white">
                                    2x First Offer
                                  </span>
                                )}
                                {!isWelcome && p.bonusCoins > 0 && (
                                  <span className="rounded-full bg-[#ecf8f1] px-2 py-0.5 text-[9px] font-bold text-[#107758]">
                                    +{p.bonusCoins} bonus
                                  </span>
                                )}
                                {!isWelcome && p.bonusCoins === 0 && isPopular && (
                                  <span className="rounded-full bg-[#6845d7] px-2 py-0.5 text-[9px] font-bold text-white">
                                    Popular
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] font-bold text-[#6845d7] tabular-nums">
                                {p.totalCoins} coins{' '}
                                <span className="font-medium text-[#6e6782]">· ~{mins.toFixed(1)} mins</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleBuyPack(p)}
                              className="btn-press rounded-xl bg-[#242035] px-3 py-2 text-xs font-bold text-white hover:opacity-90 tabular-nums"
                            >
                              ₹{p.priceInr}
                            </button>
                            <button
                              type="button"
                              onClick={() => setHideHostOfferBar(true)}
                              aria-label="Close recharge offers"
                              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#242035]/10 text-[#242035] transition hover:bg-[#242035]/20"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Moving Slide Dots & All Offers Shortcut */}
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#f3e5c7] pt-1.5">
                  <div className="flex items-center gap-1.5">
                    {offers.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={`Show ${p.title}`}
                        onClick={() => setOfferSlideIdx(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          activeSlide === idx ? 'w-5 bg-[#fc6149]' : 'w-1.5 bg-[#e5d2ad] hover:bg-[#c8a96e]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="font-semibold text-[#6b657d] tabular-nums">Bal {me.coinBalance} ♥</span>
                    <button
                      type="button"
                      onClick={() => setTab('wallet')}
                      className="font-bold text-[#5833c6] hover:underline"
                    >
                      All packs →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Mobile 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#e7e4ed] bg-[#fffeff]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 py-2">
          {[
            { key: 'meet', label: firstTabLabel, Icon: isFemaleUser ? Mic : Phone },
            { key: 'again', label: 'Calls', Icon: RotateCcw },
            { key: 'favorites', label: thirdTabLabel, Icon: isFemaleUser ? Pin : Heart },
            { key: 'wallet', label: fourthTabLabel, Icon: me.gender === 'MALE' ? Wallet : BarChart3 },
            { key: 'me', label: 'Me', Icon: User },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key as TabKey)}
              className={`btn-press relative flex flex-col items-center gap-1 whitespace-nowrap py-1 text-[10px] font-bold transition sm:text-[11px] ${
                tab === key ? 'text-[#6845d7]' : 'text-[#777183]'
              }`}
            >
              <span className="relative">
                <Icon
                  className={`h-5 w-5 transition-transform duration-150 ${tab === key ? 'scale-110' : ''} ${
                    key === 'favorites' && isFemaleUser ? 'rotate-45' : ''
                  }`}
                />
                {key === 'favorites' && onlineFavoritesCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25bb88] px-1 text-[9px] font-bold text-white">
                    {onlineFavoritesCount}
                  </span>
                )}
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* Modals: Language Picker, Malayalam Prompt, Two Takes Preview, Payout, Community Rules */}
      {langModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop flex max-h-[82vh] w-full max-w-md flex-col overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#242035]">All Indian languages & English</h3>
              <button
                type="button"
                aria-label="Close language modal"
                onClick={() => setLangModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              aria-label="Search language"
              value={langSearch}
              onChange={(e) => setLangSearch(e.target.value)}
              placeholder="Search language..."
              className="mt-3 w-full rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-2.5 text-xs text-[#242035] outline-none focus:border-[#6845d7]"
            />
            <div className="mt-3 flex-1 divide-y divide-[#e7e4ed] overflow-y-auto overscroll-contain pr-1">
              {!langSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    selectAllHostsFilter();
                    setLangModalOpen(false);
                  }}
                  className="flex w-full items-center justify-between py-3 text-left text-sm font-bold text-[#242035]"
                >
                  <span className="flex items-center gap-2">
                    <span>All languages (Show all hosts)</span>
                    <span className="rounded-full bg-[#f0edff] px-2 py-0.5 text-[10px] font-bold text-[#5833c6]">
                      {hosts.filter((h) => h.isOnline).length} live
                    </span>
                  </span>
                  {hostFilterLang === '' ? (
                    <Check className="h-4 w-4 text-[#6845d7]" />
                  ) : (
                    <Globe className="h-4 w-4 text-[#706b80]" />
                  )}
                </button>
              )}
              {languages
                .filter(
                  (l) =>
                    !langSearch.trim() ||
                    l.label.toLowerCase().includes(langSearch.trim().toLowerCase()) ||
                    l.native.toLowerCase().includes(langSearch.trim().toLowerCase())
                )
                .map((l) => {
                  const liveCount = hosts.filter((h) => h.languages.includes(l.code) && h.isOnline).length;
                  return (
                    <button
                      key={l.code}
                      onClick={() => {
                        applyLanguageChoice(l.code, false);
                        setLangModalOpen(false);
                      }}
                      className="flex w-full items-center justify-between py-3 text-left text-sm font-bold text-[#242035]"
                    >
                      <span className="flex items-center gap-2">
                        <span>
                          {l.label} <span className="ml-1 text-xs font-normal text-[#706b80]">({l.native})</span>
                        </span>
                        {liveCount > 0 && (
                          <span className="rounded-full bg-[#ecf8f1] px-2 py-0.5 text-[10px] font-bold text-[#107758]">
                            {liveCount} live
                          </span>
                        )}
                      </span>
                      {selectedLang === l.code ? (
                        <Check className="h-4 w-4 text-[#6845d7]" />
                      ) : (
                        <Globe className="h-4 w-4 text-[#706b80]" />
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {promptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop w-full max-w-sm space-y-4 overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#242035]">Malayalam prompt</h3>
              <button
                type="button"
                aria-label="Close prompt"
                onClick={() => setPromptModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p lang="ml" className="text-lg font-bold leading-[1.65] text-[#242035]">
              {currentPrompt.ml}
            </p>
            <p className="text-xs text-[#706b80]">{currentPrompt.en}</p>
            <button
              onClick={() => setPromptModalOpen(false)}
              className="w-full rounded-2xl bg-[#6845d7] py-3 text-sm font-bold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {twoTakePreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop max-h-[88vh] w-full max-w-sm space-y-3 overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#242035]">Two takes · {deck.label}</h3>
              <button
                type="button"
                aria-label="Close two takes"
                onClick={() => setTwoTakePreviewOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#f0edff] p-3.5 text-xs leading-relaxed text-[#242035]">
              In a live call, both people vote privately — choices reveal only when both pick. Take 30 seconds each to
              explain your pick!
            </div>
            {deck.eitherOr.map((choice, idx) => (
              <button
                key={choice}
                onClick={() => setTwoTakeChoice(idx)}
                className={`w-full rounded-2xl py-3 text-sm font-bold ${
                  twoTakeChoice === idx ? 'bg-[#6845d7] text-white' : 'bg-[#f0edff] text-[#5833c6]'
                }`}
              >
                {choice}
              </button>
            ))}
            {twoTakeChoice !== null && (
              <p className="text-center text-xs font-bold text-[#107758]">
                Nice pick! Start a match on Meet to play live with a partner.
              </p>
            )}
          </div>
        </div>
      )}

      {payoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleWithdraw} className="animate-modal-pop max-h-[88vh] w-full max-w-sm space-y-4 overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#242035]">Request UPI payout</h3>
              <button
                type="button"
                aria-label="Close payout dialog"
                onClick={() => setPayoutModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#706b80]">
              Minimum payout ₹{((walletSummary?.minPayoutPaise ?? 120000) / 100).toFixed(0)}. Sec 194J / 206AA TDS rules
              apply automatically based on KYC PAN status.
            </p>
            <input
              type="number"
              min={1200}
              value={withdrawRupees}
              onChange={(e) => setWithdrawRupees(e.target.value)}
              className="w-full rounded-2xl border border-[#e7e4ed] bg-white px-4 py-3 text-sm font-bold tabular-nums outline-none focus:border-[#6845d7]"
            />
            <button type="submit" className="w-full rounded-2xl bg-[#6845d7] py-3 text-sm font-bold text-white">
              Submit payout request
            </button>
          </form>
        </div>
      )}

      {(rulesModalOpen || legalModalTab) && (
        <LegalRulesModal
          initialTab={legalModalTab || 'terms'}
          onClose={() => {
            setRulesModalOpen(false);
            setLegalModalTab(null);
          }}
        />
      )}

      {token && lockedSparkEntry && (
        <LockedSparkModal
          entry={sparksFeed.find((s) => s.host.id === lockedSparkEntry.host.id) || lockedSparkEntry}
          onClose={() => setLockedSparkEntry(null)}
          onOpenProfile={(uid) => setProfileModalUserId(uid)}
          onToggleFollow={async (entry) => {
            try {
              if (entry.followStatus === 'NONE') {
                await apiFetch(`/api/profiles/${entry.host.id}/follow`, { method: 'POST' }, token);
                notify(`Follow request sent to ${entry.host.nickname}`);
              } else {
                await apiFetch(`/api/profiles/${entry.host.id}/follow`, { method: 'DELETE' }, token);
              }
              await loadSparksFeed(token);
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Follow action failed');
            }
          }}
        />
      )}

      {token && profileModalUserId && (
        <UserProfileModal
          token={token}
          meId={me.id}
          viewerGender={me.gender}
          userId={profileModalUserId}
          onClose={() => setProfileModalUserId(null)}
          onOpenProfile={(uid) => setProfileModalUserId(uid)}
          onStartCall={(uid, callType) => startDirectCall(uid, callType)}
          onOpenComposer={() => setSparkComposerOpen(true)}
          onOpenSparkViewer={(host, sparks, idx) =>
            setSparkViewerState({ host, sparks, initialIndex: idx })
          }
          onChanged={() => loadSparksFeed(token)}
          notify={notify}
        />
      )}

      {token && followRequestsModalOpen && (
        <FollowRequestsModal
          token={token}
          onClose={() => setFollowRequestsModalOpen(false)}
          onOpenProfile={(uid) => setProfileModalUserId(uid)}
          onChanged={() => loadSparksFeed(token)}
          notify={notify}
        />
      )}

      {token && sparkComposerOpen && (
        <SparkComposerModal
          token={token}
          onClose={() => setSparkComposerOpen(false)}
          onPosted={() => loadSparksFeed(token)}
          notify={notify}
        />
      )}

      {token && sparkViewerState && (
        <SparksViewerModal
          token={token}
          meId={me.id}
          host={sparkViewerState.host}
          sparks={sparkViewerState.sparks}
          initialIndex={sparkViewerState.initialIndex}
          onClose={() => setSparkViewerState(null)}
          onOpenProfile={() => {
            const hId = sparkViewerState.host.id;
            setSparkViewerState(null);
            setProfileModalUserId(hId);
          }}
          onDeleted={() => loadSparksFeed(token)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-modal-pop fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-[#242035] px-4 py-2.5 text-xs font-bold text-white shadow-lg md:bottom-8"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function LegalRulesModal({ initialTab, onClose }: { initialTab: 'terms' | 'privacy'; onClose: () => void }) {
  const [active, setActive] = useState<'terms' | 'privacy'>(initialTab);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
      <div className="animate-modal-pop max-h-[88vh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-bold text-[#242035]">
            <FileText className="h-5 w-5 text-[#6845d7]" />
            {active === 'terms' ? 'Terms of Use' : 'Privacy Policy'}
          </div>
          <button
            type="button"
            aria-label="Close legal rules"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#edeaf1] p-1">
          <button
            type="button"
            onClick={() => setActive('terms')}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              active === 'terms' ? 'bg-white text-[#6845d7] shadow-sm' : 'text-[#706b80]'
            }`}
          >
            Terms of Use
          </button>
          <button
            type="button"
            onClick={() => setActive('privacy')}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              active === 'privacy' ? 'bg-white text-[#107758] shadow-sm' : 'text-[#706b80]'
            }`}
          >
            Privacy Policy
          </button>
        </div>

        {active === 'terms' ? (
          <div className="space-y-2.5 text-xs leading-relaxed text-[#706b80]">
            <p>
              <strong className="text-[#242035]">18+ Only:</strong> This platform is strictly for adults. Suspected
              minor or child-safety violations trigger immediate suspension.
            </p>
            <p>
              <strong className="text-[#242035]">Respect & Zero Nudity:</strong> Sexual solicitation, harassment, hate
              speech, or unconsented recording is prohibited. Video requires live mutual consent.
            </p>
            <p>
              <strong className="text-[#242035]">No External Contact Exchange:</strong> Never ask for phone numbers,
              WhatsApp, Instagram, external UPI IDs, or OTPs. Chat automatically blocks contact leaks.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 text-xs leading-relaxed text-[#706b80]">
            <p>
              <strong className="text-[#242035]">Phone Privacy:</strong> Your mobile number is used solely for OTP /
              Truecaller security checks and is <strong>never</strong> revealed to callers or hosts.
            </p>
            <p>
              <strong className="text-[#242035]">Live Media Protection:</strong> Calls run over encrypted LiveKit /
              WebRTC channels and are not recorded for public playback.
            </p>
            <p>
              <strong className="text-[#242035]">Control & Deletion:</strong> You can block/report users or delete your
              account anytime under <strong>Me → Delete account</strong>.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between rounded-2xl bg-[#ecf8f1] px-3.5 py-2 text-[11px] font-bold text-[#107758]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            All your details are 100% safe and secure
          </span>
          <Link href={active === 'terms' ? '/terms' : '/privacy'} className="underline">
            Full page
          </Link>
        </div>

        <button onClick={onClose} className="w-full rounded-2xl bg-[#6845d7] py-3 text-sm font-bold text-white">
          I understand
        </button>
      </div>
    </div>
  );
}
