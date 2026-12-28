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
  LogOut,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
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

interface CoinPackAdminRow {
  id: string;
  title: string;
  coins: number;
  bonus_coins: number;
  price_inr_paise: number;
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
    coinToPaiseRate: number;
    minPayoutPaise: number;
    gstPercent: number;
    announcementText: string;
    announcementActive: boolean;
  };
}

type AdminTab = 'live' | 'users' | 'kyc' | 'safety' | 'payouts' | 'packs' | 'settings';
type UserFilter = 'all' | 'online' | 'hosts' | 'callers' | 'suspended';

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

  // User Directory state
  const [userQuery, setUserQuery] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [directoryUsers, setDirectoryUsers] = useState<AdminUserRow[]>([]);
  const [coinInputs, setCoinInputs] = useState<Record<string, string>>({});

  // Review / Notes inputs per item
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});
  const [appealResponses, setAppealResponses] = useState<Record<string, string>>({});
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});

  // Coin Packs editable state
  const [packEdits, setPackEdits] = useState<
    Record<string, { title: string; coins: string; bonusCoins: string; priceInr: string; playSku: string; isActive: boolean }>
  >({});
  const [newPackTitle, setNewPackTitle] = useState('');
  const [newPackCoins, setNewPackCoins] = useState('1000');
  const [newPackBonus, setNewPackBonus] = useState('100');
  const [newPackPriceInr, setNewPackPriceInr] = useState('149');
  const [newPackSku, setNewPackSku] = useState('stranger_coins_1000');

  // Platform Settings (all 9 keys)
  const [audioRate, setAudioRate] = useState('120');
  const [videoRate, setVideoRate] = useState('120');
  const [genderFilterCoins, setGenderFilterCoins] = useState('15');
  const [vibeSec, setVibeSec] = useState('15');
  const [trialBonusCoins, setTrialBonusCoins] = useState('90');
  const [hostShare, setHostShare] = useState('45');
  const [coinToPaiseRate, setCoinToPaiseRate] = useState('10');
  const [minPayoutInr, setMinPayoutInr] = useState('500');
  const [gstPercent, setGstPercent] = useState('18');
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementActive, setAnnouncementActive] = useState(false);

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
    setCoinToPaiseRate(String(res.settings.coinToPaiseRate));
    setMinPayoutInr(String(Math.round(res.settings.minPayoutPaise / 100)));
    setGstPercent(String(res.settings.gstPercent));
    setAnnouncementText(res.settings.announcementText || '');
    setAnnouncementActive(Boolean(res.settings.announcementActive));

    const nextPacks: Record<
      string,
      { title: string; coins: string; bonusCoins: string; priceInr: string; playSku: string; isActive: boolean }
    > = {};
    for (const p of res.coinPacks || []) {
      nextPacks[p.id] = {
        title: p.title,
        coins: String(p.coins),
        bonusCoins: String(p.bonus_coins),
        priceInr: String(Math.round(Number(p.price_inr_paise) / 100)),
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
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Failed to load user details', tone: 'err' });
    } finally {
      setLoadingUserDetail(false);
    }
  }

  const t = ADMIN_COPY[adminLang];

  async function runAction(fn: () => Promise<unknown>, okMsg: string, syncInputs = false) {
    if (!adminToken) return;
    try {
      await fn();
      setStatusMsg({ text: okMsg, tone: 'ok' });
      await loadOverview(adminToken, syncInputs);
      if (tab === 'users') {
        await searchUsers(adminToken, userQuery, userFilter);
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
      <div className="min-h-screen bg-[#090b10] text-[#f5f7fb]">
        <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
          <div className="rounded-3xl border border-white/10 bg-[#11141d] p-8 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-[#2ee6b8]">
                <ShieldCheck className="h-5 w-5" />
                <h1 className="text-xl font-bold text-white">
                  {appName} {t.controlDesk}
                </h1>
              </div>
              <div className="inline-flex rounded-xl bg-[#090b10] p-1 text-[11px] font-semibold ring-1 ring-white/10">
                <button
                  type="button"
                  onClick={() => changeAdminLang('en')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    adminLang === 'en' ? 'bg-[#6845d7] text-white' : 'text-[#969eb5] hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => changeAdminLang('ml')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    adminLang === 'ml' ? 'bg-[#6845d7] text-white' : 'text-[#969eb5] hover:text-white'
                  }`}
                >
                  മലയാളം
                </button>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#969eb5]">{t.loginSub}</p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#969eb5]">{t.adminEmail}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#090b10] px-4 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none focus:ring-[#6845d7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#969eb5]">{t.password}</label>
                <input
                  type="password"
                  required
                  placeholder={t.passwordPlaceholder}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#090b10] px-4 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none focus:ring-[#6845d7]"
                />
              </div>
              {statusMsg && (
                <p className={`text-xs ${statusMsg.tone === 'err' ? 'text-red-400' : 'text-[#2ee6b8]'}`}>
                  {statusMsg.text}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-xl bg-[#6845d7] py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
              >
                {t.signIn}
              </button>
            </form>
            <Link href="/" className="mt-5 inline-block text-xs text-[#969eb5] hover:text-white">
              {t.returnTo} {appName}
            </Link>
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

  const navItems: Array<{ key: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'live', label: t.navLive, icon: <Activity className="h-4 w-4" />, badge: data.activeCalls.length },
    { key: 'users', label: t.navUsers, icon: <Users className="h-4 w-4" />, badge: data.kpis.totalUsers },
    { key: 'kyc', label: t.navKyc, icon: <BadgeCheck className="h-4 w-4" />, badge: pendingKycCount },
    {
      key: 'safety',
      label: t.navSafety,
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: openReportsCount + openAppealsCount + openDeletionCount + openSupportCount,
    },
    { key: 'payouts', label: t.navPayouts, icon: <Wallet className="h-4 w-4" />, badge: pendingPayoutsCount },
    { key: 'packs', label: t.navPacks, icon: <Package className="h-4 w-4" />, badge: data.coinPacks.length },
    { key: 'settings', label: t.navSettings, icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#090b10] px-4 py-5 text-[#f5f7fb] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              {appName} {t.controlDesk}
            </h1>
            <p className="text-xs text-[#969eb5]">{t.headerSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#11141d] p-1 text-xs font-semibold ring-1 ring-white/10">
              <Languages className="ml-1.5 h-3.5 w-3.5 text-[#969eb5]" />
              <button
                type="button"
                onClick={() => changeAdminLang('en')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  adminLang === 'en' ? 'bg-[#6845d7] text-white' : 'text-[#969eb5] hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => changeAdminLang('ml')}
                className={`rounded-lg px-2.5 py-1 transition ${
                  adminLang === 'ml' ? 'bg-[#6845d7] text-white' : 'text-[#969eb5] hover:text-white'
                }`}
              >
                മലയാളം
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`rounded-xl px-3 py-2 text-xs font-medium ring-1 transition ${
                autoRefresh
                  ? 'bg-[#2ee6b8]/10 text-[#2ee6b8] ring-[#2ee6b8]/30'
                  : 'bg-[#11141d] text-[#969eb5] ring-white/10'
              }`}
            >
              {autoRefresh ? t.livePollOn : t.livePollOff}
            </button>
            <button
              type="button"
              onClick={() => loadOverview(adminToken, true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#11141d] px-3 py-2 text-xs font-medium ring-1 ring-white/10 hover:bg-white/5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {t.refresh}
            </button>
            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/finance/export', 'finance-ledger.csv')}
              className="flex items-center gap-1.5 rounded-xl bg-[#6845d7]/20 px-3 py-2 text-xs font-semibold text-[#c4b5fd] ring-1 ring-[#6845d7]/40 hover:bg-[#6845d7]/30"
            >
              <Download className="h-3.5 w-3.5" />
              {t.financeCsv}
            </button>
            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/calls/export', 'call-logs.csv')}
              className="flex items-center gap-1.5 rounded-xl bg-[#11141d] px-3 py-2 text-xs font-medium text-[#d4cfe6] ring-1 ring-white/10 hover:bg-white/5"
            >
              <Download className="h-3.5 w-3.5" />
              {t.callsCsv}
            </button>
            <Link
              href="/"
              className="rounded-xl bg-[#11141d] px-3 py-2 text-xs text-[#969eb5] ring-1 ring-white/10 hover:text-white"
            >
              {t.openApp}
            </Link>
            <button
              type="button"
              onClick={adminLogout}
              className="rounded-xl bg-[#11141d] p-2 text-[#969eb5] ring-1 ring-white/10 hover:text-white"
              title={t.signOut}
              aria-label={t.signOut}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {statusMsg && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
              statusMsg.tone === 'err'
                ? 'border-red-500/30 bg-red-500/10 text-red-300'
                : 'border-[#2ee6b8]/30 bg-[#2ee6b8]/10 text-[#2ee6b8]'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button type="button" onClick={() => setStatusMsg(null)} className="text-[11px] opacity-75 hover:opacity-100">
              {t.dismiss}
            </button>
          </div>
        )}

        {/* Executive Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: t.todayRevenue,
              value: formatInr(data.kpis.todayRevenuePaise),
              sub: `${t.totalLabel} ${formatInr(data.kpis.totalRevenuePaise)}`,
            },
            {
              label: t.gstCollected,
              value: formatInr(data.kpis.totalGstPaise),
              sub: `${data.settings.gstPercent}% ${t.taxShare}`,
            },
            {
              label: t.onlineNow,
              value: `${data.kpis.onlineBoys} / ${data.kpis.onlineHosts}`,
              sub: t.callersHosts,
            },
            {
              label: t.callsVolume,
              value: String(data.kpis.totalCallsCount),
              sub: `${data.kpis.totalBillableMinutes} ${t.billableMins}`,
            },
            {
              label: t.activeCalls,
              value: String(data.kpis.activeCallsCount),
              sub: `${data.kpis.verifiedHosts} ${t.verifiedHostsSub}`,
            },
            {
              label: t.pendingQueue,
              value: String(pendingKycCount + openReportsCount + openAppealsCount + pendingPayoutsCount),
              sub: `${pendingKycCount} ${t.kycWord} · ${pendingPayoutsCount} ${t.payoutWord}`,
            },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-4">
              <p className="text-xs text-[#969eb5]">{k.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-white">{k.value}</p>
              <p className="mt-0.5 text-[11px] text-[#7a8299] tabular-nums">{k.sub}</p>
            </div>
          ))}
        </section>

        {/* Main Workspace: Sidebar + Content */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[230px_1fr]">
          <aside className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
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
                  className={`flex shrink-0 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? 'bg-[#6845d7] text-white'
                      : 'bg-[#11141d] text-[#969eb5] ring-1 ring-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-white/[0.07] text-[#c5cbe0]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>

          <div className="min-w-0 space-y-5">
            {/* TAB 1: LIVE CALLS & CALL LOGS */}
            {tab === 'live' && (
              <>
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                    <Activity className="h-4 w-4 text-[#e5484d]" />
                    {t.activeCallsHeading}
                  </h2>
                  {data.activeCalls.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">{t.noLiveCalls}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.activeCalls.map((c) => (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#171b26] px-4 py-3 text-xs ring-1 ring-white/[0.06]"
                        >
                          <div>
                            <span className="font-semibold text-white">
                              {c.caller_nickname} ({c.caller_handle})
                            </span>{' '}
                            →{' '}
                            <span className="font-semibold text-[#2ee6b8]">
                              {c.callee_nickname} ({c.callee_handle})
                            </span>
                            <p className="mt-0.5 text-[#969eb5] tabular-nums">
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
                            className="flex items-center gap-1.5 rounded-lg bg-[#e5484d] px-3.5 py-2 font-semibold text-white hover:brightness-110"
                          >
                            <AlertOctagon className="h-3.5 w-3.5" />
                            {t.forceKill}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 7-Day Revenue & Call Minutes Chart */}
                {(data.dailyMetrics || []).length > 0 && (
                  <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-white">{t.weeklyTrendHeading}</h2>
                      <div className="flex items-center gap-4 text-[11px] text-[#969eb5]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#6845d7]" />
                          {t.revenueLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#2ee6b8]" />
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
                                <div className="flex h-28 w-full items-end justify-center gap-1 rounded-xl bg-[#090b10] px-1.5 pb-1.5">
                                  <div
                                    title={`${d.date}: ${formatInr(d.revenuePaise)}`}
                                    style={{ height: `${revPct}%` }}
                                    className="w-2.5 rounded-t bg-[#6845d7] transition-all sm:w-3.5"
                                  />
                                  <div
                                    title={`${d.date}: ${d.callMinutes}m (${d.callsCount} calls)`}
                                    style={{ height: `${minPct}%` }}
                                    className="w-2.5 rounded-t bg-[#2ee6b8] transition-all sm:w-3.5"
                                  />
                                </div>
                                <span className="text-[10px] font-medium text-[#969eb5] tabular-nums">{d.label}</span>
                                <span className="text-[10px] font-semibold text-white tabular-nums">
                                  {formatInr(d.revenuePaise)}
                                </span>
                                <span className="text-[9px] text-[#2ee6b8] tabular-nums">{d.callMinutes}m</span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </section>
                )}

                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">{t.recentCallHistory}</h2>
                    <span className="text-xs text-[#969eb5]">
                      {t.latestCompleted} ({data.recentCalls.length})
                    </span>
                  </div>
                  {data.recentCalls.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">{t.noCompletedCalls}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.08] text-[#969eb5]">
                            <th className="pb-2.5 pr-3 font-medium">{t.colParticipants}</th>
                            <th className="pb-2.5 pr-3 font-medium">{t.colType}</th>
                            <th className="pb-2.5 pr-3 font-medium">{t.colDuration}</th>
                            <th className="pb-2.5 pr-3 font-medium">{t.colCoins}</th>
                            <th className="pb-2.5 pr-3 font-medium">{t.colHostEarned}</th>
                            <th className="pb-2.5 font-medium">{t.colOutcome}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {data.recentCalls.map((c) => (
                            <tr key={c.id} className="hover:bg-white/[0.02]">
                              <td className="py-2.5 pr-3">
                                <span className="font-medium text-white">{c.caller_nickname}</span>
                                <span className="text-[#969eb5]"> → </span>
                                <span className="font-medium text-[#2ee6b8]">{c.callee_nickname}</span>
                                <div className="text-[11px] text-[#7a8299]">
                                  {c.caller_handle} / {c.callee_handle}
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 text-[#d4cfe6]">
                                {c.call_type} · {c.language.toUpperCase()}
                                <div className="text-[11px] text-[#7a8299]">{c.match_mode}</div>
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums text-white">
                                {formatDuration(c.duration_seconds)}
                                <div className="text-[11px] text-[#7a8299]">{c.billable_seconds}s billed</div>
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums font-medium text-[#f2b84b]">
                                {c.coins_charged}c
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums font-medium text-[#2ee6b8]">
                                ₹{(Number(c.host_earned_paise || 0) / 100).toFixed(2)}
                              </td>
                              <td className="py-2.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    c.status === 'KILLED'
                                      ? 'bg-red-500/20 text-red-300'
                                      : 'bg-white/10 text-[#c5cbe0]'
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
                  )}
                </section>
              </>
            )}

            {/* TAB 2: USERS DIRECTORY */}
            {tab === 'users' && (
              <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Users className="h-4 w-4 text-[#6845d7]" />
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
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                          userFilter === f.id
                            ? 'bg-[#6845d7] text-white'
                            : 'bg-[#171b26] text-[#969eb5] hover:text-white'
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
                    <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#7a8299]" />
                    <input
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      className="w-full rounded-xl bg-[#090b10] py-2 pl-10 pr-4 text-xs text-white ring-1 ring-white/10 outline-none focus:ring-[#6845d7]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#6845d7] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                  >
                    {t.searchBtn}
                  </button>
                </form>

                <div className="space-y-2.5">
                  {directoryUsers.length === 0 && (
                    <p className="text-xs text-[#969eb5]">{t.noUsersFound}</p>
                  )}
                  {directoryUsers.map((u) => {
                    const coinVal = coinInputs[u.id] ?? '';
                    return (
                      <div
                        key={u.id}
                        className="rounded-xl bg-[#171b26] p-4 text-xs ring-1 ring-white/[0.06]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">{u.nickname}</span>
                              <span className="text-[#969eb5]">{u.public_handle}</span>
                              <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold">
                                {u.gender === 'FEMALE' ? t.roleHost : t.roleCaller}
                              </span>
                              {u.is_online === 1 && (
                                <span className="rounded bg-[#2ee6b8]/15 px-2 py-0.5 text-[10px] font-semibold text-[#2ee6b8]">
                                  {u.is_busy === 1 ? t.inCall : t.online}
                                </span>
                              )}
                              {u.is_verified_host === 1 && (
                                <span className="rounded bg-[#6845d7]/25 px-2 py-0.5 text-[10px] font-semibold text-[#c4b5fd]">
                                  {t.verified}
                                </span>
                              )}
                              {u.gender === 'FEMALE' && u.is_verified_host === 0 && (
                                <span className="rounded bg-[#f59e0b]/20 px-2 py-0.5 text-[10px] font-semibold text-[#fbbf24]">
                                  Pending Host ({u.kyc_status || 'NONE'})
                                </span>
                              )}
                              {u.is_banned === 1 && (
                                <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                                  {t.suspended}
                                </span>
                              )}
                            </div>
                            <p className="text-[#969eb5] tabular-nums">
                              {t.phoneLabel}: {u.phone} · {t.coinsLabel}:{' '}
                              <strong className="text-[#f2b84b]">{u.coin_balance}c</strong> · {t.hostEarningsLabel}:{' '}
                              <strong className="text-[#2ee6b8]">{formatInr(u.host_earnings_paise)}</strong> ·{' '}
                              {t.trustLabel}: <strong className="text-white">{u.trust_score}/100</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1 rounded-lg bg-[#090b10] p-1 ring-1 ring-white/10">
                              <Coins className="ml-1.5 h-3.5 w-3.5 text-[#f2b84b]" />
                              <input
                                type="number"
                                placeholder="+/- coins"
                                value={coinVal}
                                onChange={(e) => setCoinInputs((prev) => ({ ...prev, [u.id]: e.target.value }))}
                                className="w-20 bg-transparent px-1.5 py-1 text-xs text-white outline-none"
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
                                    `Adjusted ${u.nickname} balance by ${delta > 0 ? '+' : ''}${delta} coins`
                                  ).then(() => setCoinInputs((prev) => ({ ...prev, [u.id]: '' })));
                                }}
                                className="rounded bg-[#f2b84b] px-2 py-1 text-[11px] font-semibold text-[#090b10]"
                              >
                                {t.applyBtn}
                              </button>
                            </div>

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
                                className="rounded-lg bg-white/10 px-2.5 py-1.5 font-medium text-white hover:bg-white/15"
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
                                className="rounded-lg bg-[#6845d7]/25 px-2.5 py-1.5 font-medium text-[#c4b5fd] hover:bg-[#6845d7]/40"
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
                                className="rounded-lg bg-white/10 px-2.5 py-1.5 font-medium text-[#2ee6b8]"
                              >
                                {t.resetTrust}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openUserDetails(u.id)}
                              className="rounded-lg bg-white/10 px-2.5 py-1.5 font-medium text-white hover:bg-white/15"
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
                              className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                                u.is_banned === 1
                                  ? 'bg-[#2ee6b8] text-[#090b10]'
                                  : 'bg-red-500/20 text-red-300 hover:bg-red-500/30'
                              }`}
                            >
                              {u.is_banned === 1 ? t.unban : t.suspend}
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
              <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                  <BadgeCheck className="h-4 w-4 text-[#2ee6b8]" />
                  {t.kycHeading}
                </h2>
                {data.kycQueue.length === 0 ? (
                  <p className="text-xs text-[#969eb5]">{t.noKyc}</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {data.kycQueue.map((k) => (
                      <div key={k.id} className="rounded-xl bg-[#171b26] p-4 text-xs ring-1 ring-white/[0.06]">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-white">
                              {k.nickname} ({k.public_handle})
                            </span>
                            {k.phone && <p className="text-[11px] text-[#7a8299]">{k.phone}</p>}
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              k.status === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-300'
                                : k.status === 'APPROVED'
                                  ? 'bg-[#2ee6b8]/20 text-[#2ee6b8]'
                                  : 'bg-red-500/20 text-red-300'
                            }`}
                          >
                            {k.status}
                          </span>
                        </div>
                        <p className="mt-2 text-[#969eb5]">
                          UPI: {k.upi_id || 'Optional / Not provided'} · PAN: {k.pan_number || 'Optional (20% TDS above ₹30k)'}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#11141d] p-2.5 ring-1 ring-white/10">
                          {k.selfie_media_url && k.selfie_media_url.startsWith('data:image/') ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={k.selfie_media_url}
                              alt={`${k.nickname} selfie`}
                              className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                            />
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[10px] text-[#969eb5]">
                              URL photo
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-[11px] font-medium text-[#d4cfe6]">{t.voiceClip}</p>
                            {k.voice_sample_url &&
                            (k.voice_sample_url.startsWith('data:audio/') ||
                              (k.voice_sample_url.startsWith('https://') &&
                                !k.voice_sample_url.includes('example.invalid'))) ? (
                              <audio controls preload="none" src={k.voice_sample_url} className="h-8 w-full max-w-[260px]" />
                            ) : (
                              <p className="truncate text-[10px] text-[#969eb5]">
                                {k.voice_sample_url || t.noAudioClip}
                              </p>
                            )}
                          </div>
                        </div>

                        {k.reviewer_notes && (
                          <p className="mt-2 text-[11px] text-[#969eb5]">Note: {k.reviewer_notes}</p>
                        )}

                        {k.status === 'PENDING' && (
                          <div className="mt-3 space-y-2">
                            <input
                              value={kycNotes[k.id] ?? ''}
                              onChange={(e) => setKycNotes((prev) => ({ ...prev, [k.id]: e.target.value }))}
                              placeholder={t.reviewerPlaceholder}
                              className="w-full rounded-lg bg-[#090b10] px-3 py-1.5 text-xs text-white ring-1 ring-white/10 outline-none"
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
                                className="rounded-lg bg-[#2ee6b8] px-3 py-1.5 font-semibold text-[#090b10]"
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
                                className="rounded-lg bg-red-500/20 px-3 py-1.5 font-semibold text-red-300"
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

            {/* TAB 4: SAFETY REPORTS, APPEALS & ACCOUNT DELETION */}
            {tab === 'safety' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Reports */}
                  <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                    <h2 className="mb-4 text-sm font-semibold text-white">{t.reportsHeading}</h2>
                    <div className="space-y-3 text-xs">
                      {data.reports.length === 0 && <p className="text-[#969eb5]">{t.noReports}</p>}
                      {data.reports.map((r) => (
                        <div key={r.id} className="rounded-xl bg-[#171b26] p-4 ring-1 ring-white/[0.06]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {r.reported_nickname} ({r.reported_handle}) · Trust {r.reported_trust_score}
                            </span>
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">{r.status}</span>
                          </div>
                          <p className="mt-1 text-[#969eb5]">
                            By {r.reporter_nickname}: {r.reason} {r.details ? `— ${r.details}` : ''}
                          </p>
                          {r.admin_action && (
                            <p className="mt-1 text-[11px] text-[#7a8299]">Action: {r.admin_action}</p>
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
                                className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-[#d4cfe6]"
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
                                className="rounded-lg bg-amber-500/20 px-3 py-1.5 font-semibold text-amber-300"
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
                                className="rounded-lg bg-[#e5484d] px-3 py-1.5 font-semibold text-white"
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
                  <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                    <h2 className="mb-4 text-sm font-semibold text-white">
                      {t.appealsHeading} ({openAppealsCount})
                    </h2>
                    <div className="space-y-3 text-xs">
                      {data.appeals.length === 0 && <p className="text-[#969eb5]">{t.noAppeals}</p>}
                      {data.appeals.map((a) => (
                        <div key={a.id} className="rounded-xl bg-[#171b26] p-4 ring-1 ring-white/[0.06]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {a.nickname} ({a.public_handle})
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                a.status === 'OPEN'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : a.status === 'APPROVED'
                                    ? 'bg-[#2ee6b8]/20 text-[#2ee6b8]'
                                    : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                          {a.phone && <p className="mt-0.5 text-[11px] text-[#7a8299]">{a.phone}</p>}
                          <p className="mt-2 rounded-lg bg-[#090b10] p-2.5 text-[#d4cfe6]">{a.message}</p>
                          {a.admin_response && (
                            <p className="mt-1.5 text-[11px] text-[#969eb5]">Response: {a.admin_response}</p>
                          )}
                          {a.status === 'OPEN' && (
                            <div className="mt-3 space-y-2">
                              <input
                                value={appealResponses[a.id] ?? ''}
                                onChange={(e) =>
                                  setAppealResponses((prev) => ({ ...prev, [a.id]: e.target.value }))
                                }
                                placeholder={t.appealPlaceholder}
                                className="w-full rounded-lg bg-[#090b10] px-3 py-1.5 text-xs text-white ring-1 ring-white/10 outline-none"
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
                                  className="rounded-lg bg-[#2ee6b8] px-3 py-1.5 font-semibold text-[#090b10]"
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
                                  className="rounded-lg bg-red-500/20 px-3 py-1.5 font-semibold text-red-300"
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
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-3 text-sm font-semibold text-white">{t.deletionsHeading}</h2>
                  {data.deletionRequests.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">{t.noDeletions}</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {data.deletionRequests.map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#171b26] px-4 py-3"
                        >
                          <div>
                            <span className="font-semibold text-white">{d.phone_or_handle}</span>
                            <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{d.status}</span>
                            {d.reason && <p className="mt-0.5 text-[#969eb5]">{d.reason}</p>}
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
                                className="rounded-lg bg-[#2ee6b8] px-3 py-1.5 font-semibold text-[#090b10]"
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
                                className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-[#d4cfe6]"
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

                {/* Support Tickets Queue */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-3 text-sm font-semibold text-white">
                    {t.supportHeading} ({openSupportCount})
                  </h2>
                  {(data.supportTickets || []).length === 0 ? (
                    <p className="text-xs text-[#969eb5]">{t.noSupport}</p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {data.supportTickets.map((ticket) => (
                        <div key={ticket.id} className="rounded-xl bg-[#171b26] p-4 ring-1 ring-white/[0.06]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {ticket.nickname} ({ticket.public_handle}) · {ticket.category}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                ticket.status === 'OPEN'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-[#2ee6b8]/20 text-[#2ee6b8]'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </div>
                          {ticket.phone && <p className="mt-0.5 text-[11px] text-[#7a8299]">{ticket.phone}</p>}
                          <p className="mt-2 font-semibold text-white">{ticket.subject}</p>
                          <p className="mt-1 rounded-lg bg-[#090b10] p-2.5 text-[#d4cfe6]">{ticket.message}</p>
                          {ticket.admin_reply && (
                            <p className="mt-1.5 text-[11px] text-[#2ee6b8]">Replied: {ticket.admin_reply}</p>
                          )}
                          {ticket.status === 'OPEN' && (
                            <div className="mt-3 flex gap-2">
                              <input
                                value={supportReplies[ticket.id] ?? ''}
                                onChange={(e) =>
                                  setSupportReplies((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                                }
                                placeholder={t.replyPlaceholder}
                                className="min-w-0 flex-1 rounded-lg bg-[#090b10] px-3 py-1.5 text-xs text-white ring-1 ring-white/10 outline-none"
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
                                    `Replied to ${ticket.nickname}`
                                  );
                                }}
                                className="rounded-lg bg-[#6845d7] px-3 py-1.5 font-semibold text-white"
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
              </div>
            )}

            {/* TAB 5: ORDERS & HOST PAYOUTS */}
            {tab === 'payouts' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Wallet className="h-4 w-4 text-[#f2b84b]" />
                      {t.payoutsHeading}
                    </h2>
                    <span className="text-xs text-[#2ee6b8] tabular-nums">
                      {t.paidLabel}: {formatInr(data.kpis.totalPayoutsPaidPaise)}
                    </span>
                  </div>
                  <div className="space-y-3 text-xs">
                    {data.payouts.length === 0 && <p className="text-[#969eb5]">{t.noPayouts}</p>}
                    {data.payouts.map((p) => (
                      <div key={p.id} className="rounded-xl bg-[#171b26] p-4 ring-1 ring-white/[0.06]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {p.nickname} → {p.upi_id}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              p.status === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-300'
                                : p.status === 'PAID'
                                  ? 'bg-[#2ee6b8]/20 text-[#2ee6b8]'
                                  : 'bg-red-500/20 text-red-300'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[#969eb5] tabular-nums">
                          Gross {formatInr(p.gross_paise)} · TDS {formatInr(p.tds_paise)} · Net{' '}
                          <strong className="text-white">{formatInr(p.net_paise)}</strong>
                        </p>
                        {p.provider_payout_id && (
                          <p className="mt-0.5 text-[11px] text-[#7a8299]">Ref: {p.provider_payout_id}</p>
                        )}
                        {p.status === 'PENDING' && (
                          <div className="mt-3 space-y-2">
                            <input
                              value={payoutRefs[p.id] ?? ''}
                              onChange={(e) => setPayoutRefs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              placeholder={t.utrPlaceholder}
                              className="w-full rounded-lg bg-[#090b10] px-3 py-1.5 text-xs text-white ring-1 ring-white/10 outline-none"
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
                                className="rounded-lg bg-[#f2b84b] px-3 py-1.5 font-semibold text-[#090b10]"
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
                                className="rounded-lg bg-red-500/20 px-3 py-1.5 font-semibold text-red-300"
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

                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">{t.recentOrdersHeading}</h2>
                    <span className="text-xs text-[#969eb5]">
                      {t.latestOrders} ({data.recentOrders.length})
                    </span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {data.recentOrders.length === 0 && <p className="text-[#969eb5]">{t.noOrders}</p>}
                    {data.recentOrders.map((o) => (
                      <div key={o.id} className="rounded-xl bg-[#171b26] px-4 py-3 ring-1 ring-white/[0.06]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {o.nickname} ({o.public_handle})
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              o.status === 'PAID'
                                ? 'bg-[#2ee6b8]/20 text-[#2ee6b8]'
                                : o.status === 'FAILED'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-white/10 text-[#969eb5]'
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[#969eb5] tabular-nums">
                          {o.pack_title || 'Coin pack'} · {formatInr(o.amount_inr_paise)} (GST{' '}
                          {formatInr(o.gst_inr_paise)}) · <strong className="text-[#f2b84b]">{o.coins_credited}c</strong>{' '}
                          · {o.provider}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 6: COIN PACKS */}
            {tab === 'packs' && (
              <div className="space-y-5">
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                    <Package className="h-4 w-4 text-[#f2b84b]" />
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
                          className="space-y-3 rounded-xl bg-[#171b26] p-4 text-xs ring-1 ring-white/[0.06]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-[#7a8299]">{p.id}</span>
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold">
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
                              <span className={edit.isActive ? 'text-[#2ee6b8]' : 'text-[#969eb5]'}>
                                {edit.isActive ? t.active : t.hidden}
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="col-span-2">
                              <label className="text-[#969eb5]">{t.packTitleLabel}</label>
                              <input
                                value={edit.title}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], title: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg bg-[#090b10] px-2.5 py-2 ring-1 ring-white/10"
                              />
                            </div>
                            <div>
                              <label className="text-[#969eb5]">Price (₹)</label>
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
                                className="mt-1 w-full rounded-lg bg-[#090b10] px-2.5 py-2 tabular-nums ring-1 ring-white/10"
                              />
                            </div>
                            <div>
                              <label className="text-[#969eb5]">Base Coins</label>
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
                                className="mt-1 w-full rounded-lg bg-[#090b10] px-2.5 py-2 tabular-nums ring-1 ring-white/10"
                              />
                            </div>
                            <div>
                              <label className="text-[#969eb5]">Bonus Coins</label>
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
                                className="mt-1 w-full rounded-lg bg-[#090b10] px-2.5 py-2 tabular-nums ring-1 ring-white/10"
                              />
                            </div>
                            <div>
                              <label className="text-[#969eb5]">Play Store SKU</label>
                              <input
                                value={edit.playSku}
                                onChange={(e) =>
                                  setPackEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], playSku: e.target.value },
                                  }))
                                }
                                className="mt-1 w-full rounded-lg bg-[#090b10] px-2.5 py-2 ring-1 ring-white/10"
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="w-full rounded-lg bg-[#6845d7] py-2 font-semibold text-white hover:brightness-110"
                          >
                            {t.savePack}
                          </button>
                        </form>
                      );
                    })}
                  </div>
                </section>

                <section className="max-w-xl rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-3 text-sm font-semibold text-white">{t.addPackHeading}</h2>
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
                      <label className="text-[#969eb5]">Pack title</label>
                      <input
                        required
                        placeholder="e.g. Weekend Mega Pack"
                        value={newPackTitle}
                        onChange={(e) => setNewPackTitle(e.target.value)}
                        className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                      />
                    </div>
                    <div>
                      <label className="text-[#969eb5]">Price (₹)</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={newPackPriceInr}
                        onChange={(e) => setNewPackPriceInr(e.target.value)}
                        className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                      />
                    </div>
                    <div>
                      <label className="text-[#969eb5]">Base coins</label>
                      <input
                        type="number"
                        required
                        min={10}
                        value={newPackCoins}
                        onChange={(e) => setNewPackCoins(e.target.value)}
                        className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                      />
                    </div>
                    <div>
                      <label className="text-[#969eb5]">Bonus coins</label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={newPackBonus}
                        onChange={(e) => setNewPackBonus(e.target.value)}
                        className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                      />
                    </div>
                    <div>
                      <label className="text-[#969eb5]">Play Store SKU</label>
                      <input
                        required
                        value={newPackSku}
                        onChange={(e) => setNewPackSku(e.target.value)}
                        className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                      />
                    </div>
                    <button
                      type="submit"
                      className="col-span-2 mt-1 rounded-xl bg-[#2ee6b8] py-2.5 font-semibold text-[#090b10]"
                    >
                      {t.createPack}
                    </button>
                  </form>
                </section>

                {/* Promo & Coupon Codes */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-4 text-sm font-semibold text-white">{t.promosHeading}</h2>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-2.5 text-xs">
                      {(data.promoCodes || []).length === 0 && (
                        <p className="text-[#969eb5]">{t.noPromos}</p>
                      )}
                      {(data.promoCodes || []).map((pr) => (
                        <div
                          key={pr.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#171b26] px-4 py-3 ring-1 ring-white/[0.06]"
                        >
                          <div>
                            <p className="font-mono text-sm font-bold text-white">{pr.code}</p>
                            <p className="mt-0.5 text-[#969eb5] tabular-nums">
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
                            className={`rounded-lg px-3 py-1.5 font-semibold ${
                              pr.is_active
                                ? 'bg-[#2ee6b8]/15 text-[#2ee6b8]'
                                : 'bg-white/10 text-[#969eb5]'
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
                      className="grid grid-cols-2 gap-3 rounded-xl bg-[#171b26] p-4 text-xs"
                    >
                      <div className="col-span-2">
                        <label className="text-[#969eb5]">{t.promoCodeLabel}</label>
                        <input
                          required
                          placeholder="e.g. ONAM50"
                          value={newPromoCode}
                          onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                          className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 font-mono uppercase ring-1 ring-white/10"
                        />
                      </div>
                      <div>
                        <label className="text-[#969eb5]">{t.bonusCoinsLabel}</label>
                        <input
                          type="number"
                          required
                          min={5}
                          value={newPromoCoins}
                          onChange={(e) => setNewPromoCoins(e.target.value)}
                          className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                        />
                      </div>
                      <div>
                        <label className="text-[#969eb5]">{t.maxUsesLabel}</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={newPromoMaxUses}
                          onChange={(e) => setNewPromoMaxUses(e.target.value)}
                          className="mt-1 w-full rounded-lg bg-[#090b10] px-3 py-2 ring-1 ring-white/10"
                        />
                      </div>
                      <button
                        type="submit"
                        className="col-span-2 rounded-xl bg-[#6845d7] py-2 font-semibold text-white"
                      >
                        {t.createPromo}
                      </button>
                    </form>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 7: PRICING, COMMISSION & TAX SETTINGS */}
            {tab === 'settings' && (
              <section className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#11141d] p-6">
                <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
                  <Settings className="h-4 w-4 text-[#969eb5]" />
                  {t.settingsHeading}
                </h2>
                <p className="mb-5 text-xs text-[#969eb5]">{t.settingsSub}</p>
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
                  <div>
                    <label className="text-[#969eb5]">{t.audioRateLabel}</label>
                    <input
                      type="number"
                      value={audioRate}
                      onChange={(e) => setAudioRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.videoRateLabel}</label>
                    <input
                      type="number"
                      value={videoRate}
                      onChange={(e) => setVideoRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.genderFeeLabel}</label>
                    <input
                      type="number"
                      value={genderFilterCoins}
                      onChange={(e) => setGenderFilterCoins(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.vibeSecLabel}</label>
                    <input
                      type="number"
                      value={vibeSec}
                      onChange={(e) => setVibeSec(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.welcomeCoinsLabel}</label>
                    <input
                      type="number"
                      value={trialBonusCoins}
                      onChange={(e) => setTrialBonusCoins(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.hostShareLabel}</label>
                    <input
                      type="number"
                      value={hostShare}
                      onChange={(e) => setHostShare(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.paisePerCoinLabel}</label>
                    <input
                      type="number"
                      value={coinToPaiseRate}
                      onChange={(e) => setCoinToPaiseRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.minPayoutLabel}</label>
                    <input
                      type="number"
                      value={minPayoutInr}
                      onChange={(e) => setMinPayoutInr(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">{t.gstLabel}</label>
                    <input
                      type="number"
                      value={gstPercent}
                      onChange={(e) => setGstPercent(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div className="sm:col-span-3 rounded-xl bg-[#090b10] p-4 ring-1 ring-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-white">{t.announcementLabel}</label>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold">
                        <input
                          type="checkbox"
                          checked={announcementActive}
                          onChange={(e) => setAnnouncementActive(e.target.checked)}
                        />
                        <span className={announcementActive ? 'text-[#2ee6b8]' : 'text-[#969eb5]'}>
                          {announcementActive ? t.visibleToUsers : t.hidden}
                        </span>
                      </label>
                    </div>
                    <input
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder={t.announcementPlaceholder}
                      className="mt-2 w-full rounded-xl bg-[#171b26] px-3 py-2 text-xs text-white ring-1 ring-white/10 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="sm:col-span-3 mt-2 rounded-xl bg-[#6845d7] py-2.5 font-semibold text-white transition hover:brightness-110"
                  >
                    {t.saveSettings}
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* User Call & Ledger Detail Drawer Modal */}
      {(loadingUserDetail || userDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#11141d] p-6 text-xs text-[#f5f7fb] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white">{t.userDetailsHeading}</h3>
              <button
                type="button"
                onClick={() => setUserDetail(null)}
                className="rounded-lg bg-white/10 px-3 py-1 font-semibold text-white hover:bg-white/20"
              >
                {t.closeModal}
              </button>
            </div>

            {loadingUserDetail && !userDetail ? (
              <p className="py-8 text-center text-[#969eb5]">{t.loadingDetails}</p>
            ) : userDetail ? (
              <div className="mt-4 space-y-5">
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#171b26] p-4 sm:grid-cols-4">
                  <div>
                    <p className="text-[#969eb5]">{userDetail.user.nickname}</p>
                    <p className="font-mono font-bold text-white">{userDetail.user.public_handle}</p>
                    <p className="text-[11px] text-[#7a8299]">{userDetail.user.phone}</p>
                  </div>
                  <div>
                    <p className="text-[#969eb5]">{t.coinsLabel}</p>
                    <p className="text-base font-bold text-[#f2b84b] tabular-nums">{userDetail.user.coin_balance}c</p>
                  </div>
                  <div>
                    <p className="text-[#969eb5]">{t.hostEarningsLabel}</p>
                    <p className="text-base font-bold text-[#2ee6b8] tabular-nums">
                      {formatInr(userDetail.user.host_earnings_paise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#969eb5]">{t.invitedFriendsLabel}</p>
                    <p className="text-base font-bold text-white tabular-nums">{userDetail.invitedCount}</p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-white">{t.recentCallHistory} ({userDetail.recentCalls.length})</h4>
                  {userDetail.recentCalls.length === 0 ? (
                    <p className="text-[#969eb5]">{t.noCompletedCalls}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {userDetail.recentCalls.slice(0, 8).map((c) => (
                        <div key={c.id} className="flex items-center justify-between rounded-lg bg-[#171b26] px-3 py-2">
                          <span>
                            {c.caller_nickname} → {c.callee_nickname} ({c.call_type})
                          </span>
                          <span className="tabular-nums text-[#969eb5]">
                            {formatDuration(c.duration_seconds)} · {c.coins_charged}c · {c.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-white">{t.recentTransactionsLabel} ({userDetail.transactions.length})</h4>
                  {userDetail.transactions.length === 0 ? (
                    <p className="text-[#969eb5]">{t.noOrders}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {userDetail.transactions.slice(0, 10).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between rounded-lg bg-[#171b26] px-3 py-2">
                          <span className="truncate pr-2">{tx.description}</span>
                          <span
                            className={`shrink-0 font-bold tabular-nums ${
                              tx.amount >= 0 ? 'text-[#2ee6b8]' : 'text-red-300'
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
    </div>
  );
}
