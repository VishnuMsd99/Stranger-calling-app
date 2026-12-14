'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Coins,
  Globe,
  Headphones,
  LogOut,
  Phone,
  PhoneCall,
  PhoneIncoming,
  Radio,
  Shield,
  Sparkles,
  Trash2,
  User,
  Video,
  Volume2,
  Wallet,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import ActiveCallStage from '@/components/ActiveCallStage';
import { ActiveCallSession, apiFetch, getApiUrl, PublicProfile, SelfProfile } from '@/lib/api';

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
}

interface WalletSummary {
  coinBalance: number;
  hostEarningsPaise: number;
  minPayoutPaise: number;
  transactions: Array<{ id: string; tx_type: string; amount: number; description: string; created_at: string; ledger_type: string }>;
  payouts: Array<{ id: string; gross_paise: number; tds_paise: number; net_paise: number; status: string; upi_id: string; created_at: string }>;
}

type TabKey = 'discover' | 'wallet' | 'profile';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';

export default function HomePage() {
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<SelfProfile | null>(null);
  const [tab, setTab] = useState<TabKey>('discover');
  const [toast, setToast] = useState<string | null>(null);

  // Auth / Onboarding state
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [confirm18Plus, setConfirm18Plus] = useState(true);

  // Discovery state
  const [languages, setLanguages] = useState<LanguageMeta[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [rates, setRates] = useState({ audioCoinsPerMin: 10, videoCoinsPerMin: 40, genderFilterCoins: 5, freeVibeCheckSeconds: 15 });
  const [selectedLang, setSelectedLang] = useState('ml');
  const [selectedMood, setSelectedMood] = useState('Chill Talk');
  const [rouletteCallType, setRouletteCallType] = useState<'AUDIO' | 'VIDEO'>('AUDIO');
  const [preferredGender, setPreferredGender] = useState<'ANY' | 'FEMALE'>('FEMALE');
  const [searchingRoulette, setSearchingRoulette] = useState(false);
  const [hosts, setHosts] = useState<PublicProfile[]>([]);

  // Wallet & KYC state
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(null);
  const [kycSelfieUrl, setKycSelfieUrl] = useState('https://example.invalid/selfie-liveness.jpg');
  const [kycVoiceUrl, setKycVoiceUrl] = useState('https://example.invalid/voice-intro.webm');
  const [kycUpiId, setKycUpiId] = useState('');
  const [kycPan, setKycPan] = useState('');
  const [withdrawRupees, setWithdrawRupees] = useState('500');

  // Active call & incoming call state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<ActiveCallSession | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  }, []);

  const refreshProfileAndData = useCallback(async (authToken: string) => {
    const [meRes, metaRes, hostsRes, packsRes, walletRes] = await Promise.all([
      apiFetch<{ user: SelfProfile }>('/api/auth/me', {}, authToken),
      apiFetch<{ appName?: string; languages: LanguageMeta[]; moods: string[]; rates: typeof rates }>('/api/discovery/meta'),
      apiFetch<{ hosts: PublicProfile[] }>('/api/discovery/hosts', {}, authToken),
      apiFetch<{ packs: CoinPack[] }>('/api/wallet/packs'),
      apiFetch<WalletSummary>('/api/wallet/summary', {}, authToken),
    ]);
    setMe(meRes.user);
    if (metaRes.appName) setAppName(metaRes.appName);
    setLanguages(metaRes.languages);
    setMoods(metaRes.moods);
    setRates(metaRes.rates);
    setHosts(hostsRes.hosts);
    setPacks(packsRes.packs);
    setWalletSummary(walletRes);
  }, []);

  // Load saved session
  useEffect(() => {
    const saved = localStorage.getItem('app_auth_token');
    if (saved) {
      setToken(saved);
      refreshProfileAndData(saved).catch(() => {
        localStorage.removeItem('app_auth_token');
        setToken(null);
      });
    } else {
      apiFetch<{ appName?: string; languages: LanguageMeta[]; moods: string[]; rates: typeof rates }>('/api/discovery/meta')
        .then((m) => {
          if (m.appName) setAppName(m.appName);
          setLanguages(m.languages);
          setMoods(m.moods);
          setRates(m.rates);
        })
        .catch(() => undefined);
    }
  }, [refreshProfileAndData]);

  // Connect Socket.IO once authenticated
  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketState(null);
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
      setIncomingCall({ ...payload, isInitiator: false });
    });

    s.on('roulette:matched', (payload: Omit<ActiveCallSession, 'isInitiator'>) => {
      setSearchingRoulette(false);
      setActiveCall({ ...payload, isInitiator: false });
    });

    return () => {
      setSocketConnected(false);
      s.disconnect();
    };
  }, [token]);

  // Fallback polling for incoming/matched calls every 4s while idle
  useEffect(() => {
    if (!token || activeCall || incomingCall) return;
    const poller = setInterval(async () => {
      try {
        const res = await apiFetch<{ call: ActiveCallSession | null }>('/api/calls/incoming', {}, token);
        if (res.call && !res.call.isInitiator) {
          setSearchingRoulette(false);
          setIncomingCall(res.call);
        }
      } catch {
        // ignore transient poll error
      }
    }, 4000);
    return () => clearInterval(poller);
  }, [token, activeCall, incomingCall]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ phone: string; devOtp?: string }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpSent(true);
      setDevOtpHint(res.devOtp ?? null);
      if (res.devOtp) setOtpCode(res.devOtp);
      notify(res.devOtp ? `Dev OTP: ${res.devOtp}` : 'OTP sent to your mobile');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to send OTP');
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string; user: SelfProfile }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          code: otpCode,
          nickname: nickname || undefined,
          gender,
          languages: [selectedLang, 'en'],
          acceptTerms,
          confirm18Plus,
        }),
      });
      localStorage.setItem('app_auth_token', res.token);
      setToken(res.token);
      await refreshProfileAndData(res.token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Verification failed');
    }
  }

  async function quickDemoLogin(userId: string) {
    try {
      const res = await apiFetch<{ token: string; user: SelfProfile }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      localStorage.setItem('app_auth_token', res.token);
      setToken(res.token);
      await refreshProfileAndData(res.token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Demo login failed');
    }
  }

  function logout() {
    localStorage.removeItem('app_auth_token');
    setToken(null);
    setMe(null);
    setActiveCall(null);
  }

  async function startDirectCall(hostId: string, callType: 'AUDIO' | 'VIDEO') {
    if (!token) return;
    try {
      const res = await apiFetch<Omit<ActiveCallSession, 'isInitiator'>>(
        '/api/calls/start',
        {
          method: 'POST',
          body: JSON.stringify({ targetUserId: hostId, callType, language: selectedLang }),
        },
        token
      );
      setActiveCall({ ...res, isInitiator: true });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to connect call');
    }
  }

  async function toggleRoulette() {
    if (!token) return;
    if (searchingRoulette) {
      await apiFetch('/api/calls/roulette/leave', { method: 'POST' }, token).catch(() => undefined);
      setSearchingRoulette(false);
      return;
    }
    try {
      setSearchingRoulette(true);
      const res = await apiFetch<
        { matched: false; queueSize: number } | ({ matched: true } & Omit<ActiveCallSession, 'isInitiator'>)
      >(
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
        setActiveCall({
          callId: res.callId,
          roomName: res.roomName,
          callType: res.callType,
          peer: res.peer,
          media: res.media,
          freeVibeCheckSeconds: res.freeVibeCheckSeconds,
          isInitiator: true,
        });
      }
    } catch (err) {
      setSearchingRoulette(false);
      notify(err instanceof Error ? err.message : 'Could not join roulette');
    }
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
          name: `${appName} Coins`,
          description: `${pack.title} (${order.coinsToCredit} coins)`,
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
            notify(`Added ${verified.coinsAdded} coins!`);
            await refreshProfileAndData(token);
          },
        });
        rzp.open();
        return;
      }

      // Dev Test Checkout Simulator (when RAZORPAY_KEY_ID is not set locally)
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
      notify(`Test Checkout: +${verified.coinsAdded} coins credited!`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Checkout failed');
    }
  }

  async function handleSubmitKyc(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    try {
      await apiFetch(
        '/api/auth/host-kyc',
        {
          method: 'POST',
          body: JSON.stringify({
            selfieMediaUrl: kycSelfieUrl,
            voiceSampleUrl: kycVoiceUrl,
            upiId: kycUpiId,
            panNumber: kycPan || undefined,
          }),
        },
        token
      );
      notify('KYC submitted! Approve it in /admin to unlock earnings.');
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'KYC submission failed');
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
      notify(`Payout requested! Net ₹${(res.netPaise / 100).toFixed(0)} (TDS ${res.tdsRatePercent}%)`);
      await refreshProfileAndData(token);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Withdrawal failed');
    }
  }

  function playDemoVoiceIntro(hostName: string) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(
        `Hi, I am ${hostName} on ${appName}. Looking forward to a fun, respectful chat with you.`
      );
      utter.rate = 0.98;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    }
    notify(`Playing 10s voice intro for ${hostName}`);
  }

  async function handleDeleteOwnAccount() {
    if (!token || !confirm(`Permanently delete your ${appName} account and profile?`)) return;
    await apiFetch('/api/auth/account', { method: 'DELETE' }, token);
    logout();
    notify('Your account has been deleted.');
  }

  if (activeCall && me && token) {
    return (
      <ActiveCallStage
        session={activeCall}
        me={me}
        token={token}
        socket={socketState}
        onBalanceChange={(coins) => setMe((prev) => (prev ? { ...prev, coinBalance: coins } : prev))}
        onCallEnded={(reason) => {
          setActiveCall(null);
          if (reason === 'INSUFFICIENT_COINS') notify('Call ended: coin balance reached 0');
          else if (reason === 'ADMIN_KILL_SWITCH') notify('Call terminated by safety moderation');
          else if (reason === 'SAFETY_REPORT') notify('User reported & blocked');
          if (token) refreshProfileAndData(token).catch(() => undefined);
        }}
      />
    );
  }

  if (!token || !me) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#191624] px-3.5 py-1.5 text-xs font-medium text-[#2dd4bf] ring-1 ring-white/10">
            <Shield className="h-3.5 w-3.5" />
            18+ Anonymous Voice & Video Discovery
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
            Talk freely with strangers in Malayalam & Indian languages.
          </h1>
          <p className="mt-2 text-sm text-[#a8a1ba]">
            Your phone number and real name stay completely hidden. Start with a 15-second free Vibe Check.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#191624] p-6 shadow-xl">
          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#a8a1ba]">Mobile Number (Private)</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl bg-[#0f0d15] px-4 py-3 text-sm outline-none ring-1 ring-white/15 focus:ring-[#ff6b4a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#a8a1ba]">Nickname</label>
                  <input
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g. KochiOwl"
                    className="mt-1.5 w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-sm outline-none ring-1 ring-white/15 focus:ring-[#ff6b4a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#a8a1ba]">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
                    className="mt-1.5 w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-sm outline-none ring-1 ring-white/15"
                  >
                    <option value="MALE">Male (Caller)</option>
                    <option value="FEMALE">Female (Free + Earn)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs text-[#a8a1ba]">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={confirm18Plus}
                    onChange={(e) => setConfirm18Plus(e.target.checked)}
                    className="mt-0.5 accent-[#ff6b4a]"
                  />
                  <span>I confirm I am 18 years or older.</span>
                </label>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 accent-[#ff6b4a]"
                  />
                  <span>I accept the Terms of Use and Zero-Nudity Community Guidelines.</span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#ff6b4a] py-3 text-sm font-semibold text-white hover:bg-[#ff5733]"
              >
                Send OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-[#a8a1ba]">
                Enter OTP sent to <span className="text-white">{phone}</span>
                {devOtpHint && <span className="ml-2 text-[#2dd4bf]">(Dev OTP: {devOtpHint})</span>}
              </p>
              <input
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl bg-[#0f0d15] px-4 py-3 text-center text-lg tracking-widest outline-none ring-1 ring-white/15 focus:ring-[#ff6b4a]"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#ff6b4a] py-3 text-sm font-semibold text-white hover:bg-[#ff5733]"
              >
                Verify & Enter {appName}
              </button>
            </form>
          )}

          {/* Quick Local Testing Personas */}
          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="text-xs font-medium text-[#a8a1ba]">Quick Test Logins (2-tab browser call test)</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickDemoLogin('user-caller-1')}
                className="rounded-xl bg-[#241f33] px-3 py-2 text-xs font-medium text-white hover:bg-white/15"
              >
                Arjun_99 (Male, 120c)
              </button>
              <button
                type="button"
                onClick={() => quickDemoLogin('user-host-ml-1')}
                className="rounded-xl bg-[#241f33] px-3 py-2 text-xs font-medium text-[#2dd4bf] hover:bg-white/15"
              >
                Nila_M (Verified ML)
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between text-xs text-[#a8a1ba]">
          <Link href="/delete-account" className="hover:text-white">
            Account Deletion URL
          </Link>
          <Link href="/admin" className="hover:text-white">
            Admin Dashboard
          </Link>
        </div>

        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0f0d15] shadow-lg">
            {toast}
          </div>
        )}
      </main>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col pb-24">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0f0d15]/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff6b4a] font-bold text-white">
            {appName.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <span>{me.nickname}</span>
              {me.isVerifiedHost && <BadgeCheck className="h-4 w-4 text-[#2dd4bf]" />}
            </div>
            <p className="text-[11px] text-[#a8a1ba]">ID: {me.publicHandle} • Trust {me.trustScore}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ${
              socketConnected ? 'bg-[#2dd4bf]/15 text-[#2dd4bf]' : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${socketConnected ? 'bg-[#2dd4bf]' : 'bg-amber-400'}`} />
            {socketConnected ? 'Live' : 'Sync'}
          </span>
          {me.gender === 'MALE' ? (
            <button
              onClick={() => setTab('wallet')}
              className="flex items-center gap-1.5 rounded-full bg-[#f5b731]/15 px-3 py-1.5 text-xs font-semibold text-[#f5b731] tabular-nums"
            >
              <Coins className="h-3.5 w-3.5" />
              {me.coinBalance} coins
            </button>
          ) : (
            <button
              onClick={() => setTab('wallet')}
              className="flex items-center gap-1.5 rounded-full bg-[#2dd4bf]/15 px-3 py-1.5 text-xs font-semibold text-[#2dd4bf] tabular-nums"
            >
              <Wallet className="h-3.5 w-3.5" />
              ₹{(me.hostEarningsPaise / 100).toFixed(0)} earned
            </button>
          )}
          <Link href="/admin" className="rounded-full bg-[#191624] px-3 py-1.5 text-xs text-[#a8a1ba] hover:text-white">
            Admin
          </Link>
        </div>
      </header>

      {/* Incoming Call Banner */}
      {incomingCall && (
        <div className="mx-4 mt-4 flex items-center justify-between rounded-2xl border border-[#2dd4bf]/40 bg-[#191624] p-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-[#2dd4bf]/20 text-[#2dd4bf]">
              <PhoneIncoming className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                Incoming {incomingCall.callType} Call from {incomingCall.peer.nickname}
              </p>
              <p className="text-xs text-[#a8a1ba]">15s free Vibe Check • Anonymous mode</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                socketRef.current?.emit('call:reject', {
                  callId: incomingCall.callId,
                  callerId: incomingCall.peer.id,
                });
                setIncomingCall(null);
              }}
              className="rounded-xl bg-red-600/20 px-3 py-2 text-xs font-semibold text-red-300"
            >
              Decline
            </button>
            <button
              onClick={() => {
                socketRef.current?.emit('call:accept', {
                  callId: incomingCall.callId,
                  callerId: incomingCall.peer.id,
                });
                setActiveCall(incomingCall);
                setIncomingCall(null);
              }}
              className="rounded-xl bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#0f0d15]"
            >
              Answer
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: DISCOVER */}
      {tab === 'discover' && (
        <main className="space-y-6 px-4 pt-5">
          {/* Instant Stranger Roulette Hero */}
          <section className="rounded-3xl border border-white/10 bg-[#191624] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Radio className="h-4 w-4 text-[#ff6b4a]" />
                Instant Stranger Roulette
              </div>
              <span className="text-xs text-[#2dd4bf]">{rates.freeVibeCheckSeconds}s free Vibe Check</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => setRouletteCallType('AUDIO')}
                className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold transition ${
                  rouletteCallType === 'AUDIO'
                    ? 'bg-[#ff6b4a] text-white'
                    : 'bg-[#241f33] text-[#a8a1ba] hover:text-white'
                }`}
              >
                <Phone className="h-4 w-4" />
                Audio ({me.gender === 'FEMALE' ? 'Free' : `${rates.audioCoinsPerMin}c/min`})
              </button>
              <button
                onClick={() => setRouletteCallType('VIDEO')}
                className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold transition ${
                  rouletteCallType === 'VIDEO'
                    ? 'bg-[#ff6b4a] text-white'
                    : 'bg-[#241f33] text-[#a8a1ba] hover:text-white'
                }`}
              >
                <Video className="h-4 w-4" />
                Video ({me.gender === 'FEMALE' ? 'Free' : `${rates.videoCoinsPerMin}c/min`})
              </button>
            </div>

            {/* Language Selector */}
            <div className="mt-4">
              <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#a8a1ba]">
                <Globe className="h-3.5 w-3.5" />
                Select Language Pool
              </label>
              <div className="flex flex-wrap gap-1.5">
                {languages.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setSelectedLang(l.code)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      selectedLang === l.code
                        ? 'bg-white text-[#0f0d15]'
                        : 'bg-[#241f33] text-[#a8a1ba] hover:text-white'
                    }`}
                  >
                    {l.native} ({l.label})
                  </button>
                ))}
              </div>
            </div>

            {/* Mood & Gender Filter */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#a8a1ba]">Conversation Mood</label>
                <select
                  value={selectedMood}
                  onChange={(e) => setSelectedMood(e.target.value)}
                  className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs outline-none ring-1 ring-white/15"
                >
                  {moods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
              {me.gender === 'MALE' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#a8a1ba]">Match Preference</label>
                  <select
                    value={preferredGender}
                    onChange={(e) => setPreferredGender(e.target.value as 'ANY' | 'FEMALE')}
                    className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs outline-none ring-1 ring-white/15"
                  >
                    <option value="FEMALE">Verified Girls (+{rates.genderFilterCoins}c)</option>
                    <option value="ANY">Any Stranger (No filter fee)</option>
                  </select>
                </div>
              )}
            </div>

            <button
              onClick={toggleRoulette}
              className={`mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold transition ${
                searchingRoulette
                  ? 'bg-amber-500 text-black'
                  : 'bg-gradient-to-r from-[#ff6b4a] to-[#ff8559] text-white hover:opacity-95'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {searchingRoulette ? 'Searching match... Tap to cancel' : 'Find Stranger Now'}
            </button>
          </section>

          {/* Verified Listeners / Hosts Directory */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Headphones className="h-4 w-4 text-[#2dd4bf]" />
                Verified Listeners
              </h2>
              <span className="text-xs text-[#a8a1ba]">{hosts.length} listeners</span>
            </div>

            <div className="space-y-3">
              {hosts.map((host) => (
                <div
                  key={host.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#191624] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          host.isBusy ? 'bg-amber-400' : host.isOnline ? 'bg-[#2dd4bf]' : 'bg-zinc-600'
                        }`}
                      />
                      <span className="font-semibold text-white">{host.nickname}</span>
                      <BadgeCheck className="h-4 w-4 text-[#2dd4bf]" />
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-[#a8a1ba]">
                        {host.languages.join(' · ').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-[#a8a1ba]">{host.bio || 'Ready for a friendly chat'}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {host.moods.map((m) => (
                        <span key={m} className="rounded-full bg-[#241f33] px-2.5 py-0.5 text-[11px] text-[#d4cee3]">
                          {m}
                        </span>
                      ))}
                      <button
                        onClick={() => playDemoVoiceIntro(host.nickname)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#2dd4bf]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#2dd4bf]"
                      >
                        <Volume2 className="h-3 w-3" />
                        10s Voice Intro
                      </button>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      disabled={host.isBusy}
                      onClick={() => startDirectCall(host.id, 'AUDIO')}
                      className="flex items-center gap-1.5 rounded-xl bg-[#241f33] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#ff6b4a] disabled:opacity-40"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Audio
                    </button>
                    <button
                      disabled={host.isBusy}
                      onClick={() => startDirectCall(host.id, 'VIDEO')}
                      className="flex items-center gap-1.5 rounded-xl bg-[#ff6b4a] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#ff5733] disabled:opacity-40"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      {/* TAB 2: COINS / HOST EARNINGS */}
      {tab === 'wallet' && (
        <main className="space-y-6 px-4 pt-5">
          {me.gender === 'MALE' ? (
            <>
              <section className="rounded-3xl border border-[#f5b731]/25 bg-[#191624] p-5">
                <p className="text-xs text-[#a8a1ba]">Your Coin Balance (Non-transferable utility tokens)</p>
                <p className="mt-1 text-3xl font-bold text-[#f5b731] tabular-nums">{me.coinBalance} Coins</p>
                <p className="mt-1 text-xs text-[#a8a1ba]">
                  Audio: {rates.audioCoinsPerMin}c/min • Video: {rates.videoCoinsPerMin}c/min • Synced across Web & Mobile App
                </p>
              </section>

              <section>
                <h2 className="mb-3 text-base font-semibold">Web Coin Recharge (Razorpay)</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {packs.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#191624] p-4"
                    >
                      <div>
                        <p className="text-sm font-semibold">{p.title}</p>
                        <p className="text-xs text-[#f5b731] tabular-nums">
                          {p.coins} + {p.bonusCoins} bonus = {p.totalCoins} coins
                        </p>
                      </div>
                      <button
                        onClick={() => handleBuyPack(p)}
                        className="rounded-xl bg-[#f5b731] px-4 py-2 text-xs font-bold text-[#0f0d15] hover:opacity-90 tabular-nums"
                      >
                        ₹{p.priceInr}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="rounded-3xl border border-[#2dd4bf]/25 bg-[#191624] p-5">
                <p className="text-xs text-[#a8a1ba]">Listener Service Earnings</p>
                <p className="mt-1 text-3xl font-bold text-[#2dd4bf] tabular-nums">
                  ₹{(me.hostEarningsPaise / 100).toFixed(2)}
                </p>
                <p className="mt-1 text-xs text-[#a8a1ba]">
                  KYC Status: <span className="font-semibold text-white">{me.kycStatus}</span> • Minimum payout ₹
                  {((walletSummary?.minPayoutPaise ?? 50000) / 100).toFixed(0)}
                </p>
              </section>

              {me.kycStatus !== 'APPROVED' ? (
                <form onSubmit={handleSubmitKyc} className="space-y-3 rounded-2xl border border-white/10 bg-[#191624] p-5">
                  <h2 className="text-sm font-semibold">Submit Host Verification (KYC)</h2>
                  <p className="text-xs text-[#a8a1ba]">
                    Required to prevent fake profiles and enable UPI payouts.
                  </p>
                  <input
                    required
                    value={kycSelfieUrl}
                    onChange={(e) => setKycSelfieUrl(e.target.value)}
                    placeholder="Selfie Verification Media URL"
                    className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    required
                    value={kycVoiceUrl}
                    onChange={(e) => setKycVoiceUrl(e.target.value)}
                    placeholder="5-sec Voice Sample URL"
                    className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    required
                    value={kycUpiId}
                    onChange={(e) => setKycUpiId(e.target.value)}
                    placeholder="Your UPI ID (e.g. name@okicici)"
                    className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    value={kycPan}
                    onChange={(e) => setKycPan(e.target.value)}
                    placeholder="PAN Number (avoids 20% Sec 206AA TDS)"
                    className="w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#2dd4bf] py-2.5 text-xs font-bold text-[#0f0d15]"
                  >
                    Submit for Verification
                  </button>
                </form>
              ) : (
                <form onSubmit={handleWithdraw} className="space-y-3 rounded-2xl border border-white/10 bg-[#191624] p-5">
                  <h2 className="text-sm font-semibold">Withdraw Earnings via RazorpayX / UPI</h2>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={500}
                      value={withdrawRupees}
                      onChange={(e) => setWithdrawRupees(e.target.value)}
                      className="flex-1 rounded-xl bg-[#0f0d15] px-3 py-2.5 text-sm ring-1 ring-white/15 tabular-nums"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#2dd4bf] px-5 py-2.5 text-xs font-bold text-[#0f0d15]"
                    >
                      Request Payout
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {/* Wallet Ledger */}
          <section className="rounded-2xl border border-white/10 bg-[#191624] p-4">
            <h3 className="mb-3 text-sm font-semibold">Recent Ledger</h3>
            <div className="space-y-2 text-xs">
              {walletSummary?.transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between border-b border-white/5 pb-2">
                  <div>
                    <p className="font-medium text-white">{t.description}</p>
                    <p className="text-[11px] text-[#a8a1ba]">{t.tx_type}</p>
                  </div>
                  <span className={`font-semibold tabular-nums ${t.amount >= 0 ? 'text-[#2dd4bf]' : 'text-[#ff6b4a]'}`}>
                    {t.ledger_type === 'HOST_EARNING'
                      ? `${t.amount >= 0 ? '+' : ''}₹${(t.amount / 100).toFixed(2)}`
                      : `${t.amount >= 0 ? '+' : ''}${t.amount}c`}
                  </span>
                </div>
              ))}
              {(!walletSummary || walletSummary.transactions.length === 0) && (
                <p className="text-[#a8a1ba]">No transactions yet.</p>
              )}
            </div>
          </section>
        </main>
      )}

      {/* TAB 3: PROFILE & SAFETY */}
      {tab === 'profile' && (
        <main className="space-y-4 px-4 pt-5">
          <div className="rounded-2xl border border-white/10 bg-[#191624] p-5">
            <h2 className="text-base font-semibold">Privacy & Safety Status</h2>
            <p className="mt-1 text-xs text-[#a8a1ba]">
              Public Handle: <span className="text-white">{me.publicHandle}</span> • Phone number is never shared.
            </p>
            <p className="mt-2 text-xs text-[#a8a1ba]">
              Trust Score: <span className="font-semibold text-[#2dd4bf]">{me.trustScore}/100</span>
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                onClick={logout}
                className="flex items-center gap-1.5 rounded-xl bg-[#241f33] px-4 py-2.5 text-xs font-semibold text-white"
              >
                <LogOut className="h-4 w-4" />
                Switch / Logout
              </button>
              <button
                onClick={handleDeleteOwnAccount}
                className="flex items-center gap-1.5 rounded-xl bg-red-600/20 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-600/30"
              >
                <Trash2 className="h-4 w-4" />
                Delete My Account
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#14111d]/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-3 py-2">
          <button
            onClick={() => setTab('discover')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'discover' ? 'text-[#ff6b4a]' : 'text-[#a8a1ba]'
            }`}
          >
            <Radio className="h-5 w-5" />
            Discover
          </button>
          <button
            onClick={() => setTab('wallet')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'wallet' ? 'text-[#f5b731]' : 'text-[#a8a1ba]'
            }`}
          >
            <Coins className="h-5 w-5" />
            {me.gender === 'MALE' ? 'Coins' : 'Earnings'}
          </button>
          <button
            onClick={() => setTab('profile')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'profile' ? 'text-[#2dd4bf]' : 'text-[#a8a1ba]'
            }`}
          >
            <User className="h-5 w-5" />
            Safety
          </button>
        </div>
      </nav>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0f0d15] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
