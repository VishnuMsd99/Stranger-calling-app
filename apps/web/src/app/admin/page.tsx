'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  BadgeCheck,
  Coins,
  Download,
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
  deletionRequests: Array<{
    id: string;
    phone_or_handle: string;
    reason: string;
    status: string;
    created_at: string;
  }>;
  users: AdminUserRow[];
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
  };
}

type AdminTab = 'live' | 'users' | 'kyc' | 'safety' | 'payouts' | 'packs' | 'settings';
type UserFilter = 'all' | 'online' | 'hosts' | 'callers' | 'suspended';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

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
            <div className="flex items-center gap-2.5 text-[#2ee6b8]">
              <ShieldCheck className="h-5 w-5" />
              <h1 className="text-xl font-bold text-white">{appName} Control Desk</h1>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#969eb5]">
              Manage live calls, host verification, safety appeals, users, coin packs, and UPI payouts.
            </p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#969eb5]">Admin email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#090b10] px-4 py-2.5 text-sm text-white ring-1 ring-white/15 outline-none focus:ring-[#6845d7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#969eb5]">Password</label>
                <input
                  type="password"
                  required
                  placeholder="Enter admin password"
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
                Sign in to desk
              </button>
            </form>
            <Link href="/" className="mt-5 inline-block text-xs text-[#969eb5] hover:text-white">
              Return to {appName}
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

  const navItems: Array<{ key: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'live', label: 'Calls & Logs', icon: <Activity className="h-4 w-4" />, badge: data.activeCalls.length },
    { key: 'users', label: 'Users Directory', icon: <Users className="h-4 w-4" />, badge: data.kpis.totalUsers },
    { key: 'kyc', label: 'Host KYC', icon: <BadgeCheck className="h-4 w-4" />, badge: pendingKycCount },
    {
      key: 'safety',
      label: 'Safety & Appeals',
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: openReportsCount + openAppealsCount + openDeletionCount,
    },
    { key: 'payouts', label: 'Orders & Payouts', icon: <Wallet className="h-4 w-4" />, badge: pendingPayoutsCount },
    { key: 'packs', label: 'Coin Packs', icon: <Package className="h-4 w-4" />, badge: data.coinPacks.length },
    { key: 'settings', label: 'Rates & Rules', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#090b10] px-4 py-5 text-[#f5f7fb] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">{appName} Control Desk</h1>
            <p className="text-xs text-[#969eb5]">Live safety desk, user accounts, coin store, and finance ledger</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`rounded-xl px-3 py-2 text-xs font-medium ring-1 transition ${
                autoRefresh
                  ? 'bg-[#2ee6b8]/10 text-[#2ee6b8] ring-[#2ee6b8]/30'
                  : 'bg-[#11141d] text-[#969eb5] ring-white/10'
              }`}
            >
              {autoRefresh ? 'Live poll: On' : 'Live poll: Paused'}
            </button>
            <button
              type="button"
              onClick={() => loadOverview(adminToken, true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#11141d] px-3 py-2 text-xs font-medium ring-1 ring-white/10 hover:bg-white/5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/finance/export', 'finance-ledger.csv')}
              className="flex items-center gap-1.5 rounded-xl bg-[#6845d7]/20 px-3 py-2 text-xs font-semibold text-[#c4b5fd] ring-1 ring-[#6845d7]/40 hover:bg-[#6845d7]/30"
            >
              <Download className="h-3.5 w-3.5" />
              Finance CSV
            </button>
            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/calls/export', 'call-logs.csv')}
              className="flex items-center gap-1.5 rounded-xl bg-[#11141d] px-3 py-2 text-xs font-medium text-[#d4cfe6] ring-1 ring-white/10 hover:bg-white/5"
            >
              <Download className="h-3.5 w-3.5" />
              Calls CSV
            </button>
            <Link
              href="/"
              className="rounded-xl bg-[#11141d] px-3 py-2 text-xs text-[#969eb5] ring-1 ring-white/10 hover:text-white"
            >
              Open app
            </Link>
            <button
              type="button"
              onClick={adminLogout}
              className="rounded-xl bg-[#11141d] p-2 text-[#969eb5] ring-1 ring-white/10 hover:text-white"
              title="Sign out"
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
              Dismiss
            </button>
          </div>
        )}

        {/* Executive Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: "Today's Revenue",
              value: formatInr(data.kpis.todayRevenuePaise),
              sub: `Total ${formatInr(data.kpis.totalRevenuePaise)}`,
            },
            {
              label: 'GST Collected',
              value: formatInr(data.kpis.totalGstPaise),
              sub: `${data.settings.gstPercent}% tax share`,
            },
            {
              label: 'Online Now',
              value: `${data.kpis.onlineBoys} / ${data.kpis.onlineHosts}`,
              sub: 'Callers / Hosts',
            },
            {
              label: 'Calls Volume',
              value: String(data.kpis.totalCallsCount),
              sub: `${data.kpis.totalBillableMinutes} billable mins`,
            },
            {
              label: 'Active Calls',
              value: String(data.kpis.activeCallsCount),
              sub: `${data.kpis.verifiedHosts} verified hosts`,
            },
            {
              label: 'Pending Queue',
              value: String(pendingKycCount + openReportsCount + openAppealsCount + pendingPayoutsCount),
              sub: `${pendingKycCount} KYC · ${pendingPayoutsCount} payout`,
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
                    Active Calls & Emergency Kill-Switch
                  </h2>
                  {data.activeCalls.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">No live calls active right now.</p>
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
                            Force kill
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">Recent Call History</h2>
                    <span className="text-xs text-[#969eb5]">Latest {data.recentCalls.length} completed calls</span>
                  </div>
                  {data.recentCalls.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">No completed calls recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.08] text-[#969eb5]">
                            <th className="pb-2.5 pr-3 font-medium">Participants</th>
                            <th className="pb-2.5 pr-3 font-medium">Type</th>
                            <th className="pb-2.5 pr-3 font-medium">Duration</th>
                            <th className="pb-2.5 pr-3 font-medium">Coins</th>
                            <th className="pb-2.5 pr-3 font-medium">Host Earned</th>
                            <th className="pb-2.5 font-medium">Outcome</th>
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
                    Users Directory & Account Controls
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'online', label: 'Online' },
                        { id: 'hosts', label: 'Verified Hosts' },
                        { id: 'callers', label: 'Callers' },
                        { id: 'suspended', label: 'Suspended' },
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
                      placeholder="Search by nickname, @handle, or +91 phone..."
                      className="w-full rounded-xl bg-[#090b10] py-2 pl-10 pr-4 text-xs text-white ring-1 ring-white/10 outline-none focus:ring-[#6845d7]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#6845d7] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                  >
                    Search
                  </button>
                </form>

                <div className="space-y-2.5">
                  {directoryUsers.length === 0 && (
                    <p className="text-xs text-[#969eb5]">No matching accounts found.</p>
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
                                {u.gender === 'FEMALE' ? 'Host' : 'Caller'}
                              </span>
                              {u.is_online === 1 && (
                                <span className="rounded bg-[#2ee6b8]/15 px-2 py-0.5 text-[10px] font-semibold text-[#2ee6b8]">
                                  {u.is_busy === 1 ? 'In call' : 'Online'}
                                </span>
                              )}
                              {u.is_verified_host === 1 && (
                                <span className="rounded bg-[#6845d7]/25 px-2 py-0.5 text-[10px] font-semibold text-[#c4b5fd]">
                                  Verified
                                </span>
                              )}
                              {u.is_banned === 1 && (
                                <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                                  Suspended
                                </span>
                              )}
                            </div>
                            <p className="text-[#969eb5] tabular-nums">
                              Phone: {u.phone} · Coins: <strong className="text-[#f2b84b]">{u.coin_balance}c</strong> ·
                              Host Earnings:{' '}
                              <strong className="text-[#2ee6b8]">{formatInr(u.host_earnings_paise)}</strong> · Trust:{' '}
                              <strong className="text-white">{u.trust_score}/100</strong>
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
                                Apply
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
                                Force offline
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
                                {u.is_verified_host === 1 ? 'Revoke host' : 'Verify host'}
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
                                Reset trust
                              </button>
                            )}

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
                              {u.is_banned === 1 ? 'Unban' : 'Suspend'}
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
                  Female Host Verification Queue
                </h2>
                {data.kycQueue.length === 0 ? (
                  <p className="text-xs text-[#969eb5]">No KYC verification submissions yet.</p>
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
                          UPI: {k.upi_id} · PAN: {k.pan_number || 'Missing (20% TDS)'}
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
                            <p className="text-[11px] font-medium text-[#d4cfe6]">Voice verification clip</p>
                            {k.voice_sample_url &&
                            (k.voice_sample_url.startsWith('data:audio/') ||
                              (k.voice_sample_url.startsWith('https://') &&
                                !k.voice_sample_url.includes('example.invalid'))) ? (
                              <audio controls preload="none" src={k.voice_sample_url} className="h-8 w-full max-w-[260px]" />
                            ) : (
                              <p className="truncate text-[10px] text-[#969eb5]">
                                {k.voice_sample_url || 'No audio clip'}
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
                              placeholder="Optional reviewer note (shown in logs)"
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
                                Approve host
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
                                Reject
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
                    <h2 className="mb-4 text-sm font-semibold text-white">Safety Reports (24h SLA)</h2>
                    <div className="space-y-3 text-xs">
                      {data.reports.length === 0 && <p className="text-[#969eb5]">No safety reports logged.</p>}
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
                                Dismiss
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
                                Strike (-25)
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
                                Suspend user
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Banned-User Appeals */}
                  <section className="rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                    <h2 className="mb-4 text-sm font-semibold text-white">Suspension Appeals ({openAppealsCount} open)</h2>
                    <div className="space-y-3 text-xs">
                      {data.appeals.length === 0 && <p className="text-[#969eb5]">No user appeals submitted.</p>}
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
                                placeholder="Decision response note..."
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
                                  Approve & Unban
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
                                  Reject appeal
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
                  <h2 className="mb-3 text-sm font-semibold text-white">Account Deletion Requests</h2>
                  {data.deletionRequests.length === 0 ? (
                    <p className="text-xs text-[#969eb5]">No pending deletion requests.</p>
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
                                Mark processed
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
                                Dismiss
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
                      Host Payout Requests (UPI / RazorpayX)
                    </h2>
                    <span className="text-xs text-[#2ee6b8] tabular-nums">
                      Paid: {formatInr(data.kpis.totalPayoutsPaidPaise)}
                    </span>
                  </div>
                  <div className="space-y-3 text-xs">
                    {data.payouts.length === 0 && <p className="text-[#969eb5]">No payout requests yet.</p>}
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
                              placeholder="Optional UPI UTR / RazorpayX payout ID"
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
                                Mark paid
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
                                Reject & refund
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
                    <h2 className="text-sm font-semibold text-white">Recent Coin Recharges</h2>
                    <span className="text-xs text-[#969eb5]">Latest {data.recentOrders.length} orders</span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {data.recentOrders.length === 0 && <p className="text-[#969eb5]">No payment orders yet.</p>}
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
                    Active & Seasonal Coin Packs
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
                                {edit.isActive ? 'Active' : 'Hidden'}
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="col-span-2">
                              <label className="text-[#969eb5]">Title</label>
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
                            Save pack
                          </button>
                        </form>
                      );
                    })}
                  </div>
                </section>

                <section className="max-w-xl rounded-2xl border border-white/[0.08] bg-[#11141d] p-5">
                  <h2 className="mb-3 text-sm font-semibold text-white">Add New Coin Pack</h2>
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
                      Create coin pack
                    </button>
                  </form>
                </section>
              </div>
            )}

            {/* TAB 7: PRICING, COMMISSION & TAX SETTINGS */}
            {tab === 'settings' && (
              <section className="max-w-2xl rounded-2xl border border-white/[0.08] bg-[#11141d] p-6">
                <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
                  <Settings className="h-4 w-4 text-[#969eb5]" />
                  Platform Rates, Bonuses & Tax Rules
                </h2>
                <p className="mb-5 text-xs text-[#969eb5]">
                  Changes apply immediately to new calls, payouts, and GST calculations.
                </p>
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
                    <label className="text-[#969eb5]">Audio coins / min</label>
                    <input
                      type="number"
                      value={audioRate}
                      onChange={(e) => setAudioRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Video coins / min</label>
                    <input
                      type="number"
                      value={videoRate}
                      onChange={(e) => setVideoRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Gender filter fee (coins)</label>
                    <input
                      type="number"
                      value={genderFilterCoins}
                      onChange={(e) => setGenderFilterCoins(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Free vibe check (sec)</label>
                    <input
                      type="number"
                      value={vibeSec}
                      onChange={(e) => setVibeSec(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Signup welcome coins</label>
                    <input
                      type="number"
                      value={trialBonusCoins}
                      onChange={(e) => setTrialBonusCoins(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Host share (%)</label>
                    <input
                      type="number"
                      value={hostShare}
                      onChange={(e) => setHostShare(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Paise per coin</label>
                    <input
                      type="number"
                      value={coinToPaiseRate}
                      onChange={(e) => setCoinToPaiseRate(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">Min host payout (₹)</label>
                    <input
                      type="number"
                      value={minPayoutInr}
                      onChange={(e) => setMinPayoutInr(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <label className="text-[#969eb5]">GST (%)</label>
                    <input
                      type="number"
                      value={gstPercent}
                      onChange={(e) => setGstPercent(e.target.value)}
                      className="mt-1.5 w-full rounded-xl bg-[#090b10] px-3 py-2.5 tabular-nums ring-1 ring-white/15"
                    />
                  </div>
                  <button
                    type="submit"
                    className="sm:col-span-3 mt-2 rounded-xl bg-[#6845d7] py-2.5 font-semibold text-white transition hover:brightness-110"
                  >
                    Save platform settings
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
