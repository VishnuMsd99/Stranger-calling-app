'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Check,
  Coins,
  EyeOff,
  Globe,
  Headphones,
  Lock,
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
  Wallet,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import ActiveCallStage from '@/components/ActiveCallStage';
import { AvatarArt, VoiceWave } from '@/components/AvatarArt';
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

type TabKey = 'discover' | 'wallet' | 'profile';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const DEFAULT_APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';
const AVATAR_OPTIONS = ['avatar-1', 'avatar-lotus', 'avatar-moon', 'avatar-star', 'avatar-wave', 'avatar-petal'];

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
  const [rates, setRates] = useState({
    audioCoinsPerMin: 10,
    videoCoinsPerMin: 40,
    genderFilterCoins: 5,
    freeVibeCheckSeconds: 15,
  });
  const [selectedLang, setSelectedLang] = useState('ml');
  const [hostFilterLang, setHostFilterLang] = useState('');
  const [selectedMood, setSelectedMood] = useState('Chill Talk');
  const [rouletteCallType, setRouletteCallType] = useState<'AUDIO' | 'VIDEO'>('AUDIO');
  const [preferredGender, setPreferredGender] = useState<'ANY' | 'FEMALE'>('FEMALE');
  const [searchingRoulette, setSearchingRoulette] = useState(false);
  const [hosts, setHosts] = useState<PublicProfile[]>([]);
  const [playingHostId, setPlayingHostId] = useState<string | null>(null);

  // Wallet & KYC state
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(null);
  const [kycSelfieUrl, setKycSelfieUrl] = useState('https://example.invalid/selfie-liveness.jpg');
  const [kycVoiceUrl, setKycVoiceUrl] = useState('https://example.invalid/voice-intro.webm');
  const [kycUpiId, setKycUpiId] = useState('');
  const [kycPan, setKycPan] = useState('');
  const [withdrawRupees, setWithdrawRupees] = useState('500');

  // Profile editor state
  const [editNickname, setEditNickname] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('avatar-1');
  const [savingProfile, setSavingProfile] = useState(false);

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
      apiFetch<{ appName?: string; languages: LanguageMeta[]; moods: string[]; rates: typeof rates }>(
        '/api/discovery/meta'
      ),
      apiFetch<{ hosts: PublicProfile[] }>('/api/discovery/hosts', {}, authToken),
      apiFetch<{ packs: CoinPack[] }>('/api/wallet/packs'),
      apiFetch<WalletSummary>('/api/wallet/summary', {}, authToken),
    ]);
    setMe(meRes.user);
    setEditNickname(meRes.user.nickname);
    setEditBio(meRes.user.bio || '');
    setEditAvatar(meRes.user.avatarId || 'avatar-1');
    if (metaRes.appName) setAppName(metaRes.appName);
    setLanguages(metaRes.languages);
    setMoods(metaRes.moods);
    setRates(metaRes.rates);
    setHosts(hostsRes.hosts);
    setPacks(packsRes.packs);
    setWalletSummary(walletRes);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('app_auth_token');
    if (saved) {
      setToken(saved);
      refreshProfileAndData(saved).catch(() => {
        localStorage.removeItem('app_auth_token');
        setToken(null);
      });
    } else {
      apiFetch<{ appName?: string; languages: LanguageMeta[]; moods: string[]; rates: typeof rates }>(
        '/api/discovery/meta'
      )
        .then((m) => {
          if (m.appName) setAppName(m.appName);
          setLanguages(m.languages);
          setMoods(m.moods);
          setRates(m.rates);
        })
        .catch(() => undefined);
    }
  }, [refreshProfileAndData]);

  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketState(null);
      setSocketConnected(false);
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

    s.on('roulette:matched', (payload: ActiveCallSession) => {
      setSearchingRoulette(false);
      setActiveCall({
        ...payload,
        callStatus: payload.callStatus ?? 'ACTIVE',
        isInitiator: Boolean(payload.isInitiator),
      });
    });

    return () => {
      setSocketConnected(false);
      s.disconnect();
    };
  }, [token]);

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
    setOtpSent(false);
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
        { matched: false; queueSize: number } | ({ matched: true } & ActiveCallSession)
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
          ratePerMin: res.ratePerMin,
          callStatus: res.callStatus ?? 'ACTIVE',
          durationSeconds: res.durationSeconds ?? 0,
          isInitiator: res.isInitiator ?? me?.gender === 'MALE',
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
            notify(`Added ${verified.coinsAdded} coins`);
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
      notify(`Test Checkout: +${verified.coinsAdded} coins added`);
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
      notify('KYC submitted for review');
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

  function playDemoVoiceIntro(hostId: string, hostName: string) {
    if (playingHostId === hostId) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setPlayingHostId(null);
      return;
    }
    setPlayingHostId(hostId);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(
        `Hi, I am ${hostName} on ${appName}. Let us have a relaxed, friendly conversation.`
      );
      utter.rate = 0.96;
      utter.onend = () => setPlayingHostId(null);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    } else {
      setTimeout(() => setPlayingHostId(null), 4000);
    }
  }

  async function handleDeleteOwnAccount() {
    if (!token || !confirm(`Permanently delete your ${appName} account and profile?`)) return;
    await apiFetch('/api/auth/account', { method: 'DELETE' }, token);
    logout();
    notify('Your account has been deleted');
  }

  const visibleHosts = hostFilterLang ? hosts.filter((h) => h.languages.includes(hostFilterLang)) : hosts;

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
          if (reason === 'INSUFFICIENT_COINS') notify('Call ended because coin balance reached 0');
          else if (reason === 'ADMIN_KILL_SWITCH') notify('Call ended by safety moderation');
          else if (reason === 'SAFETY_REPORT') notify('User reported and blocked');
          else if (reason === 'PEER_ENDED' || reason === 'PEER_DISCONNECTED') notify('Call ended by peer');
          else if (reason === 'REJECTED') notify('Call was declined');
          if (token) refreshProfileAndData(token).catch(() => undefined);
        }}
      />
    );
  }

  // LOGGED OUT: Split-Stage Landing + OTP Gate
  if (!token || !me) {
    return (
      <div className="min-h-screen">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff5e3a] text-sm font-bold text-white">
              {appName.slice(0, 1).toUpperCase()}
            </div>
            <span className="text-base font-bold tracking-tight text-white">{appName}</span>
          </div>
          <nav className="flex items-center gap-3 text-xs font-medium text-[#9d95b3] sm:gap-5">
            <Link href="/delete-account" className="hidden hover:text-white sm:inline">
              Account deletion
            </Link>
            <Link href="/admin" className="rounded-full bg-[#1b1726] px-3.5 py-1.5 text-white ring-1 ring-white/10 hover:bg-[#252035]">
              Admin desk
            </Link>
          </nav>
        </header>

        <main className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 pb-12 pt-2 sm:gap-12 sm:px-6 sm:pb-16 lg:grid-cols-12 lg:pt-10">
          {/* Left Stage on desktop, below login card on mobile */}
          <section className="order-2 space-y-6 lg:order-1 lg:col-span-7 lg:space-y-8">
            <div className="space-y-3 sm:space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#1b1726] px-3.5 py-1.5 text-xs font-medium text-[#2ee6b8] ring-1 ring-[#2ee6b8]/20">
                <Lock className="h-3.5 w-3.5" />
                18+ Anonymous Voice & Video Rooms
              </span>
              <h1 className="max-w-xl text-2xl font-bold leading-[1.15] tracking-[-0.03em] text-white sm:text-5xl">
                Real conversations in Malayalam & Indian languages without sharing your number.
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-[#9d95b3] sm:text-base">
                Match by language and mood in seconds. Start with a 15-second free Vibe Check, keep video softly blurred
                until both sides agree to reveal, and talk inside an encrypted booth.
              </p>
            </div>

            {/* Interactive Preview Strip */}
            <div className="max-w-xl rounded-3xl border border-white/10 bg-[#13101b]/90 p-5 backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <AvatarArt avatarId="avatar-lotus" nickname="Nila" size={44} />
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <span>Nila_M</span>
                      <BadgeCheck className="h-4 w-4 text-[#2ee6b8]" />
                    </div>
                    <p className="text-xs text-[#9d95b3]">Malayalam · Late Night Talk · ID KD-2048</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full bg-[#2ee6b8]/10 px-3 py-1 text-xs font-medium text-[#2ee6b8]">
                  <VoiceWave active />
                  Live booth
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-[#1b1726] p-3.5">
                  <p className="text-xs font-semibold text-white">15s Free Vibe Check</p>
                  <p className="mt-1 text-xs text-[#9d95b3]">Zero coins deducted during your first 15 seconds.</p>
                </div>
                <div className="rounded-2xl bg-[#1b1726] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <EyeOff className="h-3.5 w-3.5 text-[#2ee6b8]" />
                    Blur-to-Reveal
                  </p>
                  <p className="mt-1 text-xs text-[#9d95b3]">Video clears only when both callers tap reveal.</p>
                </div>
                <div className="rounded-2xl bg-[#1b1726] p-3.5">
                  <p className="text-xs font-semibold text-[#f2b84b]">Verified Hosts Earn</p>
                  <p className="mt-1 text-xs text-[#9d95b3]">Women join free and earn INR rewards per call.</p>
                </div>
              </div>
            </div>
          </section>

          {/* Right Stage on desktop, first screen on mobile */}
          <section className="order-1 lg:order-2 lg:col-span-5">
            <div className="rounded-3xl border border-white/10 bg-[#13101b] p-5 shadow-2xl sm:p-7">
              <h2 className="text-xl font-bold tracking-tight text-white">Join {appName}</h2>
              <p className="mt-1 text-xs text-[#9d95b3]">
                Your phone number is strictly private and never shown to strangers.
              </p>

              {!otpSent ? (
                <form onSubmit={handleSendOtp} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#9d95b3]">Mobile number</label>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/15 focus:ring-[#ff5e3a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#9d95b3]">Public nickname</label>
                    <input
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="e.g. KochiOwl"
                      className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-4 py-2.5 text-sm text-white outline-none ring-1 ring-white/15 focus:ring-[#ff5e3a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#9d95b3]">I am joining as</label>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-[#0a080f] p-1 ring-1 ring-white/10">
                      <button
                        type="button"
                        onClick={() => setGender('MALE')}
                        className={`rounded-lg py-2 text-xs font-semibold transition ${
                          gender === 'MALE' ? 'bg-[#ff5e3a] text-white' : 'text-[#9d95b3] hover:text-white'
                        }`}
                      >
                        Male (Caller)
                      </button>
                      <button
                        type="button"
                        onClick={() => setGender('FEMALE')}
                        className={`rounded-lg py-2 text-xs font-semibold transition ${
                          gender === 'FEMALE' ? 'bg-[#2ee6b8] text-[#0a080f]' : 'text-[#9d95b3] hover:text-white'
                        }`}
                      >
                        Female (Free + Earn)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 text-xs text-[#9d95b3]">
                    <label className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={confirm18Plus}
                        onChange={(e) => setConfirm18Plus(e.target.checked)}
                        className="mt-0.5 accent-[#ff5e3a]"
                      />
                      <span>I confirm I am 18 years or older.</span>
                    </label>
                    <label className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="mt-0.5 accent-[#ff5e3a]"
                      />
                      <span>I agree to the zero-nudity safety guidelines and terms.</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#ff5e3a] py-3 text-sm font-semibold text-white transition hover:bg-[#ff704f]"
                  >
                    Continue with OTP
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                  <p className="text-xs text-[#9d95b3]">
                    Enter the 6-digit code sent to <span className="font-medium text-white">{phone}</span>
                    {devOtpHint && <span className="ml-2 text-[#2ee6b8]">(Test OTP: {devOtpHint})</span>}
                  </p>
                  <input
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full rounded-xl bg-[#0a080f] px-4 py-3 text-center text-lg tracking-widest text-white outline-none ring-1 ring-white/15 focus:ring-[#ff5e3a]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOtpSent(false)}
                      className="rounded-xl bg-[#1b1726] px-4 py-3 text-xs font-semibold text-[#9d95b3] hover:text-white"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 rounded-xl bg-[#ff5e3a] py-3 text-sm font-semibold text-white hover:bg-[#ff704f]"
                    >
                      Verify and enter
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-6 border-t border-white/10 pt-4">
                <p className="text-xs font-medium text-[#9d95b3]">Quick beta test accounts</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => quickDemoLogin('user-caller-1')}
                    className="rounded-xl bg-[#1b1726] px-3 py-2 text-xs font-medium text-white ring-1 ring-white/10 hover:bg-[#252035]"
                  >
                    Arjun_99 (Caller)
                  </button>
                  <button
                    type="button"
                    onClick={() => quickDemoLogin('user-host-ml-1')}
                    className="rounded-xl bg-[#1b1726] px-3 py-2 text-xs font-medium text-[#2ee6b8] ring-1 ring-[#2ee6b8]/20 hover:bg-[#252035]"
                  >
                    Nila_M (Listener)
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>

        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0a080f] shadow-xl">
            {toast}
          </div>
        )}
      </div>
    );
  }

  // LOGGED IN: App Shell
  return (
    <div className="min-h-screen pb-24 md:pb-12">
      {/* Top App Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a080f]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <AvatarArt avatarId={me.avatarId} nickname={me.nickname} size={38} />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <span>{me.nickname}</span>
                {me.isVerifiedHost && <BadgeCheck className="h-4 w-4 text-[#2ee6b8]" />}
              </div>
              <p className="text-[11px] text-[#9d95b3]">
                {me.publicHandle} · Trust {me.trustScore}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden items-center gap-1 rounded-full bg-[#13101b] p-1 ring-1 ring-white/10 md:flex">
            {[
              { key: 'discover', label: 'Discover' },
              { key: 'wallet', label: me.gender === 'MALE' ? 'Coins' : 'Earnings' },
              { key: 'profile', label: 'Profile & Safety' },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key as TabKey)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  tab === item.key ? 'bg-[#ff5e3a] text-white' : 'text-[#9d95b3] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                socketConnected ? 'bg-[#2ee6b8]/15 text-[#2ee6b8]' : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${socketConnected ? 'bg-[#2ee6b8]' : 'bg-amber-400'}`} />
              {socketConnected ? 'Live' : 'Sync'}
            </span>

            {me.gender === 'MALE' ? (
              <button
                onClick={() => setTab('wallet')}
                className="flex items-center gap-1.5 rounded-full bg-[#f2b84b]/15 px-3 py-1.5 text-xs font-semibold text-[#f2b84b] tabular-nums"
              >
                <Coins className="h-3.5 w-3.5" />
                {me.coinBalance}
              </button>
            ) : (
              <button
                onClick={() => setTab('wallet')}
                className="flex items-center gap-1.5 rounded-full bg-[#2ee6b8]/15 px-3 py-1.5 text-xs font-semibold text-[#2ee6b8] tabular-nums"
              >
                <Wallet className="h-3.5 w-3.5" />
                ₹{(me.hostEarningsPaise / 100).toFixed(0)}
              </button>
            )}

            <Link
              href="/admin"
              className="hidden rounded-full bg-[#1b1726] px-3 py-1.5 text-xs text-[#9d95b3] hover:text-white sm:inline-block"
            >
              Admin
            </Link>
          </div>
        </div>
      </header>

      {/* Incoming Call Banner */}
      {incomingCall && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2ee6b8]/40 bg-[#13101b] p-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-2xl bg-[#2ee6b8]/20 text-[#2ee6b8]">
                <PhoneIncoming className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Incoming {incomingCall.callType.toLowerCase()} call from {incomingCall.peer.nickname}
                </p>
                <p className="text-xs text-[#9d95b3]">15s free Vibe Check active · Identity masked</p>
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
                className="rounded-xl bg-red-500/20 px-4 py-2 text-xs font-semibold text-red-300"
              >
                Decline
              </button>
              <button
                onClick={async () => {
                  socketRef.current?.emit('call:accept', {
                    callId: incomingCall.callId,
                    callerId: incomingCall.peer.id,
                  });
                  await apiFetch(`/api/calls/${incomingCall.callId}/accept`, { method: 'POST' }, token).catch(
                    () => undefined
                  );
                  setActiveCall({ ...incomingCall, callStatus: 'ACTIVE', durationSeconds: 0 });
                  setIncomingCall(null);
                }}
                className="rounded-xl bg-[#2ee6b8] px-5 py-2 text-xs font-bold text-[#0a080f]"
              >
                Answer call
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: DISCOVER */}
      {tab === 'discover' && (
        <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-12">
          {/* Left Column: Stranger Roulette Booth */}
          <section className="lg:col-span-5">
            <div className="rounded-3xl border border-white/10 bg-[#13101b] p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Radio className="h-4 w-4 text-[#ff5e3a]" />
                  Instant Stranger Booth
                </h2>
                <span className="rounded-full bg-[#2ee6b8]/10 px-2.5 py-1 text-[11px] font-medium text-[#2ee6b8]">
                  {rates.freeVibeCheckSeconds}s free check
                </span>
              </div>
              <p className="mt-1 text-xs text-[#9d95b3]">
                Pick a language and mood to pair with someone online right now.
              </p>

              {/* Audio / Video Segmented Toggle */}
              <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-[#0a080f] p-1.5 ring-1 ring-white/10">
                <button
                  onClick={() => setRouletteCallType('AUDIO')}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition ${
                    rouletteCallType === 'AUDIO' ? 'bg-[#ff5e3a] text-white' : 'text-[#9d95b3] hover:text-white'
                  }`}
                >
                  <Phone className="h-4 w-4" />
                  Audio ({me.gender === 'FEMALE' ? 'Free' : `${rates.audioCoinsPerMin}c/m`})
                </button>
                <button
                  onClick={() => setRouletteCallType('VIDEO')}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition ${
                    rouletteCallType === 'VIDEO' ? 'bg-[#ff5e3a] text-white' : 'text-[#9d95b3] hover:text-white'
                  }`}
                >
                  <Video className="h-4 w-4" />
                  Video ({me.gender === 'FEMALE' ? 'Free' : `${rates.videoCoinsPerMin}c/m`})
                </button>
              </div>

              {/* Language Chips */}
              <div className="mt-5">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#9d95b3]">
                  <Globe className="h-3.5 w-3.5" />
                  Language pool
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {languages.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => setSelectedLang(l.code)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        selectedLang === l.code
                          ? 'bg-white text-[#0a080f]'
                          : 'bg-[#1b1726] text-[#9d95b3] hover:text-white'
                      }`}
                    >
                      {l.native}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mood & Filter */}
              <div className="mt-5 space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#9d95b3]">Mood</label>
                  <select
                    value={selectedMood}
                    onChange={(e) => setSelectedMood(e.target.value)}
                    className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs text-white outline-none ring-1 ring-white/15"
                  >
                    {moods.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>

                {me.gender === 'MALE' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#9d95b3]">Preference</label>
                    <select
                      value={preferredGender}
                      onChange={(e) => setPreferredGender(e.target.value as 'ANY' | 'FEMALE')}
                      className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs text-white outline-none ring-1 ring-white/15"
                    >
                      <option value="FEMALE">Verified Girls (+{rates.genderFilterCoins}c)</option>
                      <option value="ANY">Any Stranger (No filter fee)</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                onClick={toggleRoulette}
                className={`mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold transition ${
                  searchingRoulette
                    ? 'bg-amber-400 text-[#0a080f]'
                    : 'bg-[#ff5e3a] text-white hover:bg-[#ff704f]'
                }`}
              >
                {searchingRoulette ? <VoiceWave active /> : <Sparkles className="h-4 w-4" />}
                {searchingRoulette ? 'Searching match — tap to cancel' : 'Start matching'}
              </button>
            </div>
          </section>

          {/* Right Column: Verified Listeners Roster */}
          <section className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Headphones className="h-4 w-4 text-[#2ee6b8]" />
                Verified Listeners
              </h2>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setHostFilterLang('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    hostFilterLang === '' ? 'bg-white text-[#0a080f]' : 'bg-[#1b1726] text-[#9d95b3]'
                  }`}
                >
                  All
                </button>
                {languages.slice(0, 4).map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setHostFilterLang(l.code)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      hostFilterLang === l.code ? 'bg-white text-[#0a080f]' : 'bg-[#1b1726] text-[#9d95b3]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {visibleHosts.map((host) => {
                const isPlaying = playingHostId === host.id;
                return (
                  <div
                    key={host.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#13101b] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="relative">
                        <AvatarArt avatarId={host.avatarId} nickname={host.nickname} size={52} />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[#13101b] ${
                            host.isBusy ? 'bg-amber-400' : host.isOnline ? 'bg-[#2ee6b8]' : 'bg-zinc-600'
                          }`}
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{host.nickname}</span>
                          <BadgeCheck className="h-4 w-4 text-[#2ee6b8]" />
                          <span className="rounded-md bg-[#1b1726] px-2 py-0.5 text-[10px] font-medium text-[#9d95b3]">
                            {host.languages.join(' · ').toUpperCase()}
                          </span>
                        </div>
                        <p className="max-w-md text-xs leading-relaxed text-[#9d95b3]">
                          {host.bio || 'Available for a friendly conversation'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {host.moods.map((m) => (
                            <span key={m} className="rounded-full bg-[#1b1726] px-2.5 py-0.5 text-[11px] text-[#d4cee3]">
                              {m}
                            </span>
                          ))}
                          <button
                            onClick={() => playDemoVoiceIntro(host.id, host.nickname)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#2ee6b8]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#2ee6b8] hover:bg-[#2ee6b8]/20"
                          >
                            <VoiceWave active={isPlaying} />
                            {isPlaying ? 'Playing intro' : '10s voice intro'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 gap-2">
                      <button
                        disabled={host.isBusy}
                        onClick={() => startDirectCall(host.id, 'AUDIO')}
                        className="flex items-center gap-1.5 rounded-xl bg-[#1b1726] px-3.5 py-2.5 text-xs font-semibold text-white ring-1 ring-white/10 hover:bg-[#252035] disabled:opacity-40"
                      >
                        <PhoneCall className="h-3.5 w-3.5" />
                        Audio
                      </button>
                      <button
                        disabled={host.isBusy}
                        onClick={() => startDirectCall(host.id, 'VIDEO')}
                        className="flex items-center gap-1.5 rounded-xl bg-[#ff5e3a] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#ff704f] disabled:opacity-40"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Video
                      </button>
                    </div>
                  </div>
                );
              })}
              {visibleHosts.length === 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#13101b] p-6 text-center text-xs text-[#9d95b3]">
                  No verified listeners found for this language filter right now. Try switching to All or use the Instant
                  Stranger Booth.
                </div>
              )}
            </div>
          </section>
        </main>
      )}

      {/* TAB 2: COINS / HOST EARNINGS */}
      {tab === 'wallet' && (
        <main className="mx-auto max-w-4xl space-y-6 px-4 pt-6 sm:px-6">
          {me.gender === 'MALE' ? (
            <>
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#f2b84b]/25 bg-[#13101b] p-6">
                <div>
                  <p className="text-xs text-[#9d95b3]">Available coin balance (non-transferable utility tokens)</p>
                  <p className="mt-1 text-4xl font-bold text-[#f2b84b] tabular-nums">{me.coinBalance} Coins</p>
                </div>
                <div className="text-xs text-[#9d95b3] sm:text-right">
                  <p>
                    Audio: {rates.audioCoinsPerMin}c/min ({(rates.audioCoinsPerMin / 60).toFixed(0)}c/sec)
                  </p>
                  <p className="mt-0.5">
                    Video: {rates.videoCoinsPerMin}c/min ({(rates.videoCoinsPerMin / 60).toFixed(0)}c/sec)
                  </p>
                  <p className="mt-0.5 text-[#2ee6b8]">First {rates.freeVibeCheckSeconds}s always free</p>
                </div>
              </section>

              <section>
                <h2 className="mb-3 text-base font-bold text-white">Coin Recharge Store</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {packs.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-2xl border p-4 ${
                        idx === 1
                          ? 'border-[#f2b84b]/40 bg-[#1b1726]'
                          : 'border-white/10 bg-[#13101b]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-white">{p.title}</p>
                          {idx === 1 && (
                            <span className="rounded-full bg-[#f2b84b]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f2b84b]">
                              Popular
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#f2b84b] tabular-nums">
                          {p.bonusCoins > 0
                            ? `${p.coins} + ${p.bonusCoins} bonus = ${p.totalCoins} coins`
                            : `${p.totalCoins} coins`}
                        </p>
                      </div>
                      <button
                        onClick={() => handleBuyPack(p)}
                        className="rounded-xl bg-[#f2b84b] px-4 py-2.5 text-xs font-bold text-[#0a080f] hover:opacity-90 tabular-nums"
                      >
                        Buy ₹{p.priceInr}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="rounded-3xl border border-[#2ee6b8]/25 bg-[#13101b] p-6">
                <p className="text-xs text-[#9d95b3]">Listener service earnings</p>
                <p className="mt-1 text-4xl font-bold text-[#2ee6b8] tabular-nums">
                  ₹{(me.hostEarningsPaise / 100).toFixed(2)}
                </p>
                <p className="mt-2 text-xs text-[#9d95b3]">
                  KYC status: <span className="font-semibold text-white">{me.kycStatus}</span> · Minimum payout ₹
                  {((walletSummary?.minPayoutPaise ?? 50000) / 100).toFixed(0)}
                </p>
              </section>

              {me.kycStatus !== 'APPROVED' ? (
                <form onSubmit={handleSubmitKyc} className="space-y-3 rounded-2xl border border-white/10 bg-[#13101b] p-6">
                  <h2 className="text-sm font-bold text-white">Submit Host Verification (KYC)</h2>
                  <p className="text-xs text-[#9d95b3]">
                    Required to prevent fake profiles and enable UPI payouts.
                  </p>
                  <input
                    required
                    value={kycSelfieUrl}
                    onChange={(e) => setKycSelfieUrl(e.target.value)}
                    placeholder="Selfie verification media URL"
                    className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    required
                    value={kycVoiceUrl}
                    onChange={(e) => setKycVoiceUrl(e.target.value)}
                    placeholder="5-sec voice sample URL"
                    className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    required
                    value={kycUpiId}
                    onChange={(e) => setKycUpiId(e.target.value)}
                    placeholder="Your UPI ID (e.g. name@okicici)"
                    className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <input
                    value={kycPan}
                    onChange={(e) => setKycPan(e.target.value)}
                    placeholder="PAN number (avoids 20% Sec 206AA TDS)"
                    className="w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-xs ring-1 ring-white/15"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#2ee6b8] py-2.5 text-xs font-bold text-[#0a080f]"
                  >
                    Submit for verification
                  </button>
                </form>
              ) : (
                <form onSubmit={handleWithdraw} className="space-y-3 rounded-2xl border border-white/10 bg-[#13101b] p-6">
                  <h2 className="text-sm font-bold text-white">Request UPI Payout</h2>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={500}
                      value={withdrawRupees}
                      onChange={(e) => setWithdrawRupees(e.target.value)}
                      className="flex-1 rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-sm ring-1 ring-white/15 tabular-nums"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#2ee6b8] px-5 py-2.5 text-xs font-bold text-[#0a080f]"
                    >
                      Request payout
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          <section className="rounded-2xl border border-white/10 bg-[#13101b] p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Recent Ledger</h3>
            <div className="space-y-2.5 text-xs">
              {walletSummary?.transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between border-b border-white/5 pb-2.5">
                  <div>
                    <p className="font-medium text-white">{t.description}</p>
                    <p className="text-[11px] text-[#9d95b3]">{t.tx_type}</p>
                  </div>
                  <span className={`font-semibold tabular-nums ${t.amount >= 0 ? 'text-[#2ee6b8]' : 'text-[#ff5e3a]'}`}>
                    {t.ledger_type === 'HOST_EARNING'
                      ? `${t.amount >= 0 ? '+' : ''}₹${(t.amount / 100).toFixed(2)}`
                      : `${t.amount >= 0 ? '+' : ''}${t.amount}c`}
                  </span>
                </div>
              ))}
              {(!walletSummary || walletSummary.transactions.length === 0) && (
                <p className="text-[#9d95b3]">No transactions yet.</p>
              )}
            </div>
          </section>
        </main>
      )}

      {/* TAB 3: PROFILE & SAFETY */}
      {tab === 'profile' && (
        <main className="mx-auto grid max-w-4xl grid-cols-1 gap-6 px-4 pt-6 sm:px-6 md:grid-cols-2">
          <form onSubmit={handleSaveProfile} className="space-y-4 rounded-2xl border border-white/10 bg-[#13101b] p-6">
            <h2 className="text-base font-bold text-white">Edit Public Persona</h2>
            <div>
              <label className="block text-xs text-[#9d95b3]">Choose avatar style</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setEditAvatar(av)}
                    className={`relative rounded-2xl p-0.5 transition ${
                      editAvatar === av ? 'ring-2 ring-[#ff5e3a]' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <AvatarArt avatarId={av} nickname={editNickname || me.nickname} size={42} />
                    {editAvatar === av && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#ff5e3a] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9d95b3]">Nickname</label>
              <input
                required
                value={editNickname}
                onChange={(e) => setEditNickname(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-sm text-white ring-1 ring-white/15"
              />
            </div>

            <div>
              <label className="block text-xs text-[#9d95b3]">Short bio</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="Topics you enjoy talking about..."
                className="mt-1.5 w-full rounded-xl bg-[#0a080f] px-3.5 py-2.5 text-sm text-white ring-1 ring-white/15"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full rounded-xl bg-[#ff5e3a] py-2.5 text-xs font-semibold text-white hover:bg-[#ff704f]"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
          </form>

          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#13101b] p-6">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <Shield className="h-4 w-4 text-[#2ee6b8]" />
                Privacy & Trust Score
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#9d95b3]">
                Your public handle is <span className="font-semibold text-white">{me.publicHandle}</span>. Your mobile
                number is never shared with callers.
              </p>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#0a080f] p-4 ring-1 ring-white/10">
                <span className="text-xs text-[#9d95b3]">Account Trust Score</span>
                <span className="text-xl font-bold text-[#2ee6b8] tabular-nums">{me.trustScore} / 100</span>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={logout}
                  className="flex items-center gap-1.5 rounded-xl bg-[#1b1726] px-4 py-2.5 text-xs font-semibold text-white ring-1 ring-white/10"
                >
                  <LogOut className="h-4 w-4" />
                  Switch account
                </button>
                <button
                  onClick={handleDeleteOwnAccount}
                  className="flex items-center gap-1.5 rounded-xl bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/25"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete account
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0a080f]/95 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-3 py-2">
          <button
            onClick={() => setTab('discover')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'discover' ? 'text-[#ff5e3a]' : 'text-[#9d95b3]'
            }`}
          >
            <Radio className="h-5 w-5" />
            Discover
          </button>
          <button
            onClick={() => setTab('wallet')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'wallet' ? 'text-[#f2b84b]' : 'text-[#9d95b3]'
            }`}
          >
            <Coins className="h-5 w-5" />
            {me.gender === 'MALE' ? 'Coins' : 'Earnings'}
          </button>
          <button
            onClick={() => setTab('profile')}
            className={`flex flex-col items-center gap-1 py-1 text-xs font-medium ${
              tab === 'profile' ? 'text-[#2ee6b8]' : 'text-[#9d95b3]'
            }`}
          >
            <User className="h-5 w-5" />
            Safety
          </button>
        </div>
      </nav>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0a080f] shadow-xl md:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}
