'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  BadgeCheck,
  Coins,
  Download,
  Languages,
  LifeBuoy,
  LogOut,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ADMIN_COPY, AdminLang } from '@/lib/adminCopy';
import { apiFetch, getApiUrl } from '@/lib/api';

interface AdminUserRow {
  id: string;
  phone: string;
  public_handle: string;
  nickname: string;
  gender: 'MALE' | 'FEMALE';
  role: string;
  languages: string;
  bio?: string;
  availability_hours?: string;
  is_verified_host: number;
  kyc_status: string;
  coin_balance: number;
  host_earnings_paise: number;
  trust_score: number;
  is_online: number;
  is_busy: number;
  is_banned: number;
  created_at: string;
}

interface AdminPeriodSummary {
  revenuePaise: number;
  gstPaise: number;
  rechargeCount: number;
  callsCount: number;
  completedCallsCount: number;
  missedCallsCount: number;
  talkSeconds: number;
  billableSeconds: number;
  coinsCharged: number;
  hostEarnedPaise: number;
  platformNetPaise: number;
}

interface AdminLeaderEntry {
  userId: string;
  nickname: string;
  publicHandle: string;
  callsCount: number;
  totalSeconds: number;
  totalMinutes: number;
  earnedPaise?: number;
  coinsSpent?: number;
}

interface CoinPackAdminRow {
  id: string;
  title: string;
  coins: number;
  bonus_coins: number;
  price_inr_paise: number;
  original_price_inr_paise?: number;
  play_sku: string;
  is_active: number;
}

interface AdminOverview {
  kpis: {
    totalUsers: number;
    onlineBoys: number;
    onlineHosts: number;
    verifiedHosts: number;
    bannedUsers: number;
    activeCallsCount: number;
    totalRevenuePaise: number;
    todayRevenuePaise: number;
    todayRechargeCount?: number;
    totalGstPaise: number;
    totalCallsCount: number;
    totalBillableMinutes: number;
    totalHostEarnedPaise: number;
    totalPayoutsPaidPaise: number;
  };
  activeCalls: Array<{
    id: string;
    caller_nickname: string;
    caller_handle: string;
    callee_nickname: string;
    callee_handle: string;
    call_type: string;
    language: string;
    duration_seconds: number;
    coins_charged: number;
  }>;
  recentCalls: Array<{
    id: string;
    caller_nickname: string;
    caller_handle: string;
    callee_nickname: string;
    callee_handle: string;
    call_type: string;
    match_mode: string;
    language: string;
    status: string;
    duration_seconds: number;
    billable_seconds: number;
    coins_charged: number;
    host_earned_paise: number;
    end_reason: string | null;
    started_at: string;
    ended_at: string | null;
  }>;
  kycQueue: Array<{
    id: string;
    user_id?: string;
    nickname: string;
    public_handle: string;
    phone?: string;
    upi_id: string;
    pan_number: string | null;
    selfie_media_url: string;
    voice_sample_url: string;
    reviewer_notes?: string | null;
    status: string;
  }>;
  reports: Array<{
    id: string;
    reported_user_id?: string;
    reporter_nickname: string;
    reporter_handle: string;
    reported_nickname: string;
    reported_handle: string;
    reported_trust_score: number;
    reported_is_banned: number;
    reason: string;
    details: string;
    status: string;
    admin_action?: string | null;
  }>;
  appeals: Array<{
    id: string;
    user_id?: string;
    nickname: string;
    public_handle: string;
    phone?: string;
    is_banned: number;
    trust_score: number;
    message: string;
    admin_response?: string | null;
    status: string;
    created_at: string;
  }>;
  payouts: Array<{
    id: string;
    nickname: string;
    public_handle: string;
    phone?: string;
    gross_paise: number;
    tds_paise: number;
    net_paise: number;
    upi_id: string;
    provider_payout_id?: string | null;
    status: string;
    created_at: string;
  }>;
  recentOrders: Array<{
    id: string;
    user_id?: string;
    nickname: string;
    public_handle: string;
    phone?: string;
    pack_title: string | null;
    provider: string;
    amount_inr_paise: number;
    gst_inr_paise: number;
    coins_credited: number;
    status: string;
    created_at: string;
  }>;
  todayOrders?: Array<{
    id: string;
    user_id?: string;
    nickname: string;
    public_handle: string;
    pack_title: string | null;
    provider: string;
    amount_inr_paise: number;
    gst_inr_paise: number;
    coins_credited: number;
    status: string;
    created_at: string;
  }>;
  periodStats?: {
    today: AdminPeriodSummary;
    weekly: AdminPeriodSummary;
  };
  leaderboards?: {
    topHostsToday: AdminLeaderEntry[];
    topHostsWeekly: AdminLeaderEntry[];
    topCallersToday: AdminLeaderEntry[];
    topCallersWeekly: AdminLeaderEntry[];
  };
  hosts?: AdminUserRow[];
  coinPacks: CoinPackAdminRow[];
  promoCodes: Array<{
    id: string;
    code: string;
    bonus_coins: number;
    max_uses: number;
    used_count: number;
    is_active: number;
    created_at: string;
  }>;
  supportTickets: Array<{
    id: string;
    user_id?: string;
    nickname: string;
    public_handle: string;
    phone?: string;
    category: string;
    subject: string;
    message: string;
    status: string;
    admin_reply?: string | null;
    created_at: string;
  }>;
  deletionRequests: Array<{
    id: string;
    phone_or_handle: string;
    reason: string;
    status: string;
    created_at: string;
  }>;
  users: AdminUserRow[];
  dailyMetrics: Array<{
    date: string;
    label: string;
    revenuePaise: number;
    callMinutes: number;
    callsCount: number;
  }>;
  settings: {
    audioCoinsPerMin: number;
    videoCoinsPerMin: number;
    genderFilterCoins: number;
    freeVibeCheckSeconds: number;
    trialBonusCoins: number;
    hostSharePercent: number;
    audioHostDayPaisePerMin: number;
    audioHostNightPaisePerMin: number;
    videoHostPaisePerMin: number;
    coinToPaiseRate: number;
    minPayoutPaise: number;
    gstPercent: number;
    announcementText: string;
    announcementActive: boolean;
  };
}

type AdminTab = 'live' | 'users' | 'kyc' | 'support' | 'safety' | 'payouts' | 'packs' | 'settings';
type UserFilter = 'all' | 'online' | 'hosts' | 'callers' | 'suspended';
type SupportFilter = 'all' | 'OPEN' | 'RESOLVED';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'CareNlove';

function formatInr(paise: number): string {
  return `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

export default function AdminDashboardPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [email, setEmail] = useState('admin@webtooliner.com');
  const [password, setPassword] = useState('');
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<AdminTab>('live');
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [adminLang, setAdminLang] = useState<AdminLang>('en');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'today' | 'weekly'>('today');

  // User Directory & Support state
  const [userQuery, setUserQuery] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [supportFilter, setSupportFilter] = useState<SupportFilter>('all');
  const [directoryUsers, setDirectoryUsers] = useState<AdminUserRow[]>([]);
  const [showTodayRecharges, setShowTodayRecharges] = useState(false);
  const [coinInputs, setCoinInputs] = useState<Record<string, string>>({});
  const [modalCoinInput, setModalCoinInput] = useState('');
  const [editUserForm, setEditUserForm] = useState<{
    nickname: string;
    gender: 'MALE' | 'FEMALE';
    bio: string;
    languagesCsv: string;
    availabilityHours: string;
    coinBalance: string;
    hostEarningsRupees: string;
    trustScore: string;
    isVerifiedHost: boolean;
    isOnline: boolean;
    isBanned: boolean;
  } | null>(null);

  // Review / Notes inputs per item
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});
  const [appealResponses, setAppealResponses] = useState<Record<string, string>>({});
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});

  // Coin Packs editable state
  const [packEdits, setPackEdits] = useState<
    Record<string, { title: string; coins: string; bonusCoins: string; priceInr: string; originalInr: string; playSku: string; isActive: boolean }>
  >({});
  const [newPackTitle, setNewPackTitle] = useState('');
  const [newPackCoins, setNewPackCoins] = useState('1000');
  const [newPackBonus, setNewPackBonus] = useState('100');
  const [newPackPriceInr, setNewPackPriceInr] = useState('149');
  const [newPackOriginalInr, setNewPackOriginalInr] = useState('199');
  const [newPackSku, setNewPackSku] = useState('stranger_coins_1000');

  // Platform Settings (all keys + announcement)
  const [audioRate, setAudioRate] = useState('60');
  const [videoRate, setVideoRate] = useState('300');
  const [genderFilterCoins, setGenderFilterCoins] = useState('5');
  const [vibeSec, setVibeSec] = useState('15');
  const [trialBonusCoins, setTrialBonusCoins] = useState('30');
  const [hostShare, setHostShare] = useState('0');
  const [audioHostDayInr, setAudioHostDayInr] = useState('4');
  const [audioHostNightInr, setAudioHostNightInr] = useState('5');
  const [videoHostInr, setVideoHostInr] = useState('16');
  const [coinToPaiseRate, setCoinToPaiseRate] = useState('11');
  const [minPayoutInr, setMinPayoutInr] = useState('1200');
  const [gstPercent, setGstPercent] = useState('18');
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementActive, setAnnouncementActive] = useState(false);

  // Push Notification Templates & Broadcast state
  const [pushAudience, setPushAudience] = useState<'ALL' | 'MALE' | 'FEMALE'>('ALL');
  const [pushTitle, setPushTitle] = useState('Night Bonus Live: ₹5/min Audio!');
  const [pushBody, setPushBody] = useState(
    '12 AM – 6 AM IST bonus is active. Go Online now to earn ₹5/min on audio & ₹16/min on video.'
  );
  const [pushTemplateId, setPushTemplateId] = useState<string>('night_bonus');
  const [pushSendResult, setPushSendResult] = useState<string | null>(null);

  // Promo & Support state
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoCoins, setNewPromoCoins] = useState('50');
  const [newPromoMaxUses, setNewPromoMaxUses] = useState('200');
  const [supportReplies, setSupportReplies] = useState<Record<string, string>>({});
  const [userDetail, setUserDetail] = useState<{
    user: AdminUserRow & { availability_hours?: string };
    recentCalls: Array<{
      id: string;
      call_type: string;
      duration_seconds: number;
      coins_charged: number;
      host_earned_paise: number;
      status: string;
      caller_nickname: string;
      callee_nickname: string;
      started_at: string;
    }>;
    orders: Array<{
      id: string;
      pack_title: string | null;
      provider: string;
      amount_inr_paise: number;
      coins_credited: number;
      status: string;
      created_at: string;
    }>;
    transactions: Array<{
      id: string;
      ledger_type: string;
      tx_type: string;
      amount: number;
      description: string;
      created_at: string;
    }>;
    invitedCount: number;
  } | null>(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);

  const syncFormState = useCallback((res: AdminOverview) => {
    setAudioRate(String(res.settings.audioCoinsPerMin));
    setVideoRate(String(res.settings.videoCoinsPerMin));
    setGenderFilterCoins(String(res.settings.genderFilterCoins));
    setVibeSec(String(res.settings.freeVibeCheckSeconds));
    setTrialBonusCoins(String(res.settings.trialBonusCoins));
    setHostShare(String(res.settings.hostSharePercent));
    setAudioHostDayInr(String((res.settings.audioHostDayPaisePerMin ?? 400) / 100));
    setAudioHostNightInr(String((res.settings.audioHostNightPaisePerMin ?? 500) / 100));
    setVideoHostInr(String((res.settings.videoHostPaisePerMin ?? 1600) / 100));
    setCoinToPaiseRate(String(res.settings.coinToPaiseRate));
    setMinPayoutInr(String(Math.round(res.settings.minPayoutPaise / 100)));
    setGstPercent(String(res.settings.gstPercent));
    setAnnouncementText(res.settings.announcementText || '');
    setAnnouncementActive(Boolean(res.settings.announcementActive));

    const nextPacks: Record<
      string,
      { title: string; coins: string; bonusCoins: string; priceInr: string; originalInr: string; playSku: string; isActive: boolean }
    > = {};
    for (const p of res.coinPacks || []) {
      const origPaise = Number(p.original_price_inr_paise ?? 0);
      nextPacks[p.id] = {
        title: p.title,
        coins: String(p.coins),
        bonusCoins: String(p.bonus_coins),
        priceInr: String(Math.round(Number(p.price_inr_paise) / 100)),
        originalInr: origPaise > 0 ? String(Math.round(origPaise / 100)) : '0',
        playSku: p.play_sku,
        isActive: Number(p.is_active) === 1,
      };
    }
    setPackEdits(nextPacks);
  }, []);

  const loadOverview = useCallback(
    async (tok: string, syncInputs = false) => {
      setRefreshing(true);
      try {
        const [res, meta] = await Promise.all([
          apiFetch<AdminOverview>('/api/admin/overview', {}, tok),
          apiFetch<{ appName?: string }>('/api/discovery/meta').catch(() => ({ appName: DEFAULT_APP_NAME })),
        ]);
        if (meta.appName) setAppName(meta.appName);
        setData(res);
        if (!userQuery && userFilter === 'all') {
          setDirectoryUsers(res.users || []);
        }
        if (syncInputs) {
          syncFormState(res);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [syncFormState, userFilter, userQuery]
  );

  const searchUsers = useCallback(
    async (tok: string, q: string, filter: UserFilter) => {
      const res = await apiFetch<{ users: AdminUserRow[] }>(
        `/api/admin/users?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(filter)}`,
        {},
        tok
      );
      setDirectoryUsers(res.users || []);
    },
    []
  );

  useEffect(() => {
    const savedLang = localStorage.getItem('app_admin_lang');
    if (savedLang === 'ml' || savedLang === 'en') {
      setAdminLang(savedLang);
    }
    const saved = localStorage.getItem('app_admin_token');
    if (saved) {
      setAdminToken(saved);
      loadOverview(saved, true).catch(() => {
        localStorage.removeItem('app_admin_token');
        setAdminToken(null);
      });
    }
    apiFetch<{ appName?: string }>('/api/discovery/meta')
      .then((m) => {
        if (m.appName) setAppName(m.appName);
      })
      .catch(() => undefined);
  }, [loadOverview]);

  useEffect(() => {
    if (!adminToken || !autoRefresh) return;
    const id = setInterval(() => {
      loadOverview(adminToken, false).catch(() => undefined);
    }, 10000);
    return () => clearInterval(id);
  }, [adminToken, autoRefresh, loadOverview]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('app_admin_token', res.token);
      setAdminToken(res.token);
      await loadOverview(res.token, true);
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Login failed', tone: 'err' });
    }
  }

  function adminLogout() {
    localStorage.removeItem('app_admin_token');
    setAdminToken(null);
    setData(null);
  }

  function changeAdminLang(nextLang: AdminLang) {
    setAdminLang(nextLang);
    try {
      localStorage.setItem('app_admin_lang', nextLang);
    } catch {
      // Ignore storage error
    }
  }

  async function openUserDetails(userId: string) {
    if (!adminToken) return;
    setLoadingUserDetail(true);
    try {
      const res = await apiFetch<NonNullable<typeof userDetail>>(`/api/admin/users/${userId}/details`, {}, adminToken);
      setUserDetail(res);
      setModalCoinInput('');
      let parsedLangs = 'ml,en';
      try {
        const arr = JSON.parse(res.user.languages || '["ml","en"]');
        if (Array.isArray(arr) && arr.length > 0) parsedLangs = arr.join(',');
      } catch {
        parsedLangs = 'ml,en';
      }
      setEditUserForm({
        nickname: res.user.nickname || '',
        gender: res.user.gender || 'MALE',
        bio: res.user.bio || '',
        languagesCsv: parsedLangs,
        availabilityHours: res.user.availability_hours || '',
        coinBalance: String(res.user.coin_balance ?? 0),
        hostEarningsRupees: (Number(res.user.host_earnings_paise || 0) / 100).toFixed(0),
        trustScore: String(res.user.trust_score ?? 100),
        isVerifiedHost: Number(res.user.is_verified_host) === 1,
        isOnline: Number(res.user.is_online) === 1,
        isBanned: Number(res.user.is_banned) === 1,
      });
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Failed to load user details', tone: 'err' });
    } finally {
      setLoadingUserDetail(false);
    }
  }

  const t = ADMIN_COPY[adminLang];

  async function runAction(fn: () => Promise<unknown>, okMsg: string, syncInputs = false, refreshUserId?: string) {
    if (!adminToken) return;
    try {
      await fn();
      setStatusMsg({ text: okMsg, tone: 'ok' });
      await loadOverview(adminToken, syncInputs);
      if (tab === 'users') {
        await searchUsers(adminToken, userQuery, userFilter);
      }
      if (refreshUserId && userDetail?.user.id === refreshUserId) {
        await openUserDetails(refreshUserId);
      }
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Action failed', tone: 'err' });
    }
  }

  async function downloadCsv(endpoint: string, filename: string) {
    if (!adminToken) return;
    const res = await fetch(`${getApiUrl()}${endpoint}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!adminToken || !data) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] text-[#161224]">
        <header className="bg-[#161224] px-6 py-4 text-white shadow-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#10b981]" />
              <span className="text-base font-extrabold tracking-tight">
                {appName} {t.controlDesk}
              </span>
            </div>
            <Link href="/" className="text-xs font-semibold text-[#c4b5fd] hover:text-white">
              {t.returnTo} {appName}
            </Link>
          </div>
        </header>

        <main className="animate-page-enter mx-auto flex min-h-[calc(100vh-64px)] max-w-md flex-col justify-center px-6 py-10">
          <div className="rounded-3xl border border-[#e9e5f2] bg-white p-8 shadow-[0_12px_36px_-12px_rgba(22,18,36,0.12)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-[#6d28d9]">
                <ShieldCheck className="h-5 w-5" />
                <h1 className="text-xl font-extrabold tracking-tight text-[#161224]">
                  {appName} {t.controlDesk}
                </h1>
              </div>
              <div className="inline-flex rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => changeAdminLang('en')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    adminLang === 'en' ? 'bg-[#6d28d9] text-white' : 'text-[#6b657d] hover:text-[#161224]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => changeAdminLang('ml')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    adminLang === 'ml' ? 'bg-[#6d28d9] text-white' : 'text-[#6b657d] hover:text-[#161224]'
                  }`}
                >
                  മലയാളം
                </button>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#6b657d]">{t.loginSub}</p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#161224]">{t.adminEmail}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-4 py-2.5 text-sm text-[#161224] outline-none transition focus:border-[#6d28d9] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#161224]">{t.password}</label>
                <input
                  type="password"
                  required
                  placeholder={t.passwordPlaceholder}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-4 py-2.5 text-sm text-[#161224] outline-none transition focus:border-[#6d28d9] focus:bg-white"
                />
              </div>
              {statusMsg && (
                <p className={`text-xs font-semibold ${statusMsg.tone === 'err' ? 'text-[#f43f5e]' : 'text-[#059669]'}`}>
                  {statusMsg.text}
                </p>
              )}
              <button
                type="submit"
                className="btn-press w-full rounded-xl bg-[#6d28d9] py-3 text-sm font-bold text-white shadow-sm hover:brightness-110"
              >
                {t.signIn}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  const pendingKycCount = data.kycQueue.filter((k) => k.status === 'PENDING').length;
  const openReportsCount = data.reports.filter((r) => r.status === 'OPEN').length;
  const openAppealsCount = data.appeals.filter((a) => a.status === 'OPEN').length;
  const pendingPayoutsCount = data.payouts.filter((p) => p.status === 'PENDING').length;
  const openDeletionCount = data.deletionRequests.filter((d) => d.status === 'RECEIVED').length;
  const openSupportCount = (data.supportTickets || []).filter((s) => s.status === 'OPEN').length;

  const filteredTickets = (data.supportTickets || []).filter((tk) =>
    supportFilter === 'all' ? true : tk.status === supportFilter
  );

  const navItems: Array<{ key: AdminTab; label: string; icon: React.ReactNode; badge?: number; urgent?: boolean }> = [
    { key: 'kyc', label: t.navKyc, icon: <BadgeCheck className="h-4 w-4" />, badge: pendingKycCount, urgent: pendingKycCount > 0 },
    { key: 'live', label: t.navLive, icon: <Activity className="h-4 w-4" />, badge: data.activeCalls.length },
    { key: 'users', label: t.navUsers, icon: <Users className="h-4 w-4" />, badge: data.kpis.totalUsers },
    { key: 'payouts', label: t.navPayouts, icon: <Wallet className="h-4 w-4" />, badge: pendingPayoutsCount, urgent: pendingPayoutsCount > 0 },
    {
      key: 'support',
      label: t.navSupport,
      icon: <LifeBuoy className="h-4 w-4" />,
      badge: openSupportCount,
      urgent: openSupportCount > 0,
    },
    {
      key: 'safety',
      label: t.navSafety,
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: openReportsCount + openAppealsCount + openDeletionCount,
      urgent: openReportsCount + openAppealsCount > 0,
    },
    { key: 'packs', label: t.navPacks, icon: <Package className="h-4 w-4" />, badge: data.coinPacks.length },
    { key: 'settings', label: t.navSettings, icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-[#161224]">
      {/* Sleek Dark Control Header */}
      <header className="sticky top-0 z-30 border-b border-[#2e254d] bg-[#161224] px-4 py-3.5 text-white shadow-sm sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6d28d9] text-white shadow-inner">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                {appName} {t.controlDesk}
              </h1>
              <p className="text-[11px] text-[#c4b5fd]">{t.headerSub}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-white/10 p-1 text-xs font-semibold">
              <Languages className="ml-1.5 h-3.5 w-3.5 text-[#c4b5fd]" />
              <button
                type="button"
                onClick={() => changeAdminLang('en')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  adminLang === 'en' ? 'bg-[#6d28d9] text-white' : 'text-[#d4cfe6] hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => changeAdminLang('ml')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  adminLang === 'ml' ? 'bg-[#6d28d9] text-white' : 'text-[#d4cfe6] hover:text-white'
                }`}
              >
                മലയാളം
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`btn-press inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ring-1 transition ${
                autoRefresh
                  ? 'bg-[#10b981]/15 text-[#6ee7b7] ring-[#10b981]/40'
                  : 'bg-white/5 text-[#d4cfe6] ring-white/15'
              }`}
            >
              {autoRefresh && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-online-ring absolute inline-flex h-full w-full rounded-full bg-[#10b981]" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10b981]" />
                </span>
              )}
              {autoRefresh ? t.livePollOn : t.livePollOff}
            </button>

            <button
              type="button"
              onClick={() => loadOverview(adminToken, true)}
              className="btn-press flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {t.refresh}
            </button>

            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/finance/export', 'finance-ledger.csv')}
              className="btn-press flex items-center gap-1.5 rounded-xl bg-[#6d28d9] px-3 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              {t.financeCsv}
            </button>

            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/calls/export', 'call-logs.csv')}
              className="btn-press flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
            >
              <Download className="h-3.5 w-3.5" />
              {t.callsCsv}
            </button>

            <Link
              href="/"
              className="btn-press rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-[#e9e2ff] hover:bg-white/15"
            >
              {t.openApp}
            </Link>

            <button
              type="button"
              onClick={adminLogout}
              className="btn-press rounded-xl bg-white/10 p-2 text-[#fda4af] hover:bg-[#f43f5e]/20"
              title={t.signOut}
              aria-label={t.signOut}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {statusMsg && (
          <div
            className={`animate-card-reveal flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold shadow-sm ${
              statusMsg.tone === 'err'
                ? 'border-[#fda4af] bg-[#fff1f2] text-[#be123c]'
                : 'border-[#6ee7b7] bg-[#ecfdf5] text-[#047857]'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="rounded-lg px-2 py-1 text-[11px] opacity-80 hover:bg-black/5 hover:opacity-100"
            >
              {t.dismiss}
            </button>
          </div>
        )}

        {/* Crisp White Executive KPI Strip */}
        <section className="animate-page-enter grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: t.todayRevenue,
              value: formatInr(data.kpis.todayRevenuePaise),
              sub: `${t.totalLabel} ${formatInr(data.kpis.totalRevenuePaise)}`,
              accent: 'border-l-4 border-l-[#6d28d9]',
              onClick: () => setShowTodayRecharges(true),
            },
            {
              label: t.todayRecharges,
              value: String(data.kpis.todayRechargeCount ?? data.todayOrders?.length ?? 0),
              sub: `${formatInr(data.kpis.todayRevenuePaise)} · ${t.rechargesSub}`,
              accent: 'border-l-4 border-l-[#10b981]',
              onClick: () => setShowTodayRecharges(true),
            },
            {
              label: t.onlineNow,
              value: `${data.kpis.onlineBoys} / ${data.kpis.onlineHosts}`,
              sub: t.callersHosts,
              accent: 'border-l-4 border-l-[#10b981]',
              onClick: () => {
                setTab('users');
                setUserFilter('online');
                searchUsers(adminToken, userQuery, 'online').catch(() => undefined);
              },
            },
            {
              label: t.callsVolume,
              value: String(data.kpis.totalCallsCount),
              sub: `${data.kpis.totalBillableMinutes} ${t.billableMins}`,
              accent: 'border-l-4 border-l-[#6d28d9]',
              onClick: () => setTab('live'),
            },
            {
              label: t.activeCalls,
              value: String(data.kpis.activeCallsCount),
              sub: `${data.kpis.verifiedHosts} ${t.verifiedHostsSub}`,
              accent: data.kpis.activeCallsCount > 0 ? 'border-l-4 border-l-[#f43f5e]' : 'border-l-4 border-l-[#e9e5f2]',
              onClick: () => setTab('live'),
            },
            {
              label: t.pendingQueue,
              value: String(pendingKycCount + openReportsCount + openAppealsCount + pendingPayoutsCount + openSupportCount),
              sub: `${pendingKycCount} ${t.kycWord} · ${openSupportCount} Help · ${pendingPayoutsCount} ${t.payoutWord}`,
              accent:
                pendingKycCount + openSupportCount + pendingPayoutsCount > 0
                  ? 'border-l-4 border-l-[#f59e0b]'
                  : 'border-l-4 border-l-[#e9e5f2]',
              onClick: () => {
                if (openSupportCount > 0) setTab('support');
                else if (pendingKycCount > 0) setTab('kyc');
                else if (pendingPayoutsCount > 0) setTab('payouts');
                else setTab('safety');
              },
            },
          ].map((k) => (
            <button
              key={k.label}
              type="button"
              onClick={k.onClick}
              className={`card-interactive rounded-2xl border border-[#e9e5f2] bg-white p-4 text-left shadow-[0_2px_10px_-4px_rgba(22,18,36,0.05)] ${k.accent}`}
            >
              <p className="text-xs font-semibold text-[#6b657d]">{k.label}</p>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-[#161224]">{k.value}</p>
              <p className="mt-0.5 text-[11px] font-medium text-[#6b657d] tabular-nums">{k.sub}</p>
            </button>
          ))}
        </section>

        {/* Host Command Desk right at Top (Mobile-First Quick Host Visibility & Control) */}
        <section className="rounded-2xl border border-[#e9e5f2] bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f3eeff] px-3 py-1 text-xs font-extrabold text-[#5b21b6]">
                <BadgeCheck className="h-3.5 w-3.5" />
                Hosts Desk · {data.kpis.onlineHosts} Online / {data.kpis.verifiedHosts} Verified
              </span>
              {pendingKycCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('kyc')}
                  className="btn-press rounded-full bg-[#fff1f2] px-3 py-1 text-xs font-extrabold text-[#e11d48] ring-1 ring-[#fecdd3]"
                >
                  {pendingKycCount} KYC Waiting Review →
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('users');
                setUserFilter('hosts');
                searchUsers(adminToken, userQuery, 'hosts').catch(() => undefined);
              }}
              className="btn-press text-xs font-extrabold text-[#6d28d9] hover:underline"
            >
              Manage All Hosts →
            </button>
          </div>
          {(data.hosts || []).length > 0 && (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
              {(data.hosts || []).slice(0, 12).map((h) => (
                <div
                  key={h.id}
                  className="flex min-w-[205px] shrink-0 flex-col justify-between gap-2 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-[#161224]">{h.nickname}</p>
                      <p className="truncate text-[10px] text-[#6b657d]">
                        {h.public_handle} · {formatInr(h.host_earnings_paise)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        h.is_online === 1
                          ? 'bg-[#ecfdf5] text-[#059669]'
                          : h.is_verified_host === 1
                            ? 'bg-white text-[#6b657d] ring-1 ring-[#e9e5f2]'
                            : 'bg-[#fffbeb] text-[#b45309]'
                      }`}
                    >
                      {h.is_online === 1 ? (h.is_busy === 1 ? 'In Call' : 'Online') : h.is_verified_host === 1 ? 'Offline' : 'Pending'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openUserDetails(h.id)}
                      className="btn-press flex-1 rounded-lg bg-[#161224] py-1.5 text-[11px] font-bold text-white"
                    >
                      Edit / Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(
                              `/api/admin/users/${h.id}/action`,
                              {
                                method: 'POST',
                                body: JSON.stringify({
                                  action: h.is_verified_host === 1 ? 'REVOKE_HOST' : 'VERIFY_HOST',
                                }),
                              },
                              adminToken
                            ),
                          h.is_verified_host === 1 ? `Revoked ${h.nickname}` : `Verified ${h.nickname}`
                        )
                      }
                      className={`btn-press rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        h.is_verified_host === 1
                          ? 'bg-white text-[#b45309] ring-1 ring-[#e9e5f2]'
                          : 'bg-[#10b981] text-white'
                      }`}
                    >
                      {h.is_verified_host === 1 ? 'Revoke' : 'Verify'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Main Workspace: Sidebar + Content */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_1fr]">
          <aside className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-20 lg:flex-col lg:self-start lg:overflow-visible">
            {navItems.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setTab(item.key);
                    if (item.key === 'users') {
                      searchUsers(adminToken, userQuery, userFilter).catch(() => undefined);
                    }
                  }}
                  className={`btn-press flex shrink-0 items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left text-xs font-bold transition-all ${
                    active
                      ? 'bg-[#6d28d9] text-white shadow-[0_6px_16px_-6px_rgba(109,40,217,0.5)]'
                      : 'border border-[#e9e5f2] bg-white text-[#6b657d] hover:border-[#d5cce8] hover:text-[#161224]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : item.urgent
                            ? 'bg-[#fff1f2] text-[#e11d48]'
                            : 'bg-[#f3eeff] text-[#5b21b6]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>

          <div key={tab} className="animate-card-reveal min-w-0 space-y-5">
            {/* TAB 1: LIVE CALLS & CALL LOGS */}
            {tab === 'live' && (
              <>
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                    <Activity className="h-4 w-4 text-[#f43f5e]" />
                    {t.activeCallsHeading}
                  </h2>
                  {data.activeCalls.length === 0 ? (
                    <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">
                      {t.noLiveCalls}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.activeCalls.map((c) => (
                        <div
                          key={c.id}
                          className="card-interactive flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-4 py-3 text-xs"
                        >
                          <div>
                            <span className="font-bold text-[#161224]">
                              {c.caller_nickname} ({c.caller_handle})
                            </span>{' '}
                            →{' '}
                            <span className="font-bold text-[#059669]">
                              {c.callee_nickname} ({c.callee_handle})
                            </span>
                            <p className="mt-0.5 text-[#6b657d] tabular-nums">
                              {c.call_type} · {c.language.toUpperCase()} · {formatDuration(c.duration_seconds)} ·{' '}
                              {c.coins_charged} coins
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () => apiFetch(`/api/admin/calls/${c.id}/kill`, { method: 'POST' }, adminToken),
                                `Call ${c.id.slice(0, 8)} terminated`
                              )
                            }
                            className="btn-press flex items-center gap-1.5 rounded-xl bg-[#f43f5e] px-3.5 py-2 font-bold text-white hover:brightness-110"
                          >
                            <AlertOctagon className="h-3.5 w-3.5" />
                            {t.forceKill}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Daily / Weekly Analytics & Leaderboard Control Panel */}
                {data.periodStats && (
                  <section className="rounded-2xl border border-[#e9e5f2] bg-white p-4 shadow-sm sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-[#161224]">
                          Earnings, Calls & Top Talkers ({analyticsPeriod === 'today' ? 'Today IST' : 'Last 7 Days'})
                        </h2>
                        <p className="text-[11px] text-[#6b657d]">
                          Switch between Today and Weekly to monitor calls, revenue, host pay, and busiest talkers
                        </p>
                      </div>
                      <div className="inline-flex rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-1 text-xs font-extrabold">
                        <button
                          type="button"
                          onClick={() => setAnalyticsPeriod('today')}
                          className={`rounded-lg px-3 py-1.5 transition ${
                            analyticsPeriod === 'today' ? 'bg-[#6d28d9] text-white' : 'text-[#6b657d]'
                          }`}
                        >
                          Today (Daily)
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnalyticsPeriod('weekly')}
                          className={`rounded-lg px-3 py-1.5 transition ${
                            analyticsPeriod === 'weekly' ? 'bg-[#6d28d9] text-white' : 'text-[#6b657d]'
                          }`}
                        >
                          Weekly (7d)
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const ps = analyticsPeriod === 'today' ? data.periodStats.today : data.periodStats.weekly;
                      const topHosts =
                        analyticsPeriod === 'today'
                          ? data.leaderboards?.topHostsToday || []
                          : data.leaderboards?.topHostsWeekly || [];
                      const topCallers =
                        analyticsPeriod === 'today'
                          ? data.leaderboards?.topCallersToday || []
                          : data.leaderboards?.topCallersWeekly || [];

                      return (
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Recharges Gross</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#161224]">
                                {formatInr(ps.revenuePaise)}
                              </p>
                              <p className="text-[10px] text-[#6b657d]">{ps.rechargeCount} paid orders</p>
                            </div>
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Platform Net</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#059669]">
                                {formatInr(ps.platformNetPaise)}
                              </p>
                              <p className="text-[10px] text-[#6b657d]">After host share</p>
                            </div>
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Host Earnings</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#6d28d9]">
                                {formatInr(ps.hostEarnedPaise)}
                              </p>
                              <p className="text-[10px] text-[#6b657d]">GST {formatInr(ps.gstPaise)}</p>
                            </div>
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Calls Count</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#161224]">
                                {ps.callsCount}
                              </p>
                              <p className="text-[10px] text-[#6b657d]">
                                {ps.completedCallsCount} done · {ps.missedCallsCount} missed
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Talk Duration</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#161224]">
                                {formatDuration(ps.talkSeconds)}
                              </p>
                              <p className="text-[10px] text-[#6b657d]">
                                {Math.floor(ps.billableSeconds / 60)}m billed
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3">
                              <p className="text-[11px] font-semibold text-[#6b657d]">Hearts Used</p>
                              <p className="mt-1 text-base font-extrabold tabular-nums text-[#b45309]">
                                {ps.coinsCharged}c
                              </p>
                              <p className="text-[10px] text-[#6b657d]">In {analyticsPeriod}</p>
                            </div>
                          </div>

                          {/* Top Hosts & Top Callers */}
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-3.5">
                              <h3 className="mb-2.5 text-xs font-extrabold text-[#161224]">
                                Most Active Hosts ({analyticsPeriod === 'today' ? 'Today' : '7 Days'})
                              </h3>
                              {topHosts.length === 0 ? (
                                <p className="text-xs text-[#6b657d]">No host calls in this period yet.</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {topHosts.map((h, i) => (
                                    <button
                                      key={h.userId}
                                      type="button"
                                      onClick={() => openUserDetails(h.userId)}
                                      className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-xs ring-1 ring-[#e9e5f2] hover:bg-[#f3eeff]"
                                    >
                                      <div className="min-w-0 pr-2">
                                        <span className="mr-1.5 font-extrabold text-[#6d28d9]">#{i + 1}</span>
                                        <span className="font-bold text-[#161224]">{h.nickname}</span>
                                        <span className="ml-1.5 text-[10px] text-[#6b657d]">{h.callsCount} calls</span>
                                      </div>
                                      <div className="shrink-0 text-right tabular-nums">
                                        <span className="font-extrabold text-[#161224]">
                                          {formatDuration(h.totalSeconds)}
                                        </span>
                                        <span className="ml-2 font-bold text-[#059669]">
                                          +{formatInr(h.earnedPaise || 0)}
                                        </span>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-3.5">
                              <h3 className="mb-2.5 text-xs font-extrabold text-[#161224]">
                                Top Callers / Talkers ({analyticsPeriod === 'today' ? 'Today' : '7 Days'})
                              </h3>
                              {topCallers.length === 0 ? (
                                <p className="text-xs text-[#6b657d]">No caller sessions in this period yet.</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {topCallers.map((c, i) => (
                                    <button
                                      key={c.userId}
                                      type="button"
                                      onClick={() => openUserDetails(c.userId)}
                                      className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-xs ring-1 ring-[#e9e5f2] hover:bg-[#f3eeff]"
                                    >
                                      <div className="min-w-0 pr-2">
                                        <span className="mr-1.5 font-extrabold text-[#6d28d9]">#{i + 1}</span>
                                        <span className="font-bold text-[#161224]">{c.nickname}</span>
                                        <span className="ml-1.5 text-[10px] text-[#6b657d]">{c.callsCount} calls</span>
                                      </div>
                                      <div className="shrink-0 text-right tabular-nums">
                                        <span className="font-extrabold text-[#161224]">
                                          {formatDuration(c.totalSeconds)}
                                        </span>
                                        <span className="ml-2 font-bold text-[#b45309]">{c.coinsSpent || 0}c</span>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </section>
                )}

                {/* 7-Day Revenue & Call Minutes Chart */}
                {(data.dailyMetrics || []).length > 0 && (
                  <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-[#161224]">{t.weeklyTrendHeading}</h2>
                      <div className="flex items-center gap-4 text-[11px] font-semibold text-[#6b657d]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#6d28d9]" />
                          {t.revenueLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#10b981]" />
                          {t.minutesLabel}
                        </span>
                      </div>
                    </div>
                    {(() => {
                      const maxRev = Math.max(100, ...data.dailyMetrics.map((d) => d.revenuePaise));
                      const maxMin = Math.max(10, ...data.dailyMetrics.map((d) => d.callMinutes));
                      return (
                        <div className="grid grid-cols-7 gap-2 pt-2">
                          {data.dailyMetrics.map((d) => {
                            const revPct = Math.max(4, Math.round((d.revenuePaise / maxRev) * 100));
                            const minPct = Math.max(4, Math.round((d.callMinutes / maxMin) * 100));
                            return (
                              <div key={d.date} className="flex flex-col items-center gap-1.5">
                                <div className="flex h-28 w-full items-end justify-center gap-1 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-1.5 pb-1.5">
                                  <div
                                    title={`${d.date}: ${formatInr(d.revenuePaise)}`}
                                    style={{ height: `${revPct}%` }}
                                    className="w-2.5 rounded-t bg-[#6d28d9] transition-all duration-300 sm:w-3.5"
                                  />
                                  <div
                                    title={`${d.date}: ${d.callMinutes}m (${d.callsCount} calls)`}
                                    style={{ height: `${minPct}%` }}
                                    className="w-2.5 rounded-t bg-[#10b981] transition-all duration-300 sm:w-3.5"
                                  />
                                </div>
                                <span className="text-[10px] font-semibold text-[#6b657d] tabular-nums">{d.label}</span>
                                <span className="text-[10px] font-extrabold text-[#161224] tabular-nums">
                                  {formatInr(d.revenuePaise)}
                                </span>
                                <span className="text-[9px] font-bold text-[#059669] tabular-nums">{d.callMinutes}m</span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </section>
                )}

                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-4 shadow-sm sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#161224]">{t.recentCallHistory}</h2>
                    <span className="text-xs font-semibold text-[#6b657d]">
                      All Recent Calls & Outcomes ({data.recentCalls.length})
                    </span>
                  </div>
                  {data.recentCalls.length === 0 ? (
                    <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">
                      {t.noCompletedCalls}
                    </p>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="space-y-2.5 md:hidden">
                        {data.recentCalls.map((c) => (
                          <div key={c.id} className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] p-3 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-extrabold text-[#161224]">
                                  {c.caller_nickname} <span className="text-[#6b657d]">→</span>{' '}
                                  <span className="text-[#059669]">{c.callee_nickname}</span>
                                </p>
                                <p className="text-[11px] text-[#6b657d]">
                                  {c.call_type} · {c.match_mode} · {c.language.toUpperCase()}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  c.status === 'KILLED' || c.status === 'MISSED'
                                    ? 'bg-[#fff1f2] text-[#e11d48]'
                                    : 'bg-[#f3eeff] text-[#5b21b6]'
                                }`}
                              >
                                {c.end_reason || c.status}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between border-t border-[#e9e5f2] pt-2 tabular-nums">
                              <span className="font-bold text-[#161224]">
                                {formatDuration(c.duration_seconds)} ({c.billable_seconds}s)
                              </span>
                              <span>
                                <strong className="text-[#b45309]">{c.coins_charged}c</strong> ·{' '}
                                <strong className="text-[#059669]">
                                  ₹{(Number(c.host_earned_paise || 0) / 100).toFixed(2)}
                                </strong>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#e9e5f2] text-[#6b657d]">
                              <th className="pb-2.5 pr-3 font-bold">{t.colParticipants}</th>
                              <th className="pb-2.5 pr-3 font-bold">{t.colType}</th>
                              <th className="pb-2.5 pr-3 font-bold">{t.colDuration}</th>
                              <th className="pb-2.5 pr-3 font-bold">{t.colCoins}</th>
                              <th className="pb-2.5 pr-3 font-bold">{t.colHostEarned}</th>
                              <th className="pb-2.5 font-bold">{t.colOutcome}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f1eef7]">
                            {data.recentCalls.map((c) => (
                              <tr key={c.id} className="transition hover:bg-[#f8f9fc]">
                                <td className="py-2.5 pr-3">
                                  <span className="font-bold text-[#161224]">{c.caller_nickname}</span>
                                  <span className="text-[#6b657d]"> → </span>
                                  <span className="font-bold text-[#059669]">{c.callee_nickname}</span>
                                  <div className="text-[11px] text-[#6b657d]">
                                    {c.caller_handle} / {c.callee_handle}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 font-medium text-[#161224]">
                                  {c.call_type} · {c.language.toUpperCase()}
                                  <div className="text-[11px] text-[#6b657d]">{c.match_mode}</div>
                                </td>
                                <td className="py-2.5 pr-3 font-bold tabular-nums text-[#161224]">
                                  {formatDuration(c.duration_seconds)}
                                  <div className="text-[11px] font-medium text-[#6b657d]">
                                    {c.billable_seconds}s billed
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 tabular-nums font-bold text-[#b45309]">
                                  {c.coins_charged}c
                                </td>
                                <td className="py-2.5 pr-3 tabular-nums font-bold text-[#059669]">
                                  ₹{(Number(c.host_earned_paise || 0) / 100).toFixed(2)}
                                </td>
                                <td className="py-2.5">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                      c.status === 'KILLED' || c.status === 'MISSED'
                                        ? 'bg-[#fff1f2] text-[#e11d48]'
                                        : 'bg-[#f3eeff] text-[#5b21b6]'
                                    }`}
                                  >
                                    {c.end_reason || c.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                {/* Who Recharged Feed directly inside Overview */}
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-4 shadow-sm sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#161224]">Recent Coin Recharges (Who Recharged)</h2>
                    <button
                      type="button"
                      onClick={() => setTab('payouts')}
                      className="text-xs font-extrabold text-[#6d28d9] hover:underline"
                    >
                      Open Orders & Payouts →
                    </button>
                  </div>
                  {data.recentOrders.length === 0 ? (
                    <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">{t.noOrders}</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {data.recentOrders.slice(0, 12).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => o.user_id && openUserDetails(o.user_id)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-3.5 py-2.5 text-left text-xs transition hover:bg-[#f3eeff]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-extrabold text-[#161224]">
                              {o.nickname} <span className="font-normal text-[#6b657d]">({o.public_handle})</span>
                            </p>
                            <p className="truncate text-[11px] text-[#6b657d]">
                              {o.phone ? `${o.phone} · ` : ''}
                              {o.pack_title || o.provider} · {new Date(o.created_at).toLocaleString()}
                            </p>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <p className="font-extrabold text-[#161224]">
                              {formatInr(o.amount_inr_paise)} · +{o.coins_credited}c
                            </p>
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                o.status === 'PAID'
                                  ? 'bg-[#ecfdf5] text-[#047857]'
                                  : o.status === 'FAILED'
                                    ? 'bg-[#fff1f2] text-[#e11d48]'
                                    : 'bg-white text-[#6b657d] ring-1 ring-[#e9e5f2]'
                              }`}
                            >
                              {o.status}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* TAB 2: USERS DIRECTORY & FULL ACCOUNT CONTROLS */}
            {tab === 'users' && (
              <section className="space-y-4 rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                    <Users className="h-4 w-4 text-[#6d28d9]" />
                    {t.usersHeading}
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: t.filterAll },
                        { id: 'online', label: t.filterOnline },
                        { id: 'hosts', label: t.filterHosts },
                        { id: 'callers', label: t.filterCallers },
                        { id: 'suspended', label: t.filterSuspended },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setUserFilter(f.id);
                          searchUsers(adminToken, userQuery, f.id).catch(() => undefined);
                        }}
                        className={`btn-press rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          userFilter === f.id
                            ? 'bg-[#6d28d9] text-white'
                            : 'border border-[#e9e5f2] bg-[#f8f9fc] text-[#6b657d] hover:text-[#161224]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchUsers(adminToken, userQuery, userFilter).catch(() => undefined);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#6b657d]" />
                    <input
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      className="w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] py-2 pl-10 pr-4 text-xs text-[#161224] outline-none transition focus:border-[#6d28d9] focus:bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-press rounded-xl bg-[#6d28d9] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
                  >
                    {t.searchBtn}
                  </button>
                </form>

                <div className="space-y-3">
                  {directoryUsers.length === 0 && (
                    <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">
                      {t.noUsersFound}
                    </p>
                  )}
                  {directoryUsers.map((u) => {
                    const coinVal = coinInputs[u.id] ?? '';
                    return (
                      <div
                        key={u.id}
                        className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-extrabold text-[#161224]">{u.nickname}</span>
                              <span className="font-mono text-[#6b657d]">{u.public_handle}</span>
                              <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-[#161224] ring-1 ring-[#e9e5f2]">
                                {u.gender === 'FEMALE' ? t.roleHost : t.roleCaller}
                              </span>
                              {u.is_online === 1 && (
                                <span className="rounded-md bg-[#ecfdf5] px-2 py-0.5 text-[10px] font-bold text-[#059669] ring-1 ring-[#a7f3d0]">
                                  {u.is_busy === 1 ? t.inCall : t.online}
                                </span>
                              )}
                              {u.is_verified_host === 1 && (
                                <span className="rounded-md bg-[#f3eeff] px-2 py-0.5 text-[10px] font-bold text-[#6d28d9]">
                                  {t.verified}
                                </span>
                              )}
                              {u.gender === 'FEMALE' && u.is_verified_host === 0 && (
                                <span className="rounded-md bg-[#fffbeb] px-2 py-0.5 text-[10px] font-bold text-[#b45309] ring-1 ring-[#fde68a]">
                                  Pending Host ({u.kyc_status || 'NONE'})
                                </span>
                              )}
                              {u.is_banned === 1 && (
                                <span className="rounded-md bg-[#fff1f2] px-2 py-0.5 text-[10px] font-bold text-[#e11d48] ring-1 ring-[#fecdd3]">
                                  {t.suspended}
                                </span>
                              )}
                            </div>
                            <p className="font-medium text-[#6b657d] tabular-nums">
                              {t.phoneLabel}: <span className="text-[#161224]">{u.phone}</span> · {t.coinsLabel}:{' '}
                              <strong className="text-[#b45309]">{u.coin_balance}c</strong> · {t.hostEarningsLabel}:{' '}
                              <strong className="text-[#059669]">{formatInr(u.host_earnings_paise)}</strong> ·{' '}
                              {t.trustLabel}: <strong className="text-[#161224]">{u.trust_score}/100</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {u.is_online === 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/users/${u.id}/action`,
                                        { method: 'POST', body: JSON.stringify({ action: 'FORCE_OFFLINE' }) },
                                        adminToken
                                      ),
                                    `${u.nickname} set offline`
                                  )
                                }
                                className="btn-press rounded-xl border border-[#e9e5f2] bg-white px-2.5 py-1.5 font-bold text-[#161224] hover:bg-[#f3eeff]"
                              >
                                {t.forceOffline}
                              </button>
                            )}

                            {u.gender === 'FEMALE' && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/users/${u.id}/action`,
                                        {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            action: u.is_verified_host === 1 ? 'REVOKE_HOST' : 'VERIFY_HOST',
                                          }),
                                        },
                                        adminToken
                                      ),
                                    u.is_verified_host === 1 ? `Revoked ${u.nickname}` : `Verified ${u.nickname}`
                                  )
                                }
                                className={`btn-press rounded-xl px-2.5 py-1.5 font-bold ${
                                  u.is_verified_host === 1
                                    ? 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#fde68a]'
                                    : 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                                }`}
                              >
                                {u.is_verified_host === 1 ? t.revokeHost : t.verifyHost}
                              </button>
                            )}

                            {u.trust_score < 100 && u.is_banned === 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/users/${u.id}/action`,
                                        { method: 'POST', body: JSON.stringify({ action: 'RESET_TRUST' }) },
                                        adminToken
                                      ),
                                    `Reset trust score for ${u.nickname}`
                                  )
                                }
                                className="btn-press rounded-xl bg-[#ecfdf5] px-2.5 py-1.5 font-bold text-[#047857]"
                              >
                                {t.resetTrust}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openUserDetails(u.id)}
                              className="btn-press rounded-xl bg-[#f3eeff] px-2.5 py-1.5 font-bold text-[#5b21b6] hover:bg-[#e5dcff]"
                            >
                              {t.inspectUser}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(
                                      `/api/admin/users/${u.id}/action`,
                                      {
                                        method: 'POST',
                                        body: JSON.stringify({ action: u.is_banned === 1 ? 'UNBAN' : 'BAN' }),
                                      },
                                      adminToken
                                    ),
                                  u.is_banned === 1 ? `Unbanned ${u.nickname}` : `Suspended ${u.nickname}`
                                )
                              }
                              className={`btn-press rounded-xl px-2.5 py-1.5 font-bold ${
                                u.is_banned === 1
                                  ? 'bg-[#10b981] text-white'
                                  : 'bg-[#fff1f2] text-[#e11d48] ring-1 ring-[#fecdd3] hover:bg-[#ffe4e6]'
                              }`}
                            >
                              {u.is_banned === 1 ? t.unban : t.suspend}
                            </button>
                          </div>
                        </div>

                        {/* Dedicated Easy Coin Editing Bar */}
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e9e5f2] pt-3">
                          <span className="inline-flex items-center gap-1 font-bold text-[#6b657d]">
                            <Coins className="h-3.5 w-3.5 text-[#d97706]" />
                            {t.quickCoinsLabel}:
                          </span>
                          {[50, 100, 500, -50].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiFetch(
                                      `/api/admin/users/${u.id}/action`,
                                      {
                                        method: 'POST',
                                        body: JSON.stringify({ action: 'ADJUST_COINS', coinDelta: preset }),
                                      },
                                      adminToken
                                    ),
                                  `Adjusted ${u.nickname} by ${preset > 0 ? '+' : ''}${preset}c`
                                )
                              }
                              className={`btn-press rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums ${
                                preset > 0
                                  ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0] hover:bg-[#d1fae5]'
                                  : 'bg-[#fff1f2] text-[#be123c] ring-1 ring-[#fecdd3] hover:bg-[#ffe4e6]'
                              }`}
                            >
                              {preset > 0 ? `+${preset}` : preset}c
                            </button>
                          ))}

                          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#dcd6ea] bg-white p-1">
                            <input
                              type="number"
                              placeholder="Amount / exact"
                              value={coinVal}
                              onChange={(e) => setCoinInputs((prev) => ({ ...prev, [u.id]: e.target.value }))}
                              className="w-28 bg-transparent px-2 py-1 text-xs font-semibold text-[#161224] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const delta = Number(coinVal);
                                if (!delta || Number.isNaN(delta)) return;
                                runAction(
                                  () =>
                                    apiFetch(
                                      `/api/admin/users/${u.id}/action`,
                                      {
                                        method: 'POST',
                                        body: JSON.stringify({ action: 'ADJUST_COINS', coinDelta: delta }),
                                      },
                                      adminToken
                                    ),
                                  `Adjusted ${u.nickname} balance by ${delta > 0 ? '+' : ''}${delta}c`
                                ).then(() => setCoinInputs((prev) => ({ ...prev, [u.id]: '' })));
                              }}
                              className="btn-press rounded-lg bg-[#f59e0b] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              {t.applyBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (coinVal.trim() === '') return;
                                const exact = Number(coinVal);
                                if (Number.isNaN(exact) || exact < 0) return;
                                runAction(
                                  () =>
                                    apiFetch(
                                      `/api/admin/users/${u.id}/action`,
                                      {
                                        method: 'POST',
                                        body: JSON.stringify({ action: 'SET_COINS', coinBalance: Math.round(exact) }),
                                      },
                                      adminToken
                                    ),
                                  `Set ${u.nickname} coin balance to ${Math.round(exact)}c`
                                ).then(() => setCoinInputs((prev) => ({ ...prev, [u.id]: '' })));
                              }}
                              className="btn-press rounded-lg bg-[#6d28d9] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              {t.setExactBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* TAB 3: HOST KYC */}
            {tab === 'kyc' && (
              <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                  <BadgeCheck className="h-4 w-4 text-[#10b981]" />
                  {t.kycHeading}
                </h2>
                {data.kycQueue.length === 0 ? (
                  <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">{t.noKyc}</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {data.kycQueue.map((k) => (
                      <div key={k.id} className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-sm font-extrabold text-[#161224]">
                              {k.nickname} ({k.public_handle})
                            </span>
                            {k.phone && <p className="text-[11px] text-[#6b657d]">{k.phone}</p>}
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              k.status === 'PENDING'
                                ? 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#fde68a]'
                                : k.status === 'APPROVED'
                                  ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                                  : 'bg-[#fff1f2] text-[#e11d48] ring-1 ring-[#fecdd3]'
                            }`}
                          >
                            {k.status}
                          </span>
                        </div>
                        <p className="mt-2 font-medium text-[#6b657d]">
                          UPI: {k.upi_id || 'Optional / Not provided'} · PAN:{' '}
                          {k.pan_number || 'Optional (20% TDS above ₹30k)'}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[#e9e5f2] bg-white p-2.5">
                          {k.selfie_media_url && k.selfie_media_url.startsWith('data:image/') ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={k.selfie_media_url}
                              alt={`${k.nickname} selfie`}
                              className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-[#e9e5f2]"
                            />
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#f3eeff] text-[10px] font-bold text-[#6d28d9]">
                              Voice KYC
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-[11px] font-bold text-[#161224]">{t.voiceClip}</p>
                            {k.voice_sample_url &&
                            (k.voice_sample_url.startsWith('data:audio/') ||
                              (k.voice_sample_url.startsWith('https://') &&
                                !k.voice_sample_url.includes('example.invalid'))) ? (
                              <audio controls preload="none" src={k.voice_sample_url} className="h-8 w-full max-w-[260px]" />
                            ) : (
                              <p className="truncate text-[10px] text-[#6b657d]">
                                {k.voice_sample_url || t.noAudioClip}
                              </p>
                            )}
                          </div>
                        </div>

                        {k.reviewer_notes && (
                          <p className="mt-2 text-[11px] text-[#6b657d]">Note: {k.reviewer_notes}</p>
                        )}

                        {k.status === 'PENDING' && (
                          <div className="mt-3 space-y-2">
                            <input
                              value={kycNotes[k.id] ?? ''}
                              onChange={(e) => setKycNotes((prev) => ({ ...prev, [k.id]: e.target.value }))}
                              placeholder={t.reviewerPlaceholder}
                              className="w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-xs text-[#161224] outline-none focus:border-[#6d28d9]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/kyc/${k.id}/decision`,
                                        {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            decision: 'APPROVED',
                                            notes: kycNotes[k.id] || undefined,
                                          }),
                                        },
                                        adminToken
                                      ),
                                    `Approved host ${k.nickname}`
                                  )
                                }
                                className="btn-press rounded-xl bg-[#10b981] px-3.5 py-2 font-bold text-white"
                              >
                                {t.approveHost}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/kyc/${k.id}/decision`,
                                        {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            decision: 'REJECTED',
                                            notes: kycNotes[k.id] || undefined,
                                          }),
                                        },
                                        adminToken
                                      ),
                                    `Rejected KYC for ${k.nickname}`
                                  )
                                }
                                className="btn-press rounded-xl bg-[#fff1f2] px-3.5 py-2 font-bold text-[#e11d48] ring-1 ring-[#fecdd3]"
                              >
                                {t.reject}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: DEDICATED HELP & SUPPORT TICKETS */}
            {tab === 'support' && (
              <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                      <LifeBuoy className="h-4 w-4 text-[#6d28d9]" />
                      {t.supportHeading} ({openSupportCount})
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6b657d]">{t.supportSub}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'all', label: t.supportFilterAll },
                        { id: 'OPEN', label: `${t.supportFilterOpen} (${openSupportCount})` },
                        { id: 'RESOLVED', label: t.supportFilterResolved },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSupportFilter(f.id)}
                        className={`btn-press rounded-xl px-3 py-1.5 text-xs font-bold ${
                          supportFilter === f.id
                            ? 'bg-[#6d28d9] text-white'
                            : 'border border-[#e9e5f2] bg-[#f8f9fc] text-[#6b657d] hover:text-[#161224]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTickets.length === 0 ? (
                  <p className="rounded-xl bg-[#f8f9fc] px-4 py-4 text-xs font-medium text-[#6b657d]">
                    {t.noSupport}
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {filteredTickets.map((ticket) => (
                      <div key={ticket.id} className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#161224]">
                              {ticket.nickname} ({ticket.public_handle})
                            </span>
                            <span className="rounded-md bg-[#f3eeff] px-2 py-0.5 text-[10px] font-bold text-[#6d28d9]">
                              {ticket.category}
                            </span>
                            {ticket.phone && <span className="text-[11px] text-[#6b657d]">{ticket.phone}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            {ticket.user_id && (
                              <button
                                type="button"
                                onClick={() => openUserDetails(ticket.user_id!)}
                                className="btn-press rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#5b21b6] ring-1 ring-[#e9e5f2]"
                              >
                                {t.inspectUser}
                              </button>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                ticket.status === 'OPEN'
                                  ? 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#fde68a]'
                                  : 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 font-bold text-[#161224]">{ticket.subject}</p>
                        <p className="mt-1 rounded-xl border border-[#e9e5f2] bg-white p-3 text-[#161224]">
                          {ticket.message}
                        </p>
                        {ticket.admin_reply && (
                          <p className="mt-2 rounded-lg bg-[#ecfdf5] px-3 py-1.5 text-[11px] font-bold text-[#047857]">
                            Replied: {ticket.admin_reply}
                          </p>
                        )}
                        {ticket.status === 'OPEN' && (
                          <div className="mt-3 flex gap-2">
                            <input
                              value={supportReplies[ticket.id] ?? ''}
                              onChange={(e) =>
                                setSupportReplies((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                              }
                              placeholder={t.replyPlaceholder}
                              className="min-w-0 flex-1 rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-xs text-[#161224] outline-none focus:border-[#6d28d9]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const reply = (supportReplies[ticket.id] || '').trim();
                                if (reply.length < 2) return;
                                runAction(
                                  () =>
                                    apiFetch(
                                      `/api/admin/support/${ticket.id}/reply`,
                                      { method: 'POST', body: JSON.stringify({ reply }) },
                                      adminToken
                                    ),
                                  `Replied & resolved ticket for ${ticket.nickname}`
                                );
                              }}
                              className="btn-press rounded-xl bg-[#6d28d9] px-4 py-2 font-bold text-white hover:brightness-110"
                            >
                              {t.sendReply}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 5: SAFETY REPORTS, APPEALS & ACCOUNT DELETION */}
            {tab === 'safety' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Reports */}
                  <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                    <h2 className="mb-4 text-sm font-extrabold text-[#161224]">{t.reportsHeading}</h2>
                    <div className="space-y-3 text-xs">
                      {data.reports.length === 0 && (
                        <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-[#6b657d]">{t.noReports}</p>
                      )}
                      {data.reports.map((r) => (
                        <div key={r.id} className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#161224]">
                              {r.reported_nickname} ({r.reported_handle}) · Trust {r.reported_trust_score}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {r.reported_user_id && (
                                <button
                                  type="button"
                                  onClick={() => openUserDetails(r.reported_user_id!)}
                                  className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold text-[#5b21b6] ring-1 ring-[#e9e5f2]"
                                >
                                  {t.inspectUser}
                                </button>
                              )}
                              <span className="rounded-full bg-[#f3eeff] px-2.5 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                                {r.status}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 text-[#6b657d]">
                            By {r.reporter_nickname}: <strong className="text-[#161224]">{r.reason}</strong>{' '}
                            {r.details ? `— ${r.details}` : ''}
                          </p>
                          {r.admin_action && (
                            <p className="mt-1 text-[11px] font-medium text-[#6b657d]">Action: {r.admin_action}</p>
                          )}
                          {r.status === 'OPEN' && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/reports/${r.id}/resolve`,
                                        { method: 'POST', body: JSON.stringify({ action: 'DISMISS' }) },
                                        adminToken
                                      ),
                                    'Report dismissed'
                                  )
                                }
                                className="btn-press rounded-xl border border-[#e9e5f2] bg-white px-3 py-1.5 font-bold text-[#161224]"
                              >
                                {t.dismiss}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/reports/${r.id}/resolve`,
                                        { method: 'POST', body: JSON.stringify({ action: 'STRIKE_25' }) },
                                        adminToken
                                      ),
                                    'Deducted 25 trust points'
                                  )
                                }
                                className="btn-press rounded-xl bg-[#fffbeb] px-3 py-1.5 font-bold text-[#b45309] ring-1 ring-[#fde68a]"
                              >
                                {t.strike25}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/reports/${r.id}/resolve`,
                                        { method: 'POST', body: JSON.stringify({ action: 'BAN_USER' }) },
                                        adminToken
                                      ),
                                    'User suspended'
                                  )
                                }
                                className="btn-press rounded-xl bg-[#f43f5e] px-3 py-1.5 font-bold text-white"
                              >
                                {t.suspendUser}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Banned-User Appeals */}
                  <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                    <h2 className="mb-4 text-sm font-extrabold text-[#161224]">
                      {t.appealsHeading} ({openAppealsCount})
                    </h2>
                    <div className="space-y-3 text-xs">
                      {data.appeals.length === 0 && (
                        <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-[#6b657d]">{t.noAppeals}</p>
                      )}
                      {data.appeals.map((a) => (
                        <div key={a.id} className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#161224]">
                              {a.nickname} ({a.public_handle})
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                a.status === 'OPEN'
                                  ? 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#fde68a]'
                                  : a.status === 'APPROVED'
                                    ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                                    : 'bg-[#fff1f2] text-[#e11d48] ring-1 ring-[#fecdd3]'
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                          {a.phone && <p className="mt-0.5 text-[11px] text-[#6b657d]">{a.phone}</p>}
                          <p className="mt-2 rounded-xl border border-[#e9e5f2] bg-white p-3 text-[#161224]">
                            {a.message}
                          </p>
                          {a.admin_response && (
                            <p className="mt-1.5 text-[11px] font-semibold text-[#6b657d]">Response: {a.admin_response}</p>
                          )}
                          {a.status === 'OPEN' && (
                            <div className="mt-3 space-y-2">
                              <input
                                value={appealResponses[a.id] ?? ''}
                                onChange={(e) =>
                                  setAppealResponses((prev) => ({ ...prev, [a.id]: e.target.value }))
                                }
                                placeholder={t.appealPlaceholder}
                                className="w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-xs text-[#161224] outline-none focus:border-[#6d28d9]"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(
                                      () =>
                                        apiFetch(
                                          `/api/admin/appeals/${a.id}/resolve`,
                                          {
                                            method: 'POST',
                                            body: JSON.stringify({
                                              decision: 'APPROVED',
                                              response: appealResponses[a.id] || 'Account reinstated (Trust 75)',
                                            }),
                                          },
                                          adminToken
                                        ),
                                      `Appeal approved & ${a.nickname} unbanned`
                                    )
                                  }
                                  className="btn-press rounded-xl bg-[#10b981] px-3 py-1.5 font-bold text-white"
                                >
                                  {t.approveUnban}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(
                                      () =>
                                        apiFetch(
                                          `/api/admin/appeals/${a.id}/resolve`,
                                          {
                                            method: 'POST',
                                            body: JSON.stringify({
                                              decision: 'REJECTED',
                                              response: appealResponses[a.id] || 'Suspension upheld',
                                            }),
                                          },
                                          adminToken
                                        ),
                                      'Appeal rejected'
                                    )
                                  }
                                  className="btn-press rounded-xl bg-[#fff1f2] px-3 py-1.5 font-bold text-[#e11d48] ring-1 ring-[#fecdd3]"
                                >
                                  {t.rejectAppeal}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Play Store Account Deletion Queue */}
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <h2 className="mb-3 text-sm font-extrabold text-[#161224]">{t.deletionsHeading}</h2>
                  {data.deletionRequests.length === 0 ? (
                    <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-xs font-medium text-[#6b657d]">
                      {t.noDeletions}
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {data.deletionRequests.map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-4 py-3"
                        >
                          <div>
                            <span className="font-bold text-[#161224]">{d.phone_or_handle}</span>
                            <span className="ml-2 rounded-full bg-[#f3eeff] px-2.5 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                              {d.status}
                            </span>
                            {d.reason && <p className="mt-0.5 text-[#6b657d]">{d.reason}</p>}
                          </div>
                          {d.status === 'RECEIVED' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/deletion-requests/${d.id}/resolve`,
                                        { method: 'POST', body: JSON.stringify({ status: 'PROCESSED' }) },
                                        adminToken
                                      ),
                                    'Deletion request marked processed'
                                  )
                                }
                                className="btn-press rounded-xl bg-[#10b981] px-3 py-1.5 font-bold text-white"
                              >
                                {t.markProcessed}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/deletion-requests/${d.id}/resolve`,
                                        { method: 'POST', body: JSON.stringify({ status: 'DISMISSED' }) },
                                        adminToken
                                      ),
                                    'Deletion request dismissed'
                                  )
                                }
                                className="btn-press rounded-xl border border-[#e9e5f2] bg-white px-3 py-1.5 font-bold text-[#6b657d]"
                              >
                                {t.dismiss}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 6: ORDERS & HOST PAYOUTS */}
            {tab === 'payouts' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                      <Wallet className="h-4 w-4 text-[#d97706]" />
                      {t.payoutsHeading}
                    </h2>
                    <span className="text-xs font-extrabold text-[#059669] tabular-nums">
                      {t.paidLabel}: {formatInr(data.kpis.totalPayoutsPaidPaise)}
                    </span>
                  </div>
                  <div className="space-y-3 text-xs">
                    {data.payouts.length === 0 && (
                      <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-[#6b657d]">{t.noPayouts}</p>
                    )}
                    {data.payouts.map((p) => (
                      <div key={p.id} className="card-interactive rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#161224]">
                            {p.nickname} → {p.upi_id}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              p.status === 'PENDING'
                                ? 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#fde68a]'
                                : p.status === 'PAID'
                                  ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                                  : 'bg-[#fff1f2] text-[#e11d48] ring-1 ring-[#fecdd3]'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[#6b657d] tabular-nums">
                          Gross {formatInr(p.gross_paise)} · TDS {formatInr(p.tds_paise)} · Net{' '}
                          <strong className="text-[#161224]">{formatInr(p.net_paise)}</strong>
                        </p>
                        {p.provider_payout_id && (
                          <p className="mt-0.5 text-[11px] text-[#6b657d]">Ref: {p.provider_payout_id}</p>
                        )}
                        {p.status === 'PENDING' && (
                          <div className="mt-3 space-y-2">
                            <input
                              value={payoutRefs[p.id] ?? ''}
                              onChange={(e) => setPayoutRefs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              placeholder={t.utrPlaceholder}
                              className="w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-xs text-[#161224] outline-none focus:border-[#6d28d9]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/payouts/${p.id}/process`,
                                        {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            status: 'PAID',
                                            providerPayoutId: payoutRefs[p.id] || undefined,
                                          }),
                                        },
                                        adminToken
                                      ),
                                    'Payout marked paid'
                                  )
                                }
                                className="btn-press rounded-xl bg-[#f59e0b] px-3.5 py-2 font-bold text-white"
                              >
                                {t.markPaid}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(
                                        `/api/admin/payouts/${p.id}/process`,
                                        { method: 'POST', body: JSON.stringify({ status: 'REJECTED' }) },
                                        adminToken
                                      ),
                                    'Payout rejected and refunded to host wallet'
                                  )
                                }
                                className="btn-press rounded-xl bg-[#fff1f2] px-3.5 py-2 font-bold text-[#e11d48] ring-1 ring-[#fecdd3]"
                              >
                                {t.rejectRefund}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#161224]">{t.recentOrdersHeading}</h2>
                    <span className="text-xs font-semibold text-[#6b657d]">
                      {t.latestOrders} ({data.recentOrders.length})
                    </span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {data.recentOrders.length === 0 && (
                      <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-[#6b657d]">{t.noOrders}</p>
                    )}
                    {data.recentOrders.map((o) => (
                      <div key={o.id} className="rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#161224]">
                            {o.nickname} ({o.public_handle})
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              o.status === 'PAID'
                                ? 'bg-[#ecfdf5] text-[#047857]'
                                : o.status === 'FAILED'
                                  ? 'bg-[#fff1f2] text-[#e11d48]'
                                  : 'bg-[#f3eeff] text-[#6b657d]'
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[#6b657d] tabular-nums">
                          {o.pack_title || 'Coin pack'} · {formatInr(o.amount_inr_paise)} (GST{' '}
                          {formatInr(o.gst_inr_paise)}) · <strong className="text-[#b45309]">{o.coins_credited}c</strong>{' '}
                          · {o.provider}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 7: COIN PACKS & PROMO CODES */}
            {tab === 'packs' && (
              <div className="space-y-5">
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                    <Package className="h-4 w-4 text-[#d97706]" />
                    {t.packsHeading}
                  </h2>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {data.coinPacks.map((p) => {
                      const edit = packEdits[p.id];
                      if (!edit) return null;
                      return (
                        <form
                          key={p.id}
                          onSubmit={(e) => {
                            e.preventDefault();
                            runAction(
                              () =>
                                apiFetch(
                                  `/api/admin/packs/${p.id}`,
                                  {
                                    method: 'PUT',
                                    body: JSON.stringify({
                                      title: edit.title,
                                      coins: Number(edit.coins),
                                      bonusCoins: Number(edit.bonusCoins),
                                      priceInrPaise: Math.round(Number(edit.priceInr) * 100),
                                      originalPriceInrPaise: Math.max(0, Math.round(Number(edit.originalInr || 0) * 100)),
                                      playSku: edit.playSku,
                                      isActive: edit.isActive,
                                    }),
                                  },
                                  adminToken
                                ),
                              `Saved pack "${edit.title}"`,
                              true
                            );
                          }}
                          className="card-interactive space-y-3 rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#6b657d]">{p.id}</span>
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                              <input
                                type="checkbox"
                                checked={edit.isActive}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], isActive: e.target.checked },
                                  }))
                                }
                              />
                              <span className={edit.isActive ? 'text-[#059669]' : 'text-[#6b657d]'}>
                                {edit.isActive ? t.active : t.hidden}
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="col-span-2">
                              <label className="font-semibold text-[#6b657d]">{t.packTitleLabel}</label>
                              <input
                                value={edit.title}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], title: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-[#6b657d]">Selling Price (₹)</label>
                              <input
                                type="number"
                                min={1}
                                value={edit.priceInr}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], priceInr: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] tabular-nums outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-[#6b657d]">Cut / MRP Price (₹)</label>
                              <input
                                type="number"
                                min={0}
                                placeholder="0 = none"
                                value={edit.originalInr}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], originalInr: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] tabular-nums outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-[#6b657d]">Base Coins</label>
                              <input
                                type="number"
                                min={10}
                                value={edit.coins}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], coins: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] tabular-nums outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-[#6b657d]">Bonus Coins</label>
                              <input
                                type="number"
                                min={0}
                                value={edit.bonusCoins}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], bonusCoins: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] tabular-nums outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-[#6b657d]">Play Store SKU</label>
                              <input
                                value={edit.playSku}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], playSku: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-semibold text-[#161224] outline-none focus:border-[#6d28d9]"
                              />
                            </div>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="btn-press flex-1 rounded-xl bg-[#6d28d9] py-2 font-bold text-white hover:brightness-110"
                            >
                              {t.savePack}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!window.confirm(`Delete pack "${edit.title}"?`)) return;
                                runAction(
                                  () =>
                                    apiFetch(`/api/admin/packs/${p.id}`, { method: 'DELETE' }, adminToken),
                                  `Removed pack "${edit.title}"`,
                                  true
                                );
                              }}
                              className="btn-press rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 font-bold text-[#dc2626] hover:bg-[#fee2e2]"
                            >
                              Delete
                            </button>
                          </div>
                        </form>
                      );
                    })}
                  </div>
                </section>

                <section className="max-w-xl rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <h2 className="mb-3 text-sm font-extrabold text-[#161224]">{t.addPackHeading}</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(
                        () =>
                          apiFetch(
                            '/api/admin/packs',
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                title: newPackTitle,
                                coins: Number(newPackCoins),
                                bonusCoins: Number(newPackBonus),
                                priceInrPaise: Math.round(Number(newPackPriceInr) * 100),
                                originalPriceInrPaise: Math.max(0, Math.round(Number(newPackOriginalInr || 0) * 100)),
                                playSku: newPackSku,
                                isActive: true,
                              }),
                            },
                            adminToken
                          ),
                        `Created pack "${newPackTitle}"`,
                        true
                      ).then(() => setNewPackTitle(''));
                    }}
                    className="grid grid-cols-2 gap-3 text-xs"
                  >
                    <div className="col-span-2">
                      <label className="font-semibold text-[#6b657d]">Pack title</label>
                      <input
                        required
                        placeholder="e.g. Weekend Mega Pack"
                        value={newPackTitle}
                        onChange={(e) => setNewPackTitle(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#6b657d]">Selling Price (₹)</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={newPackPriceInr}
                        onChange={(e) => setNewPackPriceInr(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#6b657d]">Cut / MRP Price (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={newPackOriginalInr}
                        onChange={(e) => setNewPackOriginalInr(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#6b657d]">Base coins</label>
                      <input
                        type="number"
                        required
                        min={10}
                        value={newPackCoins}
                        onChange={(e) => setNewPackCoins(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#6b657d]">Bonus coins</label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={newPackBonus}
                        onChange={(e) => setNewPackBonus(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#6b657d]">Play Store SKU</label>
                      <input
                        required
                        value={newPackSku}
                        onChange={(e) => setNewPackSku(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn-press col-span-2 mt-1 rounded-xl bg-[#10b981] py-2.5 font-bold text-white"
                    >
                      {t.createPack}
                    </button>
                  </form>
                </section>

                {/* Promo & Coupon Codes */}
                <section className="rounded-2xl border border-[#e9e5f2] bg-white p-5 shadow-sm">
                  <h2 className="mb-4 text-sm font-extrabold text-[#161224]">{t.promosHeading}</h2>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-2.5 text-xs">
                      {(data.promoCodes || []).length === 0 && (
                        <p className="rounded-xl bg-[#f8f9fc] px-4 py-3 text-[#6b657d]">{t.noPromos}</p>
                      )}
                      {(data.promoCodes || []).map((pr) => (
                        <div
                          key={pr.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-4 py-3"
                        >
                          <div>
                            <p className="font-mono text-sm font-extrabold text-[#161224]">{pr.code}</p>
                            <p className="mt-0.5 text-[#6b657d] tabular-nums">
                              +{pr.bonus_coins}c · {pr.used_count}/{pr.max_uses}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () => apiFetch(`/api/admin/promos/${pr.id}/toggle`, { method: 'POST' }, adminToken),
                                `${pr.code} ${pr.is_active ? 'paused' : 'activated'}`
                              )
                            }
                            className={`btn-press rounded-xl px-3 py-1.5 font-bold ${
                              pr.is_active
                                ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                                : 'bg-white text-[#6b657d] ring-1 ring-[#e9e5f2]'
                            }`}
                          >
                            {pr.is_active ? t.active : t.paused}
                          </button>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        runAction(
                          () =>
                            apiFetch(
                              '/api/admin/promos',
                              {
                                method: 'POST',
                                body: JSON.stringify({
                                  code: newPromoCode,
                                  bonusCoins: Number(newPromoCoins),
                                  maxUses: Number(newPromoMaxUses),
                                }),
                              },
                              adminToken
                            ),
                          `Promo code "${newPromoCode.toUpperCase()}" created`
                        ).then(() => setNewPromoCode(''));
                      }}
                      className="grid grid-cols-2 gap-3 rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 text-xs"
                    >
                      <div className="col-span-2">
                        <label className="font-semibold text-[#6b657d]">{t.promoCodeLabel}</label>
                        <input
                          required
                          placeholder="e.g. ONAM50"
                          value={newPromoCode}
                          onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 font-mono uppercase text-[#161224] outline-none focus:border-[#6d28d9]"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-[#6b657d]">{t.bonusCoinsLabel}</label>
                        <input
                          type="number"
                          required
                          min={5}
                          value={newPromoCoins}
                          onChange={(e) => setNewPromoCoins(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9]"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-[#6b657d]">{t.maxUsesLabel}</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={newPromoMaxUses}
                          onChange={(e) => setNewPromoMaxUses(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-[#161224] outline-none focus:border-[#6d28d9]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="btn-press col-span-2 rounded-xl bg-[#6d28d9] py-2 font-bold text-white"
                      >
                        {t.createPromo}
                      </button>
                    </form>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 8: PRICING, COMMISSION & TAX SETTINGS */}
            {tab === 'settings' && (
              <section className="max-w-2xl rounded-2xl border border-[#e9e5f2] bg-white p-6 shadow-sm">
                <h2 className="mb-1 flex items-center gap-2 text-sm font-extrabold text-[#161224]">
                  <Settings className="h-4 w-4 text-[#6d28d9]" />
                  {t.settingsHeading}
                </h2>
                <p className="mb-5 text-xs text-[#6b657d]">{t.settingsSub}</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () =>
                        apiFetch(
                          '/api/admin/settings',
                          {
                            method: 'PUT',
                            body: JSON.stringify({
                              audio_coins_per_min: audioRate,
                              video_coins_per_min: videoRate,
                              gender_filter_coins: genderFilterCoins,
                              free_vibe_check_seconds: vibeSec,
                              trial_bonus_coins: trialBonusCoins,
                              host_share_percent: hostShare,
                              audio_host_day_paise_per_min: String(Math.max(0, Math.round(Number(audioHostDayInr) * 100))),
                              audio_host_night_paise_per_min: String(Math.max(0, Math.round(Number(audioHostNightInr) * 100))),
                              video_host_paise_per_min: String(Math.max(0, Math.round(Number(videoHostInr) * 100))),
                              coin_to_paise_rate: coinToPaiseRate,
                              min_payout_paise: String(Math.round(Number(minPayoutInr) * 100)),
                              gst_percent: gstPercent,
                              announcement_text: announcementText.trim(),
                              announcement_active: announcementActive ? '1' : '0',
                            }),
                          },
                          adminToken
                        ),
                      'Platform rates and tax rules saved',
                      true
                    );
                  }}
                  className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3"
                >
                  {[
                    { label: t.audioRateLabel, val: audioRate, set: setAudioRate },
                    { label: t.videoRateLabel, val: videoRate, set: setVideoRate },
                    { label: t.genderFeeLabel, val: genderFilterCoins, set: setGenderFilterCoins },
                    { label: t.vibeSecLabel, val: vibeSec, set: setVibeSec },
                    { label: t.welcomeCoinsLabel, val: trialBonusCoins, set: setTrialBonusCoins },
                    { label: t.audioHostDayLabel, val: audioHostDayInr, set: setAudioHostDayInr, step: '0.5' },
                    { label: t.audioHostNightLabel, val: audioHostNightInr, set: setAudioHostNightInr, step: '0.5' },
                    { label: t.videoHostRateLabel, val: videoHostInr, set: setVideoHostInr, step: '0.5' },
                    { label: t.hostShareLabel, val: hostShare, set: setHostShare },
                    { label: t.paisePerCoinLabel, val: coinToPaiseRate, set: setCoinToPaiseRate },
                    { label: t.minPayoutLabel, val: minPayoutInr, set: setMinPayoutInr },
                    { label: t.gstLabel, val: gstPercent, set: setGstPercent },
                  ].map((field) => (
                    <div key={field.label}>
                      <label className="font-semibold text-[#6b657d]">{field.label}</label>
                      <input
                        type="number"
                        step={'step' in field && field.step ? field.step : '1'}
                        value={field.val}
                        onChange={(e) => field.set(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2.5 font-semibold text-[#161224] tabular-nums outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                  ))}
                  <div className="sm:col-span-3 rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-bold text-[#161224]">{t.announcementLabel}</label>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                        <input
                          type="checkbox"
                          checked={announcementActive}
                          onChange={(e) => setAnnouncementActive(e.target.checked)}
                        />
                        <span className={announcementActive ? 'text-[#059669]' : 'text-[#6b657d]'}>
                          {announcementActive ? t.visibleToUsers : t.hidden}
                        </span>
                      </label>
                    </div>
                    <input
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder={t.announcementPlaceholder}
                      className="mt-2 w-full rounded-xl border border-[#dcd6ea] bg-white px-3 py-2 text-xs text-[#161224] outline-none focus:border-[#6d28d9]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-press sm:col-span-3 mt-2 rounded-xl bg-[#6d28d9] py-2.5 font-bold text-white transition hover:brightness-110"
                  >
                    {t.saveSettings}
                  </button>
                </form>

                {/* Push Notification Templates & Broadcast */}
                <div className="mt-7 border-t border-[#e9e5f2] pt-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#161224]">
                        Push Notification Templates &amp; Broadcast (FCM + Live Alert)
                      </h3>
                      <p className="text-[11px] text-[#6b657d]">
                        Pick a ready-made template or write a custom push notification for mobile &amp; web users.
                      </p>
                    </div>
                  </div>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {[
                      {
                        id: 'night_bonus',
                        label: 'Night ₹5/min Bonus (Girls)',
                        audience: 'FEMALE' as const,
                        title: 'Night Bonus Live: ₹5/min Audio!',
                        body: '12 AM – 6 AM IST bonus is active. Go Online now to earn ₹5/min on audio & ₹16/min on video.',
                      },
                      {
                        id: 'daily_free_hearts',
                        label: 'Daily Free Hearts (Boys)',
                        audience: 'MALE' as const,
                        title: 'Claim Your Daily Free Hearts!',
                        body: 'Open CareNlove Wallet and tap Claim Daily Free Hearts before midnight.',
                      },
                      {
                        id: 'hosts_live',
                        label: 'Hosts Live Now (Boys)',
                        audience: 'MALE' as const,
                        title: 'Verified Hosts Are Online Now',
                        body: 'Malayalam, Tamil & Hindi hosts are live now. First 15s free vibe check awaits!',
                      },
                      {
                        id: 'streak_bonus',
                        label: '+₹50 Streak Reminder (Girls)',
                        audience: 'FEMALE' as const,
                        title: 'Unlock +₹50 Daily Streak Bonus',
                        body: 'Complete 4 hours (240 paid mins) today and claim your extra ₹50 reward in Earnings.',
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setPushTemplateId(tpl.id);
                          setPushAudience(tpl.audience);
                          setPushTitle(tpl.title);
                          setPushBody(tpl.body);
                        }}
                        className={`btn-press rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                          pushTemplateId === tpl.id
                            ? 'border-[#6d28d9] bg-[#f3eeff] text-[#6d28d9]'
                            : 'border-[#e9e5f2] bg-[#f8f9fc] text-[#161224] hover:border-[#6d28d9]/40'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
                    <div>
                      <label className="font-semibold text-[#6b657d]">Audience</label>
                      <select
                        value={pushAudience}
                        onChange={(e) => setPushAudience(e.target.value as 'ALL' | 'MALE' | 'FEMALE')}
                        className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2.5 font-bold text-[#161224] outline-none focus:border-[#6d28d9]"
                      >
                        <option value="ALL">All Users</option>
                        <option value="MALE">Boys (Callers)</option>
                        <option value="FEMALE">Girls (Hosts)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-semibold text-[#6b657d]">Notification Title</label>
                      <input
                        value={pushTitle}
                        maxLength={120}
                        onChange={(e) => {
                          setPushTemplateId('custom');
                          setPushTitle(e.target.value);
                        }}
                        className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2.5 font-semibold text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="font-semibold text-[#6b657d]">Notification Message</label>
                      <textarea
                        rows={2}
                        maxLength={280}
                        value={pushBody}
                        onChange={(e) => {
                          setPushTemplateId('custom');
                          setPushBody(e.target.value);
                        }}
                        className="mt-1.5 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 font-semibold text-[#161224] outline-none focus:border-[#6d28d9] focus:bg-white"
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        runAction(async () => {
                          const res = await apiFetch<{
                            targetUsers: number;
                            tokenUsers: number;
                            audience: string;
                          }>(
                            '/api/admin/notifications/send',
                            {
                              method: 'POST',
                              body: JSON.stringify({
                                audience: pushAudience,
                                title: pushTitle.trim(),
                                body: pushBody.trim(),
                                templateId: pushTemplateId,
                              }),
                            },
                            adminToken
                          );
                          setPushSendResult(
                            `Sent to ${res.targetUsers} ${res.audience} user(s) (${res.tokenUsers} FCM device tokens)`
                          );
                        }, 'Template notification broadcast sent!')
                      }
                      className="btn-press rounded-xl bg-[#161224] px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-110"
                    >
                      Send Template Notification
                    </button>
                    {pushSendResult && (
                      <span className="text-[11px] font-bold text-[#059669]">{pushSendResult}</span>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* User Call, Coin Editor & Ledger Detail Drawer Modal */}
      {(loadingUserDetail || userDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop max-h-[88vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-[#e9e5f2] bg-white p-6 text-xs text-[#161224] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#e9e5f2] pb-3">
              <h3 className="text-sm font-extrabold text-[#161224]">{t.userDetailsHeading}</h3>
              <button
                type="button"
                onClick={() => setUserDetail(null)}
                className="btn-press rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-3 py-1.5 font-bold text-[#161224] hover:bg-[#f3eeff]"
              >
                {t.closeModal}
              </button>
            </div>

            {loadingUserDetail && !userDetail ? (
              <p className="py-8 text-center font-medium text-[#6b657d]">{t.loadingDetails}</p>
            ) : userDetail ? (
              <div className="mt-4 space-y-5">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4 sm:grid-cols-4">
                  <div>
                    <p className="font-bold text-[#161224]">{userDetail.user.nickname}</p>
                    <p className="font-mono font-bold text-[#6d28d9]">{userDetail.user.public_handle}</p>
                    <p className="text-[11px] text-[#6b657d]">{userDetail.user.phone}</p>
                  </div>
                  <div>
                    <p className="text-[#6b657d]">{t.coinsLabel}</p>
                    <p className="text-base font-extrabold text-[#b45309] tabular-nums">
                      {userDetail.user.coin_balance}c
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6b657d]">{t.hostEarningsLabel}</p>
                    <p className="text-base font-extrabold text-[#059669] tabular-nums">
                      {formatInr(userDetail.user.host_earnings_paise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6b657d]">{t.invitedFriendsLabel}</p>
                    <p className="text-base font-extrabold text-[#161224] tabular-nums">{userDetail.invitedCount}</p>
                  </div>
                </div>

                {/* Quick Admin Controls inside Inspector */}
                <div className="space-y-2.5 rounded-2xl border border-[#e9e5f2] bg-[#f8f9fc] p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#6b657d]">{t.quickCoinsLabel}:</span>
                    {[50, 100, 500, -50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/users/${userDetail.user.id}/action`,
                                {
                                  method: 'POST',
                                  body: JSON.stringify({ action: 'ADJUST_COINS', coinDelta: preset }),
                                },
                                adminToken
                              ),
                            `Adjusted ${userDetail.user.nickname} by ${preset > 0 ? '+' : ''}${preset}c`,
                            false,
                            userDetail.user.id
                          )
                        }
                        className={`btn-press rounded-lg px-2.5 py-1 font-bold ${
                          preset > 0
                            ? 'bg-[#ecfdf5] text-[#047857] ring-1 ring-[#a7f3d0]'
                            : 'bg-[#fff1f2] text-[#be123c] ring-1 ring-[#fecdd3]'
                        }`}
                      >
                        {preset > 0 ? `+${preset}` : preset}c
                      </button>
                    ))}
                    <div className="flex items-center gap-1.5 rounded-xl border border-[#dcd6ea] bg-white p-1">
                      <input
                        type="number"
                        placeholder="Coins"
                        value={modalCoinInput}
                        onChange={(e) => setModalCoinInput(e.target.value)}
                        className="w-20 bg-transparent px-2 py-1 text-xs font-semibold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const delta = Number(modalCoinInput);
                          if (!delta || Number.isNaN(delta)) return;
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/users/${userDetail.user.id}/action`,
                                { method: 'POST', body: JSON.stringify({ action: 'ADJUST_COINS', coinDelta: delta }) },
                                adminToken
                              ),
                            `Adjusted ${userDetail.user.nickname} balance`,
                            false,
                            userDetail.user.id
                          ).then(() => setModalCoinInput(''));
                        }}
                        className="btn-press rounded-lg bg-[#f59e0b] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        {t.applyBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (modalCoinInput.trim() === '') return;
                          const exact = Number(modalCoinInput);
                          if (Number.isNaN(exact) || exact < 0) return;
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/users/${userDetail.user.id}/action`,
                                { method: 'POST', body: JSON.stringify({ action: 'SET_COINS', coinBalance: Math.round(exact) }) },
                                adminToken
                              ),
                            `Set ${userDetail.user.nickname} balance to ${Math.round(exact)}c`,
                            false,
                            userDetail.user.id
                          ).then(() => setModalCoinInput(''));
                        }}
                        className="btn-press rounded-lg bg-[#6d28d9] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        {t.setExactBtn}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {userDetail.user.gender === 'FEMALE' && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/users/${userDetail.user.id}/action`,
                                {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    action: userDetail.user.is_verified_host === 1 ? 'REVOKE_HOST' : 'VERIFY_HOST',
                                  }),
                                },
                                adminToken
                              ),
                            userDetail.user.is_verified_host === 1 ? 'Host revoked' : 'Host verified',
                            false,
                            userDetail.user.id
                          )
                        }
                        className="btn-press rounded-xl bg-[#f3eeff] px-3 py-1.5 font-bold text-[#5b21b6]"
                      >
                        {userDetail.user.is_verified_host === 1 ? t.revokeHost : t.verifyHost}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(
                              `/api/admin/users/${userDetail.user.id}/action`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ action: userDetail.user.is_banned === 1 ? 'UNBAN' : 'BAN' }),
                              },
                              adminToken
                            ),
                          userDetail.user.is_banned === 1 ? 'User unbanned' : 'User suspended',
                          false,
                          userDetail.user.id
                        )
                      }
                      className={`btn-press rounded-xl px-3 py-1.5 font-bold ${
                        userDetail.user.is_banned === 1
                          ? 'bg-[#10b981] text-white'
                          : 'bg-[#fff1f2] text-[#e11d48] ring-1 ring-[#fecdd3]'
                      }`}
                    >
                      {userDetail.user.is_banned === 1 ? t.unban : t.suspend}
                    </button>
                  </div>
                </div>

                {/* Full Profile & Balance Editor */}
                {editUserForm && (
                  <div className="space-y-3 rounded-2xl border border-[#dcd6ea] bg-white p-4">
                    <h4 className="text-xs font-extrabold text-[#161224]">Edit Full User / Host Details</h4>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Nickname</label>
                        <input
                          value={editUserForm.nickname}
                          onChange={(e) => setEditUserForm({ ...editUserForm, nickname: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Gender</label>
                        <select
                          value={editUserForm.gender}
                          onChange={(e) =>
                            setEditUserForm({ ...editUserForm, gender: e.target.value as 'MALE' | 'FEMALE' })
                          }
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-bold outline-none focus:border-[#6d28d9]"
                        >
                          <option value="MALE">MALE (Caller)</option>
                          <option value="FEMALE">FEMALE (Host)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Coin Balance (Hearts)</label>
                        <input
                          type="number"
                          min={0}
                          value={editUserForm.coinBalance}
                          onChange={(e) => setEditUserForm({ ...editUserForm, coinBalance: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Host Earnings (₹ Rupees)</label>
                        <input
                          type="number"
                          min={0}
                          value={editUserForm.hostEarningsRupees}
                          onChange={(e) => setEditUserForm({ ...editUserForm, hostEarningsRupees: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Languages (comma codes)</label>
                        <input
                          value={editUserForm.languagesCsv}
                          onChange={(e) => setEditUserForm({ ...editUserForm, languagesCsv: e.target.value })}
                          placeholder="ml,en,hi"
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#6b657d]">Trust Score (0–100)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={editUserForm.trustScore}
                          onChange={(e) => setEditUserForm({ ...editUserForm, trustScore: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-semibold text-[#6b657d]">Bio / Intro</label>
                        <input
                          value={editUserForm.bio}
                          onChange={(e) => setEditUserForm({ ...editUserForm, bio: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-semibold text-[#6b657d]">Availability Hours</label>
                        <input
                          value={editUserForm.availabilityHours}
                          onChange={(e) => setEditUserForm({ ...editUserForm, availabilityHours: e.target.value })}
                          placeholder="8 PM – 1 AM IST"
                          className="mt-1 w-full rounded-xl border border-[#dcd6ea] bg-[#f8f9fc] px-3 py-2 text-xs font-semibold outline-none focus:border-[#6d28d9] focus:bg-white"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      {editUserForm.gender === 'FEMALE' && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#161224]">
                          <input
                            type="checkbox"
                            checked={editUserForm.isVerifiedHost}
                            onChange={(e) => setEditUserForm({ ...editUserForm, isVerifiedHost: e.target.checked })}
                          />
                          Verified Host
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#161224]">
                        <input
                          type="checkbox"
                          checked={editUserForm.isOnline}
                          onChange={(e) => setEditUserForm({ ...editUserForm, isOnline: e.target.checked })}
                        />
                        Online
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e11d48]">
                        <input
                          type="checkbox"
                          checked={editUserForm.isBanned}
                          onChange={(e) => setEditUserForm({ ...editUserForm, isBanned: e.target.checked })}
                        />
                        Suspended
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const langs = editUserForm.languagesCsv
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/users/${userDetail.user.id}/edit`,
                                {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    nickname: editUserForm.nickname.trim(),
                                    gender: editUserForm.gender,
                                    bio: editUserForm.bio.trim(),
                                    languages: langs.length > 0 ? langs : ['ml', 'en'],
                                    availabilityHours: editUserForm.availabilityHours.trim(),
                                    coinBalance: Math.max(0, Math.round(Number(editUserForm.coinBalance) || 0)),
                                    hostEarningsPaise: Math.max(
                                      0,
                                      Math.round((Number(editUserForm.hostEarningsRupees) || 0) * 100)
                                    ),
                                    trustScore: Math.max(
                                      0,
                                      Math.min(100, Math.round(Number(editUserForm.trustScore) || 100))
                                    ),
                                    isVerifiedHost: editUserForm.isVerifiedHost,
                                    isOnline: editUserForm.isOnline,
                                    isBanned: editUserForm.isBanned,
                                  }),
                                },
                                adminToken
                              ),
                            `Saved changes for ${editUserForm.nickname}`,
                            false,
                            userDetail.user.id
                          );
                        }}
                        className="btn-press ml-auto rounded-xl bg-[#6d28d9] px-4 py-2 text-xs font-extrabold text-white hover:brightness-110"
                      >
                        Save User Changes
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="mb-2 font-extrabold text-[#161224]">
                    {t.recentCallHistory} ({userDetail.recentCalls.length})
                  </h4>
                  {userDetail.recentCalls.length === 0 ? (
                    <p className="text-[#6b657d]">{t.noCompletedCalls}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {userDetail.recentCalls.slice(0, 8).map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-3 py-2"
                        >
                          <span className="font-semibold">
                            {c.caller_nickname} → {c.callee_nickname} ({c.call_type})
                          </span>
                          <span className="tabular-nums text-[#6b657d]">
                            {formatDuration(c.duration_seconds)} · {c.coins_charged}c · {c.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 font-extrabold text-[#161224]">
                    {t.recentTransactionsLabel} ({userDetail.transactions.length})
                  </h4>
                  {userDetail.transactions.length === 0 ? (
                    <p className="text-[#6b657d]">{t.noOrders}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {userDetail.transactions.slice(0, 10).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-3 py-2"
                        >
                          <span className="truncate pr-2 font-medium">{tx.description}</span>
                          <span
                            className={`shrink-0 font-extrabold tabular-nums ${
                              tx.amount >= 0 ? 'text-[#059669]' : 'text-[#e11d48]'
                            }`}
                          >
                            {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}{' '}
                            {tx.ledger_type === 'HOST_EARNING' ? 'paise' : 'c'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {showTodayRecharges && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161224]/50 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[24px] border border-[#e9e5f2] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#e9e5f2] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#161224]">{t.todayRecharges}</h3>
                <p className="text-xs font-semibold text-[#6b657d]">
                  {(data.todayOrders ?? []).length} paid · {formatInr(data.kpis.todayRevenuePaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTodayRecharges(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e9e5f2] text-[#6b657d] hover:bg-[#f8f9fc]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(data.todayOrders ?? []).length === 0 ? (
              <p className="rounded-xl bg-[#f8f9fc] p-4 text-center text-xs font-semibold text-[#6b657d]">
                {t.noRechargesToday}
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {(data.todayOrders ?? []).map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e9e5f2] bg-[#f8f9fc] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-extrabold text-[#161224]">
                        {ord.nickname}{' '}
                        <span className="font-mono text-[11px] font-semibold text-[#6b657d]">
                          ({ord.public_handle})
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6b657d]">
                        {ord.pack_title || 'Coin Pack'} · +{ord.coins_credited} ❤️ · {ord.provider} ·{' '}
                        {new Date(ord.created_at).toLocaleTimeString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        IST
                      </p>
                    </div>
                    <span className="rounded-lg bg-[#ecfdf5] px-2.5 py-1 text-sm font-extrabold text-[#047857] tabular-nums">
                      {formatInr(ord.amount_inr_paise)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
