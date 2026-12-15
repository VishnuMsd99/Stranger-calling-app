'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  BadgeCheck,
  Download,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { apiFetch, getApiUrl } from '@/lib/api';

interface AdminOverview {
  kpis: {
    totalUsers: number;
    onlineBoys: number;
    onlineHosts: number;
    activeCallsCount: number;
    totalRevenuePaise: number;
    totalGstPaise: number;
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
  kycQueue: Array<{
    id: string;
    nickname: string;
    public_handle: string;
    upi_id: string;
    pan_number: string | null;
    selfie_media_url: string;
    voice_sample_url: string;
    status: string;
  }>;
  reports: Array<{
    id: string;
    reporter_nickname: string;
    reported_nickname: string;
    reported_trust_score: number;
    reason: string;
    details: string;
    status: string;
  }>;
  appeals: Array<{
    id: string;
    nickname: string;
    public_handle: string;
    message: string;
    status: string;
  }>;
  payouts: Array<{
    id: string;
    nickname: string;
    public_handle: string;
    gross_paise: number;
    tds_paise: number;
    net_paise: number;
    upi_id: string;
    status: string;
  }>;
  settings: {
    audioCoinsPerMin: number;
    videoCoinsPerMin: number;
    genderFilterCoins: number;
    freeVibeCheckSeconds: number;
    trialBonusCoins: number;
    hostSharePercent: number;
    minPayoutPaise: number;
    gstPercent: number;
  };
}

type AdminTab = 'live' | 'kyc' | 'safety' | 'payouts' | 'settings';

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

export default function AdminDashboardPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [email, setEmail] = useState('admin@webtooliner.com');
  const [password, setPassword] = useState('');
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<AdminTab>('live');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [audioRate, setAudioRate] = useState('120');
  const [videoRate, setVideoRate] = useState('120');
  const [hostShare, setHostShare] = useState('45');
  const [vibeSec, setVibeSec] = useState('15');

  const loadOverview = useCallback(async (tok: string) => {
    const [res, meta] = await Promise.all([
      apiFetch<AdminOverview>('/api/admin/overview', {}, tok),
      apiFetch<{ appName?: string }>('/api/discovery/meta').catch(() => ({ appName: DEFAULT_APP_NAME })),
    ]);
    if (meta.appName) setAppName(meta.appName);
    setData(res);
    setAudioRate(String(res.settings.audioCoinsPerMin));
    setVideoRate(String(res.settings.videoCoinsPerMin));
    setHostShare(String(res.settings.hostSharePercent));
    setVibeSec(String(res.settings.freeVibeCheckSeconds));
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('app_admin_token');
    if (saved) {
      setAdminToken(saved);
      loadOverview(saved).catch(() => {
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

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('app_admin_token', res.token);
      setAdminToken(res.token);
      await loadOverview(res.token);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Login failed');
    }
  }

  function adminLogout() {
    localStorage.removeItem('app_admin_token');
    setAdminToken(null);
    setData(null);
  }

  async function runAction(fn: () => Promise<unknown>, msg: string) {
    if (!adminToken) return;
    await fn();
    setStatusMsg(msg);
    await loadOverview(adminToken);
  }

  async function downloadCsv() {
    if (!adminToken) return;
    const res = await fetch(`${getApiUrl()}/api/admin/finance/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finance-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!adminToken || !data) {
    return (
      <div className="min-h-screen bg-[#0c0e13] text-[#faf8ff]">
        <main className="animate-page-enter mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
        <div className="rounded-3xl border border-white/10 bg-[#13101b] p-8 shadow-2xl">
          <div className="flex items-center gap-2.5 text-[#2ee6b8]">
            <ShieldCheck className="h-5 w-5" />
            <h1 className="text-xl font-bold text-white">{appName} Operations Desk</h1>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#9d95b3]">
            Monitor active calls, review female host KYC, process UPI payouts, and enforce 24-hour safety moderation.
          </p>
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#9d95b3]">Admin email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-4 py-2.5 text-sm text-white ring-1 ring-white/15 focus:ring-[#ff5e3a]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9d95b3]">Password</label>
              <input
                type="password"
                required
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-4 py-2.5 text-sm text-white ring-1 ring-white/15 focus:ring-[#ff5e3a]"
              />
            </div>
            {statusMsg && <p className="text-xs text-red-400">{statusMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff5e3a] py-2.5 text-sm font-semibold text-white hover:bg-[#ff704f]"
            >
              Sign in to desk
            </button>
          </form>
          <Link href="/" className="mt-5 inline-block text-xs text-[#9d95b3] hover:text-white">
            Return to {appName}
          </Link>
        </div>
        </main>
      </div>
    );
  }

  const pendingKycCount = data.kycQueue.filter((k) => k.status === 'PENDING').length;
  const openReportsCount = data.reports.filter((r) => r.status === 'OPEN').length;
  const pendingPayoutsCount = data.payouts.filter((p) => p.status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-[#0c0e13] px-4 py-6 text-[#faf8ff] sm:px-8">
      <div className="animate-page-enter mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{appName} Control Desk</h1>
            <p className="text-xs text-[#9d95b3]">Live call safety, host verification, coin rates & GST/TDS ledger</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => loadOverview(adminToken)}
              className="flex items-center gap-1.5 rounded-xl bg-[#161922] px-3.5 py-2 text-xs font-medium ring-1 ring-white/10 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              onClick={downloadCsv}
              className="flex items-center gap-1.5 rounded-xl bg-[#2ee6b8]/15 px-3.5 py-2 text-xs font-semibold text-[#2ee6b8]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <Link
              href="/"
              className="rounded-xl bg-[#161922] px-3.5 py-2 text-xs text-[#9d95b3] ring-1 ring-white/10 hover:text-white"
            >
              Open app
            </Link>
            <button
              onClick={adminLogout}
              className="rounded-xl bg-[#161922] p-2 text-[#9d95b3] ring-1 ring-white/10 hover:text-white"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="rounded-xl border border-[#2ee6b8]/30 bg-[#2ee6b8]/10 px-4 py-2.5 text-xs font-medium text-[#2ee6b8]">
            {statusMsg}
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Total users', value: data.kpis.totalUsers },
            { label: 'Online callers', value: data.kpis.onlineBoys },
            { label: 'Online hosts', value: data.kpis.onlineHosts },
            { label: 'Active calls', value: data.kpis.activeCallsCount },
            { label: 'Revenue (incl. GST)', value: `₹${(data.kpis.totalRevenuePaise / 100).toFixed(0)}` },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-white/10 bg-[#14171f] p-4">
              <p className="text-xs text-[#9d95b3]">{k.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{k.value}</p>
            </div>
          ))}
        </section>

        {/* Clean Operational Tabs */}
        <nav className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {[
            { key: 'live', label: `Live calls (${data.activeCalls.length})` },
            { key: 'kyc', label: `Host KYC (${pendingKycCount})` },
            { key: 'safety', label: `Reports & Appeals (${openReportsCount})` },
            { key: 'payouts', label: `Payouts (${pendingPayoutsCount})` },
            { key: 'settings', label: 'Pricing & Commission' },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as AdminTab)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === t.key ? 'bg-[#ff5e3a] text-white' : 'bg-[#14171f] text-[#9d95b3] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Tab Content */}
        {tab === 'live' && (
          <section className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-[#ff5e3a]" />
              Active Calls & Emergency Kill-Switch
            </h2>
            {data.activeCalls.length === 0 ? (
              <p className="text-xs text-[#9d95b3]">No live calls active right now.</p>
            ) : (
              <div className="space-y-2.5">
                {data.activeCalls.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0c0e13] px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">
                        {c.caller_nickname} ({c.caller_handle})
                      </span>{' '}
                      →{' '}
                      <span className="font-semibold text-[#2ee6b8]">
                        {c.callee_nickname} ({c.callee_handle})
                      </span>
                      <p className="mt-0.5 text-[#9d95b3] tabular-nums">
                        {c.call_type} · {c.language.toUpperCase()} · {c.duration_seconds}s · {c.coins_charged} coins
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        runAction(
                          () => apiFetch(`/api/admin/calls/${c.id}/kill`, { method: 'POST' }, adminToken),
                          `Call ${c.id.slice(0, 8)} terminated`
                        )
                      }
                      className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 font-semibold text-white hover:bg-red-500"
                    >
                      <AlertOctagon className="h-3.5 w-3.5" />
                      Force kill
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'kyc' && (
          <section className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <BadgeCheck className="h-4 w-4 text-[#2ee6b8]" />
              Female Listener Verification Queue
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {data.kycQueue.map((k) => (
                <div key={k.id} className="rounded-xl bg-[#0c0e13] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      {k.nickname} ({k.public_handle})
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">{k.status}</span>
                  </div>
                  <p className="mt-1.5 text-[#9d95b3]">
                    UPI: {k.upi_id} · PAN: {k.pan_number || 'Missing (20% TDS)'}
                  </p>

                  {/* Uploaded Selfie Preview & Recorded Voice Sample Player */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#14171f] p-2.5 ring-1 ring-white/10">
                    {k.selfie_media_url && k.selfie_media_url.startsWith('data:image/') ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={k.selfie_media_url}
                        alt={`${k.nickname} selfie`}
                        className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[10px] text-[#9d95b3]">
                        URL photo
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] font-medium text-[#d4cfe6]">Voice verification clip</p>
                      {k.voice_sample_url &&
                      (k.voice_sample_url.startsWith('data:audio/') ||
                        (k.voice_sample_url.startsWith('https://') && !k.voice_sample_url.includes('example.invalid'))) ? (
                        <audio controls preload="none" src={k.voice_sample_url} className="h-8 w-full max-w-[260px]" />
                      ) : (
                        <p className="truncate text-[10px] text-[#9d95b3]">{k.voice_sample_url || 'No audio clip'}</p>
                      )}
                    </div>
                  </div>
                  {k.status === 'PENDING' && (
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() =>
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/kyc/${k.id}/decision`,
                                { method: 'POST', body: JSON.stringify({ decision: 'APPROVED' }) },
                                adminToken
                              ),
                            `Approved host ${k.nickname}`
                          )
                        }
                        className="rounded-lg bg-[#2ee6b8] px-3 py-1.5 font-semibold text-[#0a080f]"
                      >
                        Approve host
                      </button>
                      <button
                        onClick={() =>
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/kyc/${k.id}/decision`,
                                { method: 'POST', body: JSON.stringify({ decision: 'REJECTED' }) },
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
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'safety' && (
          <section className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
            <h2 className="mb-4 text-sm font-semibold">Safety Reports (24h SLA)</h2>
            <div className="space-y-3 text-xs">
              {data.reports.length === 0 && <p className="text-[#9d95b3]">No safety reports logged.</p>}
              {data.reports.map((r) => (
                <div key={r.id} className="rounded-xl bg-[#0c0e13] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {r.reported_nickname} (Trust {r.reported_trust_score})
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">{r.status}</span>
                  </div>
                  <p className="mt-1 text-[#9d95b3]">
                    {r.reason} {r.details ? `— ${r.details}` : ''}
                  </p>
                  {r.status === 'OPEN' && (
                    <div className="mt-3 flex gap-2">
                      <button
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
                        className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
                      >
                        Suspend user
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'payouts' && (
          <section className="rounded-2xl border border-white/10 bg-[#14171f] p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Wallet className="h-4 w-4 text-[#f2b84b]" />
              Host Payout Requests (RazorpayX / UPI)
            </h2>
            <div className="space-y-3 text-xs">
              {data.payouts.length === 0 && <p className="text-[#9d95b3]">No payout requests yet.</p>}
              {data.payouts.map((p) => (
                <div key={p.id} className="rounded-xl bg-[#0c0e13] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {p.nickname} → {p.upi_id}
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">{p.status}</span>
                  </div>
                  <p className="mt-1 text-[#9d95b3] tabular-nums">
                    Gross ₹{(p.gross_paise / 100).toFixed(0)} · TDS ₹{(p.tds_paise / 100).toFixed(0)} · Net ₹
                    {(p.net_paise / 100).toFixed(0)}
                  </p>
                  {p.status === 'PENDING' && (
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() =>
                          runAction(
                            () =>
                              apiFetch(
                                `/api/admin/payouts/${p.id}/process`,
                                { method: 'POST', body: JSON.stringify({ status: 'PAID' }) },
                                adminToken
                              ),
                            'Payout marked paid'
                          )
                        }
                        className="rounded-lg bg-[#f2b84b] px-3 py-1.5 font-semibold text-[#0a080f]"
                      >
                        Mark paid
                      </button>
                      <button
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
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'settings' && (
          <section className="max-w-xl rounded-2xl border border-white/10 bg-[#14171f] p-6">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Settings className="h-4 w-4 text-[#9d95b3]" />
              Pricing & Host Commission Settings
            </h2>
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
                          host_share_percent: hostShare,
                          free_vibe_check_seconds: vibeSec,
                        }),
                      },
                      adminToken
                    ),
                  'Platform rates saved'
                );
              }}
              className="grid grid-cols-2 gap-4 text-xs"
            >
              <div>
                <label className="text-[#9d95b3]">Audio coins / min</label>
                <input
                  value={audioRate}
                  onChange={(e) => setAudioRate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#0c0e13] px-3 py-2.5 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#9d95b3]">Video coins / min</label>
                <input
                  value={videoRate}
                  onChange={(e) => setVideoRate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#0c0e13] px-3 py-2.5 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#9d95b3]">Host share (%)</label>
                <input
                  value={hostShare}
                  onChange={(e) => setHostShare(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#0c0e13] px-3 py-2.5 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#9d95b3]">Free vibe check (sec)</label>
                <input
                  value={vibeSec}
                  onChange={(e) => setVibeSec(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#0c0e13] px-3 py-2.5 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="col-span-2 mt-2 rounded-xl bg-[#ff5e3a] py-2.5 font-semibold text-white hover:bg-[#ff704f]"
              >
                Save pricing rules
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
