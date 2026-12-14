'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  BadgeCheck,
  Download,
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

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

export default function AdminDashboardPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [email, setEmail] = useState('admin@webtooliner.com');
  const [password, setPassword] = useState('');
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [audioRate, setAudioRate] = useState('10');
  const [videoRate, setVideoRate] = useState('40');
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
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[#111318] px-6">
        <div className="rounded-2xl border border-white/10 bg-[#181b22] p-8">
          <div className="flex items-center gap-2 text-[#2dd4bf]">
            <ShieldCheck className="h-5 w-5" />
            <h1 className="text-xl font-bold text-white">{appName} Operations Desk</h1>
          </div>
          <p className="mt-2 text-xs text-[#a8a1ba]">
            Monitor active calls, approve female host KYC, process payouts, and enforce 24h UGC safety.
          </p>
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-[#0f1116] px-4 py-2.5 text-sm ring-1 ring-white/15"
            />
            <input
              type="password"
              required
              placeholder="Admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-[#0f1116] px-4 py-2.5 text-sm ring-1 ring-white/15"
            />
            {statusMsg && <p className="text-xs text-red-400">{statusMsg}</p>}
            <button type="submit" className="w-full rounded-xl bg-[#ff6b4a] py-2.5 text-sm font-semibold text-white">
              Sign In to Admin
            </button>
          </form>
          <Link href="/" className="mt-4 inline-block text-xs text-[#a8a1ba] hover:text-white">
            Return to Web App
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#111318] px-4 py-6 text-[#f7f5fa] sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-xl font-bold">{appName} Admin Control Desk</h1>
            <p className="text-xs text-[#a8a1ba]">Live moderation, host KYC, coin pricing & GST/TDS ledger</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => loadOverview(adminToken)}
              className="flex items-center gap-1.5 rounded-xl bg-[#1c2029] px-3 py-2 text-xs font-medium hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              onClick={downloadCsv}
              className="flex items-center gap-1.5 rounded-xl bg-[#2dd4bf]/15 px-3 py-2 text-xs font-semibold text-[#2dd4bf]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Finance CSV
            </button>
            <Link href="/" className="rounded-xl bg-[#1c2029] px-3 py-2 text-xs text-[#a8a1ba] hover:text-white">
              Consumer App
            </Link>
          </div>
        </header>

        {statusMsg && (
          <div className="rounded-xl border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-4 py-2.5 text-xs text-[#2dd4bf]">
            {statusMsg}
          </div>
        )}

        {/* KPI Grid */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Total Users', value: data.kpis.totalUsers },
            { label: 'Online Boys', value: data.kpis.onlineBoys },
            { label: 'Online Hosts', value: data.kpis.onlineHosts },
            { label: 'Active Calls', value: data.kpis.activeCallsCount },
            {
              label: 'Gross Revenue (Incl. GST)',
              value: `₹${(data.kpis.totalRevenuePaise / 100).toFixed(0)}`,
            },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-white/10 bg-[#181b22] p-4">
              <p className="text-xs text-[#a8a1ba]">{k.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{k.value}</p>
            </div>
          ))}
        </section>

        {/* Active Calls + Kill Switch */}
        <section className="rounded-2xl border border-white/10 bg-[#181b22] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Activity className="h-4 w-4 text-[#ff6b4a]" />
            Active Calls Monitor & Kill-Switch
          </h2>
          {data.activeCalls.length === 0 ? (
            <p className="text-xs text-[#a8a1ba]">No live calls at this moment.</p>
          ) : (
            <div className="space-y-2">
              {data.activeCalls.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#111318] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">
                      {c.caller_nickname} ({c.caller_handle})
                    </span>{' '}
                    →{' '}
                    <span className="font-semibold text-[#2dd4bf]">
                      {c.callee_nickname} ({c.callee_handle})
                    </span>
                    <p className="text-[#a8a1ba]">
                      {c.call_type} • {c.language.toUpperCase()} • {c.duration_seconds}s • {c.coins_charged} coins
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      runAction(
                        () => apiFetch(`/api/admin/calls/${c.id}/kill`, { method: 'POST' }, adminToken),
                        `Call ${c.id.slice(0, 8)} force-terminated`
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-500"
                  >
                    <AlertOctagon className="h-3.5 w-3.5" />
                    Force Kill Call
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Two-column Ops Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Female KYC Verification Queue */}
          <section className="rounded-2xl border border-white/10 bg-[#181b22] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <BadgeCheck className="h-4 w-4 text-[#2dd4bf]" />
              Female Host KYC Queue
            </h2>
            <div className="space-y-3 text-xs">
              {data.kycQueue.map((k) => (
                <div key={k.id} className="rounded-xl bg-[#111318] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {k.nickname} ({k.public_handle})
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{k.status}</span>
                  </div>
                  <p className="mt-1 text-[#a8a1ba]">
                    UPI: {k.upi_id} • PAN: {k.pan_number || 'Not provided (20% TDS)'}
                  </p>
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
                        className="rounded-lg bg-[#2dd4bf] px-3 py-1.5 font-semibold text-[#0f0d15]"
                      >
                        Approve Host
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
                        className="rounded-lg bg-red-600/20 px-3 py-1.5 font-semibold text-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Payout Requests */}
          <section className="rounded-2xl border border-white/10 bg-[#181b22] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Wallet className="h-4 w-4 text-[#f5b731]" />
              Host Payout Requests (RazorpayX / UPI)
            </h2>
            <div className="space-y-3 text-xs">
              {data.payouts.length === 0 && <p className="text-[#a8a1ba]">No payout requests yet.</p>}
              {data.payouts.map((p) => (
                <div key={p.id} className="rounded-xl bg-[#111318] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {p.nickname} → {p.upi_id}
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{p.status}</span>
                  </div>
                  <p className="mt-1 text-[#a8a1ba] tabular-nums">
                    Gross ₹{(p.gross_paise / 100).toFixed(0)} | TDS ₹{(p.tds_paise / 100).toFixed(0)} | Net ₹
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
                        className="rounded-lg bg-[#f5b731] px-3 py-1.5 font-semibold text-[#0f0d15]"
                      >
                        Mark Paid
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
                            'Payout rejected & refunded to host wallet'
                          )
                        }
                        className="rounded-lg bg-red-600/20 px-3 py-1.5 font-semibold text-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* UGC Reports & Appeals */}
          <section className="rounded-2xl border border-white/10 bg-[#181b22] p-5">
            <h2 className="mb-3 text-sm font-semibold">Safety Reports (24h SLA)</h2>
            <div className="space-y-3 text-xs">
              {data.reports.length === 0 && <p className="text-[#a8a1ba]">No safety reports.</p>}
              {data.reports.map((r) => (
                <div key={r.id} className="rounded-xl bg-[#111318] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {r.reported_nickname} (Trust {r.reported_trust_score})
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{r.status}</span>
                  </div>
                  <p className="mt-1 text-[#a8a1ba]">
                    Reason: {r.reason} {r.details ? `— ${r.details}` : ''}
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
                            'Deducted 25 trust score'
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
                            'User banned'
                          )
                        }
                        className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
                      >
                        Ban User
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Dynamic Pricing & Commission Controls */}
          <section className="rounded-2xl border border-white/10 bg-[#181b22] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Settings className="h-4 w-4 text-[#a8a1ba]" />
              Dynamic Pricing & Commission Rules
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
                  'Platform rates updated!'
                );
              }}
              className="grid grid-cols-2 gap-3 text-xs"
            >
              <div>
                <label className="text-[#a8a1ba]">Audio Coins / min</label>
                <input
                  value={audioRate}
                  onChange={(e) => setAudioRate(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#111318] px-3 py-2 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#a8a1ba]">Video Coins / min</label>
                <input
                  value={videoRate}
                  onChange={(e) => setVideoRate(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#111318] px-3 py-2 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#a8a1ba]">Host Revenue Share (%)</label>
                <input
                  value={hostShare}
                  onChange={(e) => setHostShare(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#111318] px-3 py-2 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[#a8a1ba]">Free Vibe Check (sec)</label>
                <input
                  value={vibeSec}
                  onChange={(e) => setVibeSec(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#111318] px-3 py-2 ring-1 ring-white/15 tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="col-span-2 mt-2 rounded-xl bg-[#ff6b4a] py-2.5 font-semibold text-white"
              >
                Save Pricing Rules
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
