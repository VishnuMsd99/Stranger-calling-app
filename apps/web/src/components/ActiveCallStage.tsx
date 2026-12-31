'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import {
  AlertTriangle,
  Ban,
  Eye,
  EyeOff,
  Flag,
  Gift,
  Heart,
  Languages,
  Mic,
  MicOff,
  PhoneOff,
  Pin,
  RefreshCw,
  Shield,
  Sparkles,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { Socket } from 'socket.io-client';
import { AvatarArt } from '@/components/AvatarArt';
import { ActiveCallSession, apiFetch, CallEndSummary, getApiUrl, SelfProfile } from '@/lib/api';
import { getTopicDeck } from '@/lib/prompts';

interface IcebreakerCard {
  id: string;
  text: string;
  malayalam: string;
}

interface Props {
  session: ActiveCallSession;
  me: SelfProfile;
  token: string;
  socket: Socket | null;
  initialFavorited?: boolean;
  onFavoriteChange?: (userId: string, favorited: boolean) => void;
  onBalanceChange: (newCoins: number) => void;
  onCallEnded: (reason?: string, summary?: CallEndSummary) => void;
}

const GIFT_EMOJI: Record<string, string> = {
  Rose: '🌹',
  Teddy: '🧸',
  Coffee: '☕',
  Diamond: '💎',
  Crown: '👑',
  Butterfly: '🦋',
  Rocket: '🚀',
  Supercar: '🏎️',
  Chaya: '☕',
  Star: '⭐',
};

type GiftCategory = 'Popular' | 'Cute' | 'Interactive' | 'Premium' | 'Luxury';
interface RichGiftItem {
  name: string;
  emoji: string;
  coins: number;
  categories: GiftCategory[];
  tagline: string;
  gradient: string;
}

const RICH_GIFTS: RichGiftItem[] = [
  {
    name: 'Rose',
    emoji: '🌹',
    coins: 10,
    categories: ['Popular', 'Cute'],
    tagline: 'Velvet petal bloom',
    gradient: 'from-rose-500/20 via-pink-400/15 to-amber-300/10',
  },
  {
    name: 'Teddy',
    emoji: '🧸',
    coins: 75,
    categories: ['Cute'],
    tagline: 'Warm plushie hug',
    gradient: 'from-amber-400/25 via-orange-300/15 to-rose-300/10',
  },
  {
    name: 'Coffee',
    emoji: '☕',
    coins: 20,
    categories: ['Popular', 'Interactive'],
    tagline: 'Hot café cheer',
    gradient: 'from-amber-700/20 via-amber-500/15 to-stone-400/10',
  },
  {
    name: 'Diamond',
    emoji: '💎',
    coins: 500,
    categories: ['Premium'],
    tagline: 'Faceted prism sparkle',
    gradient: 'from-cyan-400/25 via-sky-500/15 to-indigo-400/15',
  },
  {
    name: 'Crown',
    emoji: '👑',
    coins: 120,
    categories: ['Popular', 'Premium'],
    tagline: 'Royal spotlight aura',
    gradient: 'from-yellow-400/25 via-amber-400/15 to-purple-400/15',
  },
  {
    name: 'Butterfly',
    emoji: '🦋',
    coins: 40,
    categories: ['Cute', 'Interactive'],
    tagline: 'Shimmery wing flutter',
    gradient: 'from-violet-400/25 via-fuchsia-400/15 to-cyan-300/15',
  },
  {
    name: 'Rocket',
    emoji: '🚀',
    coins: 1250,
    categories: ['Interactive', 'Luxury'],
    tagline: 'Turbo liftoff trail',
    gradient: 'from-orange-500/25 via-purple-500/20 to-sky-400/15',
  },
  {
    name: 'Supercar',
    emoji: '🏎️',
    coins: 2500,
    categories: ['Luxury'],
    tagline: 'Grand neon arrival',
    gradient: 'from-red-500/25 via-amber-500/20 to-slate-700/15',
  },
];

const GIFT_REACTIONS = ['🙏 Thank you!', '💖 Love it!', '🔥 Awesome!'] as const;

function getRichGiftEmoji(giftName: string): string {
  const clean = giftName.split(' ×')[0].trim();
  return RICH_GIFTS.find((g) => g.name.toLowerCase() === clean.toLowerCase())?.emoji || '🎁';
}

interface QuickPack {
  id: string;
  title: string;
  totalCoins: number;
  priceInr: number;
  originalPriceInr?: number | null;
}

export default function ActiveCallStage({
  session,
  me,
  token,
  socket,
  initialFavorited = false,
  onFavoriteChange,
  onBalanceChange,
  onCallEnded,
}: Props) {
  const [favorited, setFavorited] = useState(initialFavorited);
  const [callAccepted, setCallAccepted] = useState(!session.isInitiator || session.callStatus === 'ACTIVE');
  const [elapsedSeconds, setElapsedSeconds] = useState(session.durationSeconds ?? 0);
  const [inFreeVibeCheck, setInFreeVibeCheck] = useState(
    (session.durationSeconds ?? 0) <= session.freeVibeCheckSeconds
  );
  const [darkScreenPaused, setDarkScreenPaused] = useState(false);
  const [remainingCoins, setRemainingCoins] = useState(me.coinBalance);
  const [coinsSpent, setCoinsSpent] = useState(0);
  const [sessionEarnedPaise, setSessionEarnedPaise] = useState(0);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [camOff, setCamOff] = useState(session.callType !== 'VIDEO');
  const [myRevealConsent, setMyRevealConsent] = useState(session.callType === 'VIDEO');
  const myRevealRef = useRef(session.callType === 'VIDEO');
  const [mutuallyRevealed, setMutuallyRevealed] = useState(session.callType === 'VIDEO');
  const [mediaStatus, setMediaStatus] = useState('Connecting audio booth...');
  const [needsPlayTap, setNeedsPlayTap] = useState(false);

  const [videoCover, setVideoCover] = useState(false);

  const topicDeck = getTopicDeck(session.topic || session.peer.moods?.[0] || 'Chill Talk');
  const [icebreakers, setIcebreakers] = useState<IcebreakerCard[]>([]);
  const [activeCard, setActiveCard] = useState<IcebreakerCard | null>(null);
  const [showMalayalam, setShowMalayalam] = useState(false);
  const [twoTakeOpen, setTwoTakeOpen] = useState(false);
  const [myPick, setMyPick] = useState<number | null>(null);
  const [peerPick, setPeerPick] = useState<number | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate behavior');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // In-call Quick Top-Up + Animated Gift Celebration state
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [quickPacks, setQuickPacks] = useState<QuickPack[]>([]);
  const [buyingPackId, setBuyingPackId] = useState<string | null>(null);
  const [topUpMsg, setTopUpMsg] = useState<string | null>(null);
  const [giftBurst, setGiftBurst] = useState<{ id: number; name: string; emoji: string; from: string } | null>(null);

  const triggerGiftBurst = useCallback((name: string, from: string) => {
    const id = Date.now();
    setGiftBurst({ id, name, emoji: GIFT_EMOJI[name] || '🎁', from });
    setTimeout(() => {
      setGiftBurst((cur) => (cur?.id === id ? null : cur));
    }, 3200);
  }, []);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioOnlyStreamRef = useRef<MediaStream | null>(null);
  const keepAliveCtxRef = useRef<AudioContext | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const lkRoomRef = useRef<Room | null>(null);
  const darkPausedRef = useRef(false);
  const localMediaReadyRef = useRef(false);
  const pendingReadyRef = useRef(false);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const endedRef = useRef(false);
  const lowBalanceWarnedRef = useRef(false);
  const elapsedRef = useRef(session.durationSeconds ?? 0);
  const callAnchorMsRef = useRef<number | null>(
    session.callStatus === 'ACTIVE' ? Date.now() - (session.durationSeconds ?? 0) * 1000 : null
  );
  const coinsSpentRef = useRef(0);
  const hostEarnedRef = useRef(0);
  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;
  const onBalanceChangeRef = useRef(onBalanceChange);
  onBalanceChangeRef.current = onBalanceChange;

  // Dynamic Audio -> Video upgrade & rate state (never tears down live LiveKit room!)
  const [activeCallType, setActiveCallType] = useState<'AUDIO' | 'VIDEO'>(session.callType);
  const [activeRatePerMin, setActiveRatePerMin] = useState<number>(session.ratePerMin ?? 120);
  const callTypeRef = useRef<'AUDIO' | 'VIDEO'>(session.callType);
  callTypeRef.current = activeCallType;
  const remoteLkVideoTrackRef = useRef<{ attach: (el: HTMLMediaElement) => void } | null>(null);

  const [videoSwitchStatus, setVideoSwitchStatus] = useState<'IDLE' | 'REQUESTING' | 'INCOMING' | 'DECLINED'>('IDLE');
  const [videoSwitchFrom, setVideoSwitchFrom] = useState<{ fromNickname: string; videoRatePerMin: number } | null>(null);
  const [videoSwitchNotice, setVideoSwitchNotice] = useState<string | null>(null);
  const [videoSwitchBusy, setVideoSwitchBusy] = useState(false);

  // Back button guard & Screenshot / Screen-Record privacy shield
  const [backGuardToast, setBackGuardToast] = useState(false);
  const [securityShieldActive, setSecurityShieldActive] = useState(false);
  const [windowBlurred, setWindowBlurred] = useState(false);

  // Pin + Private Note state (replaces in-call chat!)
  const [noteOpen, setNoteOpen] = useState(false);
  const [pinNote, setPinNote] = useState('');
  const [pinNoteSaving, setPinNoteSaving] = useState(false);
  const [pinNoteSavedMsg, setPinNoteSavedMsg] = useState<string | null>(null);

  // Simplified Boys-only Gift Sheet state + Gift Received Thank-You Reactions
  const [giftSheetOpen, setGiftSheetOpen] = useState(false);
  const [selectedGiftName, setSelectedGiftName] = useState<string>('Rose');
  const [giftQuantity, setGiftQuantity] = useState<1 | 5 | 10 | 20>(1);
  const [giftSending, setGiftSending] = useState(false);
  const [giftSheetError, setGiftSheetError] = useState<string | null>(null);
  const [myCoinBalance, setMyCoinBalance] = useState<number>(me.coinBalance);
  const [disableGiftAnimations, setDisableGiftAnimations] = useState<boolean>(false);
  const disableGiftAnimationsRef = useRef(false);
  disableGiftAnimationsRef.current = disableGiftAnimations;

  const [incomingGiftToast, setIncomingGiftToast] = useState<{
    id: string;
    giftName: string;
    emoji: string;
    quantity: number;
    giftCoins: number;
    senderNickname: string;
    reacted?: string;
  } | null>(null);
  const [senderReactionToast, setSenderReactionToast] = useState<{ text: string } | null>(null);

  // Load saved animation toggle + existing pin note for this peer
  useEffect(() => {
    try {
      const savedDisabled = localStorage.getItem('wt_gift_animations_disabled');
      if (savedDisabled === '1') setDisableGiftAnimations(true);
    } catch {
      // Ignore storage access errors
    }
    apiFetch<{ favorites: Array<{ id: string; note?: string }> }>('/api/calls/favorites', {}, token)
      .then((res) => {
        const match = res.favorites?.find((f) => f.id === session.peer.id);
        if (match) {
          setFavorited(true);
          if (match.note) setPinNote(match.note);
        }
      })
      .catch(() => undefined);
  }, [session.peer.id, token]);

  useEffect(() => {
    if (me.gender === 'MALE') {
      setMyCoinBalance(remainingCoins);
    }
  }, [me.gender, remainingCoins]);

  // Prevent browser / Android hardware Back button from disconnecting active call
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.history.pushState({ webtoolinerCallGuard: session.callId }, '');
    } catch {
      // Ignore history restrictions
    }
    const handlePopState = () => {
      if (endedRef.current) return;
      try {
        window.history.pushState({ webtoolinerCallGuard: session.callId }, '');
      } catch {
        // Ignore
      }
      setBackGuardToast(true);
      setTimeout(() => setBackGuardToast(false), 3000);
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [session.callId]);

  // Web Anti-Screenshot & Anti-Screen-Record deterrence (keyboard shortcuts, blur shield, reveal guard)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const triggerShield = () => {
      setSecurityShieldActive(true);
      if (callTypeRef.current === 'VIDEO' && myRevealRef.current) {
        myRevealRef.current = false;
        setMyRevealConsent(false);
        setMutuallyRevealed(false);
        lkRoomRef.current?.localParticipant.setCameraEnabled(false).catch(() => undefined);
        apiFetch(`/api/calls/${session.callId}/reveal`, { method: 'POST', body: JSON.stringify({ consent: false }) }, token).catch(
          () => undefined
        );
      }
      setTimeout(() => setSecurityShieldActive(false), 3500);
    };

    const onKey = (e: KeyboardEvent) => {
      const k = e.key?.toLowerCase();
      const isCaptureKey =
        e.key === 'PrintScreen' ||
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 's' || k === '3' || k === '4' || k === '5' || k === 'i' || k === 'j' || k === 'c')) ||
        ((e.ctrlKey || e.metaKey) && (k === 'p' || k === 's' || k === 'u'));
      if (isCaptureKey) {
        e.preventDefault();
        triggerShield();
      }
    };

    const onBlur = () => {
      setWindowBlurred(true);
    };
    const onFocus = () => {
      setWindowBlurred(false);
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [session.callId, token]);

  const syncServerElapsed = useCallback((serverSec?: number, resetFromZero = false) => {
    if (resetFromZero) {
      if (callAnchorMsRef.current !== null && elapsedRef.current > 2) return;
      const startSec = serverSec ?? 0;
      callAnchorMsRef.current = Date.now() - startSec * 1000;
      elapsedRef.current = startSec;
      setElapsedSeconds(startSec);
      return;
    }
    const nowMs = Date.now();
    if (callAnchorMsRef.current === null) {
      const base = Math.max(elapsedRef.current, serverSec ?? 0);
      callAnchorMsRef.current = nowMs - base * 1000;
      elapsedRef.current = base;
      setElapsedSeconds(base);
      return;
    }
    if (typeof serverSec === 'number') {
      const wallSec = Math.max(elapsedRef.current, Math.floor((nowMs - callAnchorMsRef.current) / 1000));
      // Never step backwards; only fast-forward if server is >2s ahead (e.g. after background sleep)
      if (serverSec > wallSec + 2) {
        callAnchorMsRef.current = nowMs - serverSec * 1000;
        elapsedRef.current = serverSec;
        setElapsedSeconds(serverSec);
      }
    }
  }, []);

  const finishCall = useCallback(
    (
      reason?: string,
      serverDurationSeconds?: number,
      serverCoinsSpent?: number,
      serverHostEarnedPaise?: number,
      serverCallerCoinBalance?: number
    ) => {
      if (endedRef.current) return;
      endedRef.current = true;
      const finalDuration =
        typeof serverDurationSeconds === 'number' && serverDurationSeconds > 0
          ? serverDurationSeconds
          : elapsedRef.current;
      const finalCoinsSpent = typeof serverCoinsSpent === 'number' ? serverCoinsSpent : coinsSpentRef.current;
      const finalHostEarned = typeof serverHostEarnedPaise === 'number' ? serverHostEarnedPaise : hostEarnedRef.current;
      if (me.gender === 'MALE' && typeof serverCallerCoinBalance === 'number') {
        onBalanceChangeRef.current(serverCallerCoinBalance);
      }
      try {
        lkRoomRef.current?.disconnect();
      } catch {
        // Ignore
      }
      lkRoomRef.current = null;
      try {
        pcRef.current?.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());

      onCallEndedRef.current(reason, {
        callId: session.callId,
        callType: callTypeRef.current,
        topic: session.topic || topicDeck.topic,
        language: session.language || 'ml',
        peer: session.peer,
        durationSeconds: finalDuration,
        coinsSpent: finalCoinsSpent,
        hostEarnedPaise: finalHostEarned,
        freeVibeCheckSeconds: session.freeVibeCheckSeconds,
        reason,
      });
    },
    [session.callId, session.topic, session.language, session.peer, session.freeVibeCheckSeconds, topicDeck.topic, me.gender]
  );

  const endCallOnServer = useCallback(
    async (
      reason: 'USER_ENDED' | 'PEER_DISCONNECTED' | 'REJECTED',
      keepalive = false
    ): Promise<{
      durationSeconds?: number;
      coinsCharged?: number;
      hostEarnedPaiseTotal?: number;
      callerCoinBalance?: number;
    } | null> => {
      try {
        const res = await fetch(`${getApiUrl()}/api/calls/${session.callId}/end`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
          keepalive,
          cache: 'no-store',
        });
        if (!res.ok) return null;
        return (await res.json()) as {
          durationSeconds?: number;
          coinsCharged?: number;
          hostEarnedPaiseTotal?: number;
          callerCoinBalance?: number;
        };
      } catch {
        return null;
      }
    },
    [session.callId, token]
  );

  // Unexpected tab close / navigation cleanup
  useEffect(() => {
    const handleUnload = () => {
      if (endedRef.current) return;
      socket?.emit('call:end', { callId: session.callId });
      void endCallOnServer('PEER_DISCONNECTED', true);
    };
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [socket, session.callId, endCallOnServer]);

  useEffect(() => {
    darkPausedRef.current = darkScreenPaused;
  }, [darkScreenPaused]);

  useEffect(() => {
    myRevealRef.current = myRevealConsent;
  }, [myRevealConsent]);

  // Keep screen awake + MediaSession + keep AUDIO alive when screen turns off,
  // while immediately withdrawing video reveal on backgrounding (PDF page 9)
  useEffect(() => {
    let active = true;
    remoteAudioOnlyStreamRef.current = new MediaStream();

    async function requestWakeLock() {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Ignore unsupported browser
      }
    }

    function ensureBackgroundAudioKeepAlive() {
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && !keepAliveCtxRef.current) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 180;
          gain.gain.value = 0.0001;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          keepAliveCtxRef.current = ctx;
        }
        keepAliveCtxRef.current?.resume().catch(() => undefined);
      } catch {
        // Ignore blocked AudioContext
      }
      lkRoomRef.current?.startAudio().catch(() => undefined);
      lkRoomRef.current?.localParticipant.setMicrophoneEnabled(!mutedRef.current).catch(() => undefined);
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1;
        remoteAudioRef.current.play().catch(() => undefined);
      }
    }

    requestWakeLock();
    ensureBackgroundAudioKeepAlive();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Call with ${session.peer.nickname}`,
          artist: 'CareNlove Private Booth',
        });
        navigator.mediaSession.playbackState = 'playing';
        navigator.mediaSession.setActionHandler('play', () => ensureBackgroundAudioKeepAlive());
        navigator.mediaSession.setActionHandler('pause', () => ensureBackgroundAudioKeepAlive());
      } catch {
        // Ignore
      }
    }

    const handleVisibility = () => {
      if (!active) return;
      if (document.hidden) {
        // Keep voice alive immediately when phone screen locks or browser backgrounds; withdraw reveal video!
        ensureBackgroundAudioKeepAlive();
        localStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = !mutedRef.current;
        });
        if (callTypeRef.current === 'VIDEO' && myRevealRef.current) {
          myRevealRef.current = false;
          setMyRevealConsent(false);
          setMutuallyRevealed(false);
          lkRoomRef.current?.localParticipant.setCameraEnabled(false).catch(() => undefined);
          localStreamRef.current?.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
          apiFetch(`/api/calls/${session.callId}/reveal`, { method: 'POST', body: JSON.stringify({ consent: false }) }, token).catch(
            () => undefined
          );
        }
      } else if (document.visibilityState === 'visible') {
        requestWakeLock();
        ensureBackgroundAudioKeepAlive();
        remoteVideoRef.current?.play().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
      try {
        keepAliveCtxRef.current?.close().catch(() => undefined);
      } catch {
        // Ignore
      }
      keepAliveCtxRef.current = null;
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'none';
          navigator.mediaSession.setActionHandler('play', null);
          navigator.mediaSession.setActionHandler('pause', null);
        } catch {
          // Ignore
        }
      }
    };
  }, [session.peer.nickname, session.callId, token]);

  // Fetch Icebreakers & seed topic card
  useEffect(() => {
    const initialCards: IcebreakerCard[] = topicDeck.prompts.map((p, i) => ({
      id: `topic-${topicDeck.topic}-${i}`,
      text: p.en,
      malayalam: p.ml,
    }));
    setIcebreakers(initialCards);
    setActiveCard(initialCards[0] ?? null);

    apiFetch<{ cards: IcebreakerCard[] }>('/api/calls/icebreakers')
      .then((res) => {
        if (res.cards.length > 0 && topicDeck.topic === 'Chill Talk') {
          setIcebreakers([...initialCards, ...res.cards]);
        }
      })
      .catch(() => undefined);
  }, [topicDeck]);

  // Enforce consent-before-camera publishing (zero camera stream transmitted until mutual reveal!)
  useEffect(() => {
    if (activeCallType !== 'VIDEO') return;
    const enable = mutuallyRevealed;
    setCamOff(!enable);

    if (remoteVideoRef.current) {
      if (remoteLkVideoTrackRef.current) {
        remoteLkVideoTrackRef.current.attach(remoteVideoRef.current);
      } else if (remoteStreamRef.current && remoteStreamRef.current.getVideoTracks().length > 0) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
        remoteVideoRef.current.play().catch(() => undefined);
      }
    }

    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = enable;
    });

    const room = lkRoomRef.current;
    if (room) {
      room.localParticipant
        .setCameraEnabled(enable)
        .then(() => {
          if (enable) {
            const camPub = Array.from(room.localParticipant.videoTrackPublications.values())[0];
            if (camPub?.track && localVideoRef.current) {
              camPub.track.attach(localVideoRef.current);
            }
          }
        })
        .catch(() => undefined);
    } else if (enable && pcRef.current) {
      // WebRTC fallback: if call started as AUDIO, add camera track and renegotiate on first reveal
      const pc = pcRef.current;
      const existingVideo = localStreamRef.current?.getVideoTracks() ?? [];
      if (existingVideo.length === 0) {
        navigator.mediaDevices
          ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } })
          .then(async (camStream) => {
            const vTrack = camStream.getVideoTracks()[0];
            if (!vTrack || endedRef.current || !myRevealRef.current) {
              camStream.getTracks().forEach((t) => t.stop());
              return;
            }
            const stream = localStreamRef.current ?? new MediaStream();
            localStreamRef.current = stream;
            stream.addTrack(vTrack);
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
            }
            pc.addTrack(vTrack, stream);
            if (socket && pc.signalingState === 'stable') {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit('webrtc:signal', {
                toUserId: session.peer.id,
                callId: session.callId,
                signal: { type: 'offer', sdp: offer },
              });
            }
          })
          .catch(() => undefined);
      } else if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
    }

    if (!enable) {
      setDarkScreenPaused(false);
    }
  }, [mutuallyRevealed, activeCallType, session.callId, session.peer.id, socket]);

  // Connect media (LiveKit SFU OR WebRTC P2P relay)
  useEffect(() => {
    let cancelled = false;
    localMediaReadyRef.current = false;
    pendingReadyRef.current = false;
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    remoteStreamRef.current = new MediaStream();

    async function flushPendingIce(pc: RTCPeerConnection) {
      while (pendingIceRef.current.length > 0) {
        const cand = pendingIceRef.current.shift()!;
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
      }
    }

    async function acceptOfferAndReply(pc: RTCPeerConnection, offer: RTCSessionDescriptionInit) {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket?.emit('webrtc:signal', {
        toUserId: session.peer.id,
        callId: session.callId,
        signal: { type: 'answer', sdp: answer },
      });
    }

    async function sendOffer(pc: RTCPeerConnection) {
      if (!socket || pc.signalingState !== 'stable') return;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:signal', {
        toUserId: session.peer.id,
        callId: session.callId,
        signal: { type: 'offer', sdp: offer },
      });
    }

    async function startMedia() {
      try {
        if (session.media.mode === 'livekit' && session.media.livekitUrl && session.media.token) {
          const room = new Room({
            adaptiveStream: false,
            dynacast: false,
            stopLocalTrackOnUnpublish: false,
          });
          lkRoomRef.current = room;

          room.on(RoomEvent.TrackSubscribed, (track) => {
            setCallAccepted(true);
            if (track.kind === Track.Kind.Video) {
              remoteLkVideoTrackRef.current = track;
              if (remoteVideoRef.current) {
                track.attach(remoteVideoRef.current);
              }
              setMediaStatus('LiveKit HD Video Ready');
            }
            if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
              track.attach(remoteAudioRef.current);
              remoteAudioRef.current.muted = false;
              remoteAudioRef.current.volume = 1;
              remoteAudioRef.current.play().catch(() => setNeedsPlayTap(true));
              setMediaStatus('Voice Connected');
            }
          });

          room.on(RoomEvent.ParticipantConnected, () => {
            setCallAccepted(true);
          });

          room.on(RoomEvent.ParticipantDisconnected, () => {
            if (cancelled || endedRef.current) return;
            if (room.remoteParticipants.size === 0) {
              void endCallOnServer('PEER_DISCONNECTED', true);
              finishCall('PEER_ENDED');
            }
          });

          room.on(RoomEvent.Disconnected, () => {
            if (cancelled || endedRef.current) return;
            apiFetch<{ status: string; endReason?: string }>(`/api/calls/${session.callId}/status`, {}, token)
              .then((statusRes) => {
                if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
                  finishCall(statusRes.endReason || 'PEER_ENDED');
                }
              })
              .catch(() => undefined);
          });

          await room.connect(session.media.livekitUrl, session.media.token);
          await room.startAudio().catch(() => undefined);
          await room.localParticipant.setMicrophoneEnabled(true);
          // Do not publish camera until mutual reveal consent!
          await room.localParticipant.setCameraEnabled(false).catch(() => undefined);
          if (!cancelled) {
            setMediaStatus(callTypeRef.current === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected (encrypted)');
          }
          return;
        }

        // WebRTC P2P Relay
        const iceServers = session.media.iceServers?.length
          ? session.media.iceServers
          : [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

        const pc = new RTCPeerConnection({ iceServers });
        pcRef.current = pc;

        pc.ontrack = (event) => {
          setCallAccepted(true);
          const rStream = remoteStreamRef.current ?? new MediaStream();
          remoteStreamRef.current = rStream;
          if (!rStream.getTracks().some((t) => t.id === event.track.id)) {
            rStream.addTrack(event.track);
          }

          // Always route remote audio through <audio> element so screen-off video pause never mutes sound
          if (event.track.kind === 'audio' && remoteAudioRef.current) {
            const aStream = remoteAudioOnlyStreamRef.current ?? new MediaStream();
            remoteAudioOnlyStreamRef.current = aStream;
            if (!aStream.getTracks().some((t) => t.id === event.track.id)) {
              aStream.addTrack(event.track);
            }
            if (remoteAudioRef.current.srcObject !== aStream) {
              remoteAudioRef.current.srcObject = aStream;
            }
            remoteAudioRef.current.muted = false;
            remoteAudioRef.current.volume = 1;
            remoteAudioRef.current.play().catch(() => setNeedsPlayTap(true));
          }

          if (callTypeRef.current === 'VIDEO' && remoteVideoRef.current) {
            if (remoteVideoRef.current.srcObject !== rStream) {
              remoteVideoRef.current.srcObject = rStream;
            }
            remoteVideoRef.current.muted = true;
            remoteVideoRef.current.play().catch(() => setNeedsPlayTap(true));
          }
          setMediaStatus(callTypeRef.current === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected');
        };

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            setMediaStatus(callTypeRef.current === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected');
          } else if (pc.iceConnectionState === 'checking') {
            setMediaStatus('Connecting audio...');
          } else if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
            setMediaStatus('Network interrupted — reconnecting');
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate && socket) {
            socket.emit('webrtc:signal', {
              toUserId: session.peer.id,
              callId: session.callId,
              signal: { type: 'ice', candidate: event.candidate },
            });
          }
        };

        const audioConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
        const constraints = {
          audio: audioConstraints,
          video: session.callType === 'VIDEO' ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        };
        let stream = await navigator.mediaDevices.getUserMedia(constraints).catch(() => null);
        if (!stream && session.callType === 'VIDEO') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false }).catch(() => null);
        }
        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        if (stream) {
          // Keep video tracks disabled until mutual reveal consent!
          stream.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
          localStreamRef.current = stream;
          if (localVideoRef.current && session.callType === 'VIDEO' && stream.getVideoTracks().length > 0) {
            localVideoRef.current.srcObject = stream;
          }
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        } else {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          if (session.callType === 'VIDEO') {
            pc.addTransceiver('video', { direction: 'recvonly' });
          }
        }

        localMediaReadyRef.current = true;
        setMediaStatus(stream ? 'Connecting peer...' : 'Receive-only audio');

        if (session.isInitiator && socket) {
          pendingReadyRef.current = false;
          await sendOffer(pc);
        } else if (socket) {
          if (pendingOfferRef.current) {
            const bufferedOffer = pendingOfferRef.current;
            pendingOfferRef.current = null;
            await acceptOfferAndReply(pc, bufferedOffer);
          } else {
            socket.emit('webrtc:ready', { toUserId: session.peer.id, callId: session.callId });
          }
        }
      } catch {
        setMediaStatus('Call active (Audio & Chat ready)');
      }
    }

    startMedia();

    return () => {
      cancelled = true;
      localMediaReadyRef.current = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
      pcRef.current = null;
      lkRoomRef.current?.disconnect();
      lkRoomRef.current = null;
    };
  }, [
    session.callId,
    session.roomName,
    session.callType,
    session.isInitiator,
    session.peer.id,
    session.media.mode,
    session.media.livekitUrl,
    session.media.token,
    session.media.iceServers,
    socket,
    token,
    endCallOnServer,
    finishCall,
  ]);

  // Socket events for signaling, chat, gifts, reveal, icebreakers, Two Takes & call termination
  useEffect(() => {
    if (!socket) return;

    const onReady = async (data: { callId: string }) => {
      if (data.callId !== session.callId || !session.isInitiator) return;
      if (!localMediaReadyRef.current || !pcRef.current) {
        pendingReadyRef.current = true;
        return;
      }
      const pc = pcRef.current;
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') return;
      if (pc.signalingState === 'have-local-offer') {
        await pc.setLocalDescription({ type: 'rollback' }).catch(() => undefined);
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:signal', {
        toUserId: session.peer.id,
        callId: session.callId,
        signal: { type: 'offer', sdp: offer },
      });
    };

    const onSignal = async (data: {
      callId: string;
      signal: { type: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    }) => {
      if (data.callId !== session.callId) return;
      const pc = pcRef.current;
      if (data.signal.type === 'offer' && data.signal.sdp) {
        if (!localMediaReadyRef.current || !pc) {
          pendingOfferRef.current = data.signal.sdp;
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(data.signal.sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift()!;
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:signal', {
          toUserId: session.peer.id,
          callId: session.callId,
          signal: { type: 'answer', sdp: answer },
        });
      } else if (data.signal.type === 'answer' && data.signal.sdp && pc) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(data.signal.sdp));
          while (pendingIceRef.current.length > 0) {
            const cand = pendingIceRef.current.shift()!;
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
          }
        }
      } else if (data.signal.type === 'ice' && data.signal.candidate) {
        if (!pc || !pc.remoteDescription) {
          pendingIceRef.current.push(data.signal.candidate);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(data.signal.candidate)).catch(() => undefined);
        }
      }
    };

    const onReveal = (data: { callId: string; mutuallyRevealed: boolean }) => {
      if (data.callId === session.callId) {
        setMutuallyRevealed(data.mutuallyRevealed);
        if (!data.mutuallyRevealed) {
          setMyRevealConsent(false);
        }
      }
    };

    const onGift = (gift: {
      callId: string;
      giftId?: string;
      giftName: string;
      quantity?: number;
      giftCoins: number;
      senderNickname: string;
    }) => {
      if (gift.callId === session.callId) {
        const qty = gift.quantity && gift.quantity > 1 ? gift.quantity : 1;
        const label = qty > 1 ? `${gift.giftName} ×${qty}` : gift.giftName;
        if (!disableGiftAnimationsRef.current) {
          triggerGiftBurst(label, gift.senderNickname);
        }
        setIncomingGiftToast({
          id: gift.giftId || `${Date.now()}`,
          giftName: gift.giftName,
          emoji: getRichGiftEmoji(gift.giftName),
          quantity: qty,
          giftCoins: gift.giftCoins,
          senderNickname: gift.senderNickname,
        });
      }
    };

    const onGiftReaction = (data: { callId: string; giftName: string; reaction: string }) => {
      if (data.callId !== session.callId) return;
      setSenderReactionToast({
        text: `${session.peer.nickname} reacted ${data.reaction} to your ${data.giftName}`,
      });
      setTimeout(() => setSenderReactionToast(null), 5000);
    };

    const onVideoSwitchRequest = (data: { callId: string; fromNickname: string; videoRatePerMin: number }) => {
      if (data.callId !== session.callId) return;
      setVideoSwitchStatus('INCOMING');
      setVideoSwitchFrom({ fromNickname: data.fromNickname || session.peer.nickname, videoRatePerMin: data.videoRatePerMin });
      setVideoSwitchNotice(null);
    };

    const onVideoSwitchResponse = (data: {
      callId: string;
      accepted: boolean;
      cancelled?: boolean;
      ratePerMin?: number;
      responderNickname?: string;
    }) => {
      if (data.callId !== session.callId) return;
      if (data.accepted) {
        callTypeRef.current = 'VIDEO';
        setActiveCallType('VIDEO');
        if (typeof data.ratePerMin === 'number') {
          setActiveRatePerMin(data.ratePerMin);
        }
        myRevealRef.current = true;
        setMyRevealConsent(true);
        setMutuallyRevealed(true);
        setCamOff(false);
        setVideoSwitchStatus('IDLE');
        setVideoSwitchFrom(null);
        setMediaStatus('HD Video active');
        setVideoSwitchNotice('Video Call active!');
      } else {
        setVideoSwitchStatus(data.cancelled ? 'IDLE' : 'DECLINED');
        setVideoSwitchFrom(null);
        setVideoSwitchNotice(
          data.cancelled
            ? 'Video request cancelled.'
            : `${data.responderNickname || session.peer.nickname} prefers to stay on voice call.`
        );
      }
    };

    const onIcebreaker = (data: { callId: string; card: IcebreakerCard }) => {
      if (data.callId === session.callId) setActiveCard(data.card);
    };

    const onTwoTake = (data: { callId: string; fromUserId: string; choiceIndex: number }) => {
      if (data.callId === session.callId && data.fromUserId === session.peer.id) {
        setPeerPick(data.choiceIndex);
        setTwoTakeOpen(true);
      }
    };

    const onAccepted = (data: { callId: string }) => {
      if (data.callId === session.callId) {
        setCallAccepted(true);
        syncServerElapsed(0, true);
      }
    };

    const onTick = (data: {
      callId: string;
      durationSeconds: number;
      inFreeVibeCheck: boolean;
      totalCoinsCharged?: number;
      callerCoinBalance: number;
      hostEarnedPaiseTotal: number;
    }) => {
      if (data.callId !== session.callId) return;
      setCallAccepted(true);
      syncServerElapsed(data.durationSeconds);
      if (typeof data.totalCoinsCharged === 'number') {
        coinsSpentRef.current = data.totalCoinsCharged;
        setCoinsSpent(data.totalCoinsCharged);
      }
      hostEarnedRef.current = data.hostEarnedPaiseTotal;
      setInFreeVibeCheck(data.inFreeVibeCheck);
      setRemainingCoins(data.callerCoinBalance);
      setSessionEarnedPaise(data.hostEarnedPaiseTotal);
      if (me.gender === 'MALE') {
        onBalanceChangeRef.current(data.callerCoinBalance);
      }
    };

    const onEnded = (data: {
      callId: string;
      reason?: string;
      durationSeconds?: number;
      coinsCharged?: number;
      hostEarnedPaiseTotal?: number;
      callerCoinBalance?: number;
    }) => {
      if (data.callId === session.callId) {
        finishCall(
          data.reason,
          data.durationSeconds,
          data.coinsCharged,
          data.hostEarnedPaiseTotal,
          data.callerCoinBalance
        );
      }
    };

    const onRejected = (data: { callId: string }) => {
      if (data.callId === session.callId) {
        finishCall('REJECTED');
      }
    };

    socket.on('webrtc:ready', onReady);
    socket.on('webrtc:signal', onSignal);
    socket.on('call:accepted', onAccepted);
    socket.on('call:tick', onTick);
    socket.on('call:reveal-updated', onReveal);
    socket.on('call:gift-received', onGift);
    socket.on('call:gift-reaction', onGiftReaction);
    socket.on('call:video-switch-request', onVideoSwitchRequest);
    socket.on('call:video-switch-response', onVideoSwitchResponse);
    socket.on('call:icebreaker', onIcebreaker);
    socket.on('call:twotake', onTwoTake);
    socket.on('call:ended', onEnded);
    socket.on('call:force-ended', onEnded);
    socket.on('call:rejected', onRejected);

    return () => {
      socket.off('webrtc:ready', onReady);
      socket.off('webrtc:signal', onSignal);
      socket.off('call:accepted', onAccepted);
      socket.off('call:tick', onTick);
      socket.off('call:reveal-updated', onReveal);
      socket.off('call:gift-received', onGift);
      socket.off('call:gift-reaction', onGiftReaction);
      socket.off('call:video-switch-request', onVideoSwitchRequest);
      socket.off('call:video-switch-response', onVideoSwitchResponse);
      socket.off('call:icebreaker', onIcebreaker);
      socket.off('call:twotake', onTwoTake);
      socket.off('call:ended', onEnded);
      socket.off('call:force-ended', onEnded);
      socket.off('call:rejected', onRejected);
    };
  }, [socket, session.callId, session.peer.id, session.peer.nickname, session.isInitiator, me.gender, finishCall, triggerGiftBurst, syncServerElapsed]);

  // Soft 60-second low-balance warning chime for paid callers
  useEffect(() => {
    const minRate = activeRatePerMin;
    if (me.gender !== 'MALE' || !callAccepted || inFreeVibeCheck) return;
    if (remainingCoins > minRate) {
      lowBalanceWarnedRef.current = false;
      return;
    }
    if (remainingCoins <= 0 || lowBalanceWarnedRef.current || typeof window === 'undefined') return;
    lowBalanceWarnedRef.current = true;
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [0, 0.22].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 587.33 : 440, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      });
      setTimeout(() => ctx.close().catch(() => undefined), 700);
    } catch {
      // Ignore blocked audio context
    }
  }, [me.gender, callAccepted, inFreeVibeCheck, remainingCoins, activeRatePerMin]);

  useEffect(() => {
    if (me.gender !== 'MALE') return;
    apiFetch<{ packs: QuickPack[] }>('/api/wallet/packs')
      .then((res) => setQuickPacks(res.packs.filter((p) => p.id !== 'pack-welcome')))
      .catch(() => undefined);
  }, [me.gender]);

  // Fallback poller while still ringing
  useEffect(() => {
    if (callAccepted) return;
    const ringPoller = setInterval(async () => {
      if (endedRef.current) return;
      try {
        const statusRes = await apiFetch<{ status: string; durationSeconds: number; endReason?: string }>(
          `/api/calls/${session.callId}/status`,
          {},
          token
        );
        if (endedRef.current) return;
        if (statusRes.status === 'ACTIVE') {
          setCallAccepted(true);
          syncServerElapsed(statusRes.durationSeconds, callAnchorMsRef.current === null);
        } else if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
          finishCall(statusRes.endReason || 'PEER_ENDED', statusRes.durationSeconds);
        }
      } catch {
        // Ignore transient network blip
      }
    }, 2500);
    return () => clearInterval(ringPoller);
  }, [callAccepted, session.callId, token, finishCall]);

  // 1-second stopwatch + authoritative billing & status sync
  useEffect(() => {
    if (!callAccepted) return;
    if (callAnchorMsRef.current === null) {
      callAnchorMsRef.current = Date.now() - elapsedRef.current * 1000;
    }
    const coinsPerSec = Math.max(1, Math.round(activeRatePerMin / 60));

    const timer = setInterval(() => {
      if (endedRef.current) return;
      const anchorWall = callAnchorMsRef.current
        ? Math.floor((Date.now() - callAnchorMsRef.current) / 1000)
        : elapsedRef.current + 1;
      setElapsedSeconds((prev) => {
        const next = Math.max(prev + 1, anchorWall);
        elapsedRef.current = next;
        const free = next <= session.freeVibeCheckSeconds;
        setInFreeVibeCheck(free);
        if (!free && !darkPausedRef.current && me.gender === 'MALE') {
          setRemainingCoins((bal) => Math.max(0, bal - coinsPerSec));
          setCoinsSpent((s) => s + coinsPerSec);
        }
        return next;
      });
    }, 1000);

    const syncIntervalMs = session.isInitiator ? 5000 : 3000;
    const heartbeat = setInterval(async () => {
      if (endedRef.current) return;
      try {
        if (session.isInitiator) {
          const res = await apiFetch<{
            durationSeconds: number;
            inFreeVibeCheck: boolean;
            totalCoinsCharged: number;
            callerCoinBalance: number;
            hostEarnedPaiseTotal: number;
            shouldTerminate: boolean;
            terminateReason?: string;
            callType?: 'AUDIO' | 'VIDEO';
            ratePerMin?: number;
            pendingVideoSwitch?: { fromUserId: string; fromNickname: string; videoRatePerMin: number } | null;
          }>(
            `/api/calls/${session.callId}/heartbeat`,
            {
              method: 'POST',
              body: JSON.stringify({
                deltaSeconds: 5,
                isDarkScreenPaused: darkPausedRef.current,
              }),
            },
            token
          );
          if (endedRef.current) return;
          if (res.callType === 'VIDEO' && callTypeRef.current !== 'VIDEO') {
            callTypeRef.current = 'VIDEO';
            setActiveCallType('VIDEO');
            setVideoSwitchStatus('IDLE');
            setVideoSwitchFrom(null);
            setMediaStatus('Video ready · Camera hidden');
          }
          if (typeof res.ratePerMin === 'number') {
            setActiveRatePerMin(res.ratePerMin);
          }
          if (callTypeRef.current === 'AUDIO') {
            if (res.pendingVideoSwitch) {
              setVideoSwitchStatus('INCOMING');
              setVideoSwitchFrom({
                fromNickname: res.pendingVideoSwitch.fromNickname || session.peer.nickname,
                videoRatePerMin: res.pendingVideoSwitch.videoRatePerMin,
              });
            } else {
              setVideoSwitchStatus((prev) => (prev === 'INCOMING' ? 'IDLE' : prev));
            }
          }
          syncServerElapsed(res.durationSeconds);
          coinsSpentRef.current = res.totalCoinsCharged;
          hostEarnedRef.current = res.hostEarnedPaiseTotal;
          setInFreeVibeCheck(res.inFreeVibeCheck);
          setCoinsSpent(res.totalCoinsCharged);
          setRemainingCoins(res.callerCoinBalance);
          setSessionEarnedPaise(res.hostEarnedPaiseTotal);
          if (me.gender === 'MALE') {
            onBalanceChangeRef.current(res.callerCoinBalance);
          }
          if (res.shouldTerminate) {
            finishCall(res.terminateReason || 'ENDED', res.durationSeconds);
          }
        } else {
          const statusRes = await apiFetch<{
            status: string;
            callType?: 'AUDIO' | 'VIDEO';
            ratePerMin?: number;
            durationSeconds: number;
            inFreeVibeCheck: boolean;
            callerCoinBalance: number;
            hostEarnedPaiseTotal: number;
            pendingVideoSwitch?: { fromUserId: string; fromNickname: string; videoRatePerMin: number } | null;
            endReason?: string;
          }>(`/api/calls/${session.callId}/status`, {}, token);
          if (endedRef.current) return;
          if (statusRes.callType === 'VIDEO' && callTypeRef.current !== 'VIDEO') {
            callTypeRef.current = 'VIDEO';
            setActiveCallType('VIDEO');
            setVideoSwitchStatus('IDLE');
            setVideoSwitchFrom(null);
            setMediaStatus('Video ready · Camera hidden');
          }
          if (typeof statusRes.ratePerMin === 'number') {
            setActiveRatePerMin(statusRes.ratePerMin);
          }
          if (callTypeRef.current === 'AUDIO') {
            if (statusRes.pendingVideoSwitch) {
              setVideoSwitchStatus('INCOMING');
              setVideoSwitchFrom({
                fromNickname: statusRes.pendingVideoSwitch.fromNickname || session.peer.nickname,
                videoRatePerMin: statusRes.pendingVideoSwitch.videoRatePerMin,
              });
            } else {
              setVideoSwitchStatus((prev) => (prev === 'INCOMING' ? 'IDLE' : prev));
            }
          }
          syncServerElapsed(statusRes.durationSeconds);
          hostEarnedRef.current = statusRes.hostEarnedPaiseTotal;
          setInFreeVibeCheck(statusRes.inFreeVibeCheck);
          setRemainingCoins(statusRes.callerCoinBalance);
          setSessionEarnedPaise(statusRes.hostEarnedPaiseTotal);
          if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
            finishCall(statusRes.endReason || 'ENDED', statusRes.durationSeconds);
          }
        }
      } catch {
        try {
          const fallback = await apiFetch<{ status: string; endReason?: string }>(
            `/api/calls/${session.callId}/status`,
            {},
            token
          );
          if (fallback.status === 'ENDED' || fallback.status === 'KILLED') {
            finishCall(fallback.endReason || 'ENDED');
          }
        } catch {
          // Ignore transient error
        }
      }
    }, syncIntervalMs);

    return () => {
      clearInterval(timer);
      clearInterval(heartbeat);
    };
  }, [
    callAccepted,
    session.callId,
    session.isInitiator,
    session.freeVibeCheckSeconds,
    activeRatePerMin,
    me.gender,
    token,
    finishCall,
  ]);

  // Anti-Dark-Screen Guard (runs only when video is actually mutually revealed)
  useEffect(() => {
    if (activeCallType !== 'VIDEO' || !mutuallyRevealed) {
      setDarkScreenPaused(false);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');

    const checker = setInterval(() => {
      const video = remoteVideoRef.current;
      if (!video || video.readyState < 2 || !ctx) return;
      ctx.drawImage(video, 0, 0, 32, 24);
      const pixels = ctx.getImageData(0, 0, 32, 24).data;
      let lumaSum = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        lumaSum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      }
      setDarkScreenPaused(lumaSum / (32 * 24) < 12);
    }, 3000);

    return () => clearInterval(checker);
  }, [activeCallType, mutuallyRevealed]);

  function toggleMute() {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    lkRoomRef.current?.localParticipant.setMicrophoneEnabled(!next).catch(() => undefined);
  }

  function toggleCam() {
    if (!mutuallyRevealed) return;
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    lkRoomRef.current?.localParticipant.setCameraEnabled(!next).catch(() => undefined);
  }

  async function toggleRevealConsent() {
    const next = !myRevealConsent;
    setMyRevealConsent(next);
    if (!next) {
      // Stop local camera first on withdrawal (PDF Page 9)
      setMutuallyRevealed(false);
      setCamOff(true);
      lkRoomRef.current?.localParticipant.setCameraEnabled(false).catch(() => undefined);
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    const res = await apiFetch<{ mutuallyRevealed: boolean }>(
      `/api/calls/${session.callId}/reveal`,
      { method: 'POST', body: JSON.stringify({ consent: next }) },
      token
    ).catch(() => null);
    if (res) setMutuallyRevealed(res.mutuallyRevealed);
  }

  async function savePinNote(e: React.FormEvent) {
    e.preventDefault();
    if (pinNoteSaving) return;
    setPinNoteSaving(true);
    setPinNoteSavedMsg(null);
    try {
      await apiFetch(
        `/api/calls/favorites/${session.peer.id}/note`,
        { method: 'PUT', body: JSON.stringify({ note: pinNote.trim() }) },
        token
      );
      setFavorited(true);
      onFavoriteChange?.(session.peer.id, true);
      setPinNoteSavedMsg(me.gender === 'FEMALE' ? 'Pinned with note!' : 'Saved to Favorites with note!');
      setTimeout(() => {
        setPinNoteSavedMsg(null);
        setNoteOpen(false);
      }, 900);
    } catch {
      setPinNoteSavedMsg('Could not save note');
    } finally {
      setPinNoteSaving(false);
    }
  }

  async function requestVideoSwitch() {
    if (activeCallType === 'VIDEO' || videoSwitchBusy) return;
    setVideoSwitchBusy(true);
    setVideoSwitchNotice(null);
    try {
      const nextAction = videoSwitchStatus === 'REQUESTING' ? 'CANCEL' : 'REQUEST';
      const res = await apiFetch<{ status: string; callType?: 'VIDEO'; ratePerMin?: number }>(
        `/api/calls/${session.callId}/video-switch`,
        { method: 'POST', body: JSON.stringify({ action: nextAction }) },
        token
      );
      if (res.callType === 'VIDEO') {
        callTypeRef.current = 'VIDEO';
        setActiveCallType('VIDEO');
        if (typeof res.ratePerMin === 'number') setActiveRatePerMin(res.ratePerMin);
        setVideoSwitchStatus('IDLE');
      } else {
        setVideoSwitchStatus(nextAction === 'REQUEST' ? 'REQUESTING' : 'IDLE');
        if (nextAction === 'CANCEL') setVideoSwitchNotice('Video switch request cancelled.');
      }
    } catch (err) {
      setVideoSwitchNotice(err instanceof Error ? err.message : 'Unable to send video request');
    } finally {
      setVideoSwitchBusy(false);
    }
  }

  async function respondVideoSwitch(accept: boolean) {
    if (videoSwitchBusy) return;
    setVideoSwitchBusy(true);
    try {
      const res = await apiFetch<{ callType?: 'VIDEO'; ratePerMin?: number }>(
        `/api/calls/${session.callId}/video-switch`,
        { method: 'POST', body: JSON.stringify({ action: accept ? 'ACCEPT' : 'DECLINE' }) },
        token
      );
      if (accept) {
        callTypeRef.current = 'VIDEO';
        setActiveCallType('VIDEO');
        if (typeof res.ratePerMin === 'number') setActiveRatePerMin(res.ratePerMin);
        myRevealRef.current = true;
        setMyRevealConsent(true);
        setMutuallyRevealed(true);
        setCamOff(false);
        setMediaStatus('HD Video active');
        setVideoSwitchNotice('Video Call active!');
      } else {
        setVideoSwitchNotice('Kept voice call active.');
      }
      setVideoSwitchStatus('IDLE');
      setVideoSwitchFrom(null);
    } catch (err) {
      setVideoSwitchNotice(err instanceof Error ? err.message : 'Could not update video request');
    } finally {
      setVideoSwitchBusy(false);
    }
  }

  function toggleDisableAnimationsSetting() {
    setDisableGiftAnimations((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('wt_gift_animations_disabled', next ? '1' : '0');
      } catch {
        // Ignore
      }
      return next;
    });
  }

  async function sendGift(giftName: string, unitCoins: number, quantity: 1 | 5 | 10 | 20 = 1) {
    setGiftSending(true);
    setGiftSheetError(null);
    try {
      const res = await apiFetch<{ senderBalance: number }>(
        `/api/calls/${session.callId}/gift`,
        { method: 'POST', body: JSON.stringify({ giftName, giftCoins: unitCoins, quantity }) },
        token
      );
      const label = quantity > 1 ? `${giftName} ×${quantity}` : giftName;
      onBalanceChangeRef.current(res.senderBalance);
      setMyCoinBalance(res.senderBalance);
      if (me.gender === 'MALE') {
        setRemainingCoins(res.senderBalance);
      }
      if (!disableGiftAnimations) {
        triggerGiftBurst(label, me.nickname);
      }
      setGiftSheetOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gift failed';
      setGiftSheetError(msg);
    } finally {
      setGiftSending(false);
    }
  }

  function sendGiftReaction(giftName: string, reaction: string) {
    socket?.emit('call:gift-reaction', {
      toUserId: session.peer.id,
      callId: session.callId,
      giftName,
      reaction,
    });
    setIncomingGiftToast((prev) => (prev ? { ...prev, reacted: reaction } : null));
    setTimeout(() => setIncomingGiftToast(null), 1600);
  }

  async function quickBuyCoinsInCall(pack: QuickPack) {
    setBuyingPackId(pack.id);
    setTopUpMsg(null);
    try {
      const order = await apiFetch<{
        orderId: string;
        provider: 'RAZORPAY' | 'DEV_TEST';
        providerOrderId: string;
        amountPaise: number;
        razorpayKeyId: string | null;
      }>('/api/wallet/orders/create', { method: 'POST', body: JSON.stringify({ packId: pack.id }) }, token);

      const rzpCtor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;

      if (order.provider === 'RAZORPAY' && order.razorpayKeyId && rzpCtor) {
        const rzp = new rzpCtor({
          key: order.razorpayKeyId,
          amount: order.amountPaise,
          currency: 'INR',
          name: 'Quick Coin Top-Up',
          description: `${pack.title} (${pack.totalCoins} coins)`,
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
            setRemainingCoins(verified.coinBalance);
            onBalanceChangeRef.current(verified.coinBalance);
            setTopUpOpen(false);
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
      setRemainingCoins(verified.coinBalance);
      onBalanceChangeRef.current(verified.coinBalance);
      setTopUpOpen(false);
    } catch (err) {
      setTopUpMsg(err instanceof Error ? err.message : 'Recharge failed');
    } finally {
      setBuyingPackId(null);
    }
  }

  function nextIcebreaker() {
    if (icebreakers.length === 0) return;
    const nextIdx = (icebreakers.findIndex((c) => c.id === activeCard?.id) + 1) % icebreakers.length;
    const card = icebreakers[nextIdx];
    setActiveCard(card);
    socket?.emit('call:icebreaker', { toUserId: session.peer.id, callId: session.callId, card });
  }

  function submitTwoTakePick(choiceIndex: number) {
    setMyPick(choiceIndex);
    socket?.emit('call:twotake', {
      toUserId: session.peer.id,
      callId: session.callId,
      topicIndex: 0,
      choiceIndex,
    });
  }

  async function hangup() {
    if (endedRef.current) return;
    if (!callAccepted) {
      socket?.emit('call:end', { callId: session.callId });
      void endCallOnServer('USER_ENDED', true);
      finishCall('USER_ENDED', 0, 0, 0);
      return;
    }
    const settled = await Promise.race([
      endCallOnServer('USER_ENDED', true),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1600)),
    ]);
    if (!settled) {
      socket?.emit('call:end', { callId: session.callId });
    }
    finishCall(
      'USER_ENDED',
      settled?.durationSeconds,
      settled?.coinsCharged,
      settled?.hostEarnedPaiseTotal,
      settled?.callerCoinBalance
    );
  }

  async function quickBlockPeer() {
    await apiFetch(
      '/api/calls/safety/block',
      { method: 'POST', body: JSON.stringify({ targetUserId: session.peer.id }) },
      token
    ).catch(() => undefined);
    await endCallOnServer('USER_ENDED', true);
    finishCall('BLOCKED');
  }

  async function submitSafetyReport(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReport(true);
    try {
      await apiFetch(
        '/api/calls/safety/report',
        {
          method: 'POST',
          body: JSON.stringify({
            reportedUserId: session.peer.id,
            callId: session.callId,
            reason: reportReason,
            details: reportDetails,
            blockUser: true,
          }),
        },
        token
      );
      finishCall('SAFETY_REPORT');
    } finally {
      setSubmittingReport(false);
    }
  }

  async function toggleFavoriteInCall() {
    const next = !favorited;
    setFavorited(next);
    try {
      await apiFetch(
        `/api/calls/favorites/${session.peer.id}`,
        { method: next ? 'POST' : 'DELETE' },
        token
      );
      onFavoriteChange?.(session.peer.id, next);
    } catch {
      setFavorited(!next);
    }
  }

  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const ss = String(elapsedSeconds % 60).padStart(2, '0');
  const vibeRemaining = Math.max(0, session.freeVibeCheckSeconds - elapsedSeconds);
  const ratePerMin = activeRatePerMin;
  const selectedGiftObj = RICH_GIFTS.find((g) => g.name === selectedGiftName) ?? RICH_GIFTS[0];
  const totalGiftCoins = selectedGiftObj.coins * giftQuantity;
  const insufficientGiftCoins = myCoinBalance < totalGiftCoins;
  const isMaleCaller = me.gender === 'MALE';
  const motionRootClass = disableGiftAnimations ? 'gift-animations-off' : '';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`no-capture-surface animate-page-enter fixed inset-0 z-50 flex flex-col bg-[#fbfaf8] text-[#242035] ${motionRootClass}`}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Top Booth Bar */}
      <header className="border-b border-[#e7e4ed] bg-[#fbfaf8]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AvatarArt avatarId={session.peer.avatarId} nickname={session.peer.nickname} size={42} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-[#242035]">{session.peer.nickname}</span>
                {session.peer.isVerifiedHost && <Shield className="h-3.5 w-3.5 shrink-0 text-[#107758]" />}
              </div>
              <p className="truncate text-xs text-[#706b80]">
                {session.peer.publicHandle} · {mediaStatus}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={toggleFavoriteInCall}
              title={
                me.gender === 'FEMALE'
                  ? favorited
                    ? 'Unpin caller'
                    : 'Pin caller'
                  : favorited
                    ? 'Remove from Favorites'
                    : 'Add to Favorites'
              }
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                favorited
                  ? me.gender === 'FEMALE'
                    ? 'border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                    : 'border-[#fc6149]/30 bg-[#ffebed] text-[#d63647]'
                  : 'border-[#e7e4ed] bg-white text-[#242035] hover:bg-[#f0edff]'
              }`}
            >
              {me.gender === 'FEMALE' ? (
                <Pin className={`h-3.5 w-3.5 transition ${favorited ? 'rotate-45 fill-current' : ''}`} />
              ) : (
                <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
              )}
              <span className="hidden sm:inline">
                {me.gender === 'FEMALE' ? (favorited ? 'Pinned' : 'Pin') : favorited ? 'Saved' : 'Fav'}
              </span>
            </button>

            <button
              onClick={() => setReportOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#e7e4ed] bg-white px-3 py-1.5 text-xs font-bold text-[#242035] hover:bg-[#ffebed] hover:text-[#b62f3d]"
            >
              <Flag className="h-3.5 w-3.5" />
              Report
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Stage */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-xl flex-col gap-3.5">
          {/* Live Status & Transparent Billing Meter */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold ${
              !callAccepted
                ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                : inFreeVibeCheck
                  ? 'bg-[#ecf8f1] text-[#107758]'
                  : me.gender === 'MALE'
                    ? 'bg-[#f0edff] text-[#6845d7]'
                    : 'bg-[#ecf8f1] text-[#107758]'
            }`}
          >
            {!callAccepted ? (
              <span>Ringing · First {session.freeVibeCheckSeconds}s free once answered</span>
            ) : inFreeVibeCheck ? (
              <span className="tabular-nums">
                Free preview: {vibeRemaining}s left · {me.gender === 'MALE' ? `${ratePerMin} ♥/min after` : 'Earning active after 15s'}
              </span>
            ) : me.gender === 'MALE' ? (
              <span className="tabular-nums">
                Paid time · Spent {coinsSpent} ♥ · Bal: {remainingCoins} ♥
              </span>
            ) : (
              <span className="tabular-nums">Paid session · +₹{(sessionEarnedPaise / 100).toFixed(2)} accrued</span>
            )}
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-[#242035] tabular-nums">
              {mm}:{ss}
            </span>
          </div>

          {/* Scrolling In-Call Safety Notice (Both Male Callers & Female Hosts) */}
          <div className="flex items-center gap-2 overflow-hidden rounded-full border border-amber-300/60 bg-[#2b1c3d] px-3 py-1.5 text-[11px] font-bold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="carenlove-marquee-track">
                <span className="pr-12">
                  Safety Notice: Never share personal details (phone, Instagram, UPI, address). Screen recording &amp; screenshots are strictly prohibited. All calls are at your own risk — tap Report anytime.
                </span>
                <span className="pr-12" aria-hidden="true">
                  Safety Notice: Never share personal details (phone, Instagram, UPI, address). Screen recording &amp; screenshots are strictly prohibited. All calls are at your own risk — tap Report anytime.
                </span>
              </div>
            </div>
          </div>

          {needsPlayTap && (
            <button
              onClick={() => {
                remoteVideoRef.current?.play().catch(() => undefined);
                remoteAudioRef.current?.play().catch(() => undefined);
                setNeedsPlayTap(false);
              }}
              className="rounded-2xl bg-[#6845d7] px-4 py-3 text-sm font-bold text-white"
            >
              Tap to Enable Sound & Video
            </button>
          )}

          {/* Low-Balance Alert Banner (Male Caller with < 60s coins left) */}
          {me.gender === 'MALE' && callAccepted && remainingCoins <= ratePerMin && (
            <div role="status" aria-live="polite" className="animate-modal-pop flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs">
              <span className="font-bold text-amber-900">
                Low balance ({remainingCoins} ♥ left, &lt;1 min) — top up to keep talking
              </span>
              <button
                type="button"
                onClick={() => setTopUpOpen(true)}
                className="btn-press shrink-0 rounded-xl bg-[#6845d7] px-3 py-1.5 font-bold text-white"
              >
                + Add Hearts
              </button>
            </div>
          )}

          {/* Deep Plum Central Call Booth (Matching Prototype Screen) */}
          <div className="relative overflow-hidden rounded-[27px] bg-[#242035] px-4 py-6 text-center text-white">
            {giftBurst && !disableGiftAnimations && (
              <div className="animate-gift-burst pointer-events-none absolute inset-x-4 top-4 z-30 flex flex-col items-center">
                <div className="inline-flex items-center gap-2.5 rounded-full border border-[#fff4b5]/40 bg-[#2d1e4d]/95 px-4 py-2 shadow-xl backdrop-blur">
                  <span className="gift-3d-icon gift-3d-float text-3xl leading-none">
                    {getRichGiftEmoji(giftBurst.name)}
                  </span>
                  <span className="text-xs font-bold text-[#fff4b5]">
                    {giftBurst.name} from {giftBurst.from}!
                  </span>
                </div>
              </div>
            )}
            {activeCallType === 'VIDEO' ? (
              <div className="relative flex min-h-[280px] flex-col items-center justify-center sm:min-h-[340px]">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className={`absolute inset-0 h-full w-full rounded-[20px] transition duration-500 ${
                    videoCover ? 'object-cover' : 'object-contain'
                  } ${mutuallyRevealed ? 'blur-0 opacity-100' : 'scale-105 opacity-35 blur-2xl'}`}
                />

                {mutuallyRevealed && (
                  <button
                    onClick={() => setVideoCover((v) => !v)}
                    className="absolute left-2 top-2 z-20 rounded-full bg-black/60 px-3 py-1 text-[11px] font-bold text-white/90"
                  >
                    {videoCover ? 'Fit screen' : 'Fill frame'}
                  </button>
                )}

                {!mutuallyRevealed && (
                  <div className="relative z-10 flex flex-col items-center px-3 py-4">
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                      <EyeOff className="h-3.5 w-3.5 text-[#85e6d3]" />
                      Video hidden · Audio first
                    </span>
                    <div className="opacity-90">
                      <AvatarArt avatarId={session.peer.avatarId} nickname={session.peer.nickname} size={112} />
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-white">Camera stays off</h2>
                    <p className="mt-1 max-w-xs text-xs text-[#e0d9ee]">
                      Zero camera frames leave your device until both people agree to mutual reveal.
                    </p>
                  </div>
                )}

                {darkScreenPaused && mutuallyRevealed && (
                  <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-[#242035]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Dark screen — billing paused
                  </div>
                )}

                {mutuallyRevealed && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="absolute right-2 top-2 z-20 h-28 w-20 rounded-2xl border border-white/25 bg-black object-cover sm:h-36 sm:w-28"
                  />
                )}

                {/* Translucent Privacy Watermark & Anti-Capture Curtain */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center p-2 opacity-40"
                >
                  <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white/80">
                    🔒 {me.publicHandle} · Protected · Screen capture blocked
                  </span>
                </div>

                {(securityShieldActive || windowBlurred) && mutuallyRevealed && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-[20px] bg-[#161124]/95 px-4 text-center backdrop-blur-xl">
                    <Shield className="h-8 w-8 text-[#85e6d3]" />
                    <p className="mt-2 text-sm font-bold text-white">Video protected</p>
                    <p className="mt-1 text-xs text-[#e0d9ee]">
                      {securityShieldActive
                        ? 'Screenshots and screen recording are restricted for privacy.'
                        : 'Tap back inside the call window to resume video.'}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center py-4">
                <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-online-ring absolute inline-flex h-full w-full rounded-full bg-[#25bb88]" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#25bb88]" />
                  </span>
                  {callAccepted ? (inFreeVibeCheck ? 'Free intro active' : 'Paid voice booth') : 'Ringing...'}
                </span>
                <div className={!callAccepted ? 'animate-float-gentle' : ''}>
                  <AvatarArt avatarId={session.peer.avatarId} nickname={session.peer.nickname} size={116} />
                </div>
                <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">{session.peer.nickname}</h2>

                {/* Soundwave Equalizer Bars */}
                <div className="my-4 flex h-7 items-center justify-center gap-1" aria-hidden="true">
                  {Array.from({ length: 17 }, (_, i) => (
                    <span
                      key={i}
                      style={{
                        height: `${8 + Math.round(Math.abs(Math.sin(i * 1.4)) * 18)}px`,
                        animationDelay: `${-i * 0.12}s`,
                      }}
                      className="animate-voice-bar w-1 rounded-full bg-[#c4b1ff]"
                    />
                  ))}
                </div>

                <p className="text-xs text-[#e0d9ee]">
                  {muted ? 'Your mic is muted' : `${topicDeck.label} · Identities & phone numbers hidden`}
                </p>
              </div>
            )}
          </div>

          {/* Gift Received Notification & One-Tap Thank-You Reactions */}
          {incomingGiftToast && (
            <div
              role="status"
              aria-live="polite"
              className="animate-modal-pop rounded-2xl border border-[#e2d9ff] bg-gradient-to-r from-[#f7f4ff] via-white to-[#fff5f0] p-3.5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="gift-3d-icon gift-3d-float flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f0edff] text-2xl">
                    {incomingGiftToast.emoji}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#242035]">
                      {incomingGiftToast.senderNickname} sent you {incomingGiftToast.giftName}
                      {incomingGiftToast.quantity > 1 ? ` ×${incomingGiftToast.quantity}` : ''}!
                    </p>
                    <p className="text-[11px] font-medium text-[#6845d7]">
                      ♥ {incomingGiftToast.giftCoins.toLocaleString()} hearts · Send a quick reaction
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss gift notification"
                  onClick={() => setIncomingGiftToast(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#706b80] hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {incomingGiftToast.reacted ? (
                <p className="mt-2 text-xs font-bold text-[#107758]">Sent reaction: {incomingGiftToast.reacted}</p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {GIFT_REACTIONS.map((reaction) => (
                    <button
                      key={reaction}
                      type="button"
                      onClick={() => sendGiftReaction(incomingGiftToast.giftName, reaction)}
                      className="btn-press rounded-full border border-[#d7ccff] bg-white px-3 py-1 text-xs font-bold text-[#5833c6] hover:bg-[#f0edff]"
                    >
                      {reaction}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Gift Thank-You Reaction Received Toast (for Gift Sender) */}
          {senderReactionToast && (
            <div
              role="status"
              aria-live="polite"
              className="animate-modal-pop flex items-center justify-between gap-2 rounded-2xl border border-[#c3eedc] bg-[#ecf8f1] px-3.5 py-2.5 text-xs font-bold text-[#107758]"
            >
              <span>{senderReactionToast.text}</span>
              <button
                type="button"
                aria-label="Close reaction notification"
                onClick={() => setSenderReactionToast(null)}
                className="rounded-full p-1 hover:bg-white/70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Incoming Audio -> Video Call Switch Request Prompt */}
          {videoSwitchStatus === 'INCOMING' && activeCallType === 'AUDIO' && (
            <div
              role="alert"
              className="animate-modal-pop rounded-2xl border-2 border-[#6845d7] bg-[#f7f4ff] p-3.5 shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#6845d7] text-white">
                  <Video className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#242035]">
                    {videoSwitchFrom?.fromNickname || session.peer.nickname} wants to switch to Video Call
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#706b80]">
                    Cameras stay hidden until both people tap Mutual Reveal.
                    {me.gender === 'MALE' && videoSwitchFrom?.videoRatePerMin
                      ? ` Video rate: ${videoSwitchFrom.videoRatePerMin}♥/min after intro.`
                      : ''}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={videoSwitchBusy}
                      onClick={() => respondVideoSwitch(true)}
                      className="btn-press flex-1 rounded-xl bg-[#6845d7] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {videoSwitchBusy ? 'Switching...' : 'Accept Video'}
                    </button>
                    <button
                      type="button"
                      disabled={videoSwitchBusy}
                      onClick={() => respondVideoSwitch(false)}
                      className="flex-1 rounded-xl border border-[#e7e4ed] bg-white px-3 py-2 text-xs font-bold text-[#242035] disabled:opacity-60"
                    >
                      Keep Audio
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {videoSwitchNotice && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-2 text-xs font-medium text-[#5833c6]">
              <span>{videoSwitchNotice}</span>
              <button
                type="button"
                aria-label="Dismiss video switch message"
                onClick={() => setVideoSwitchNotice(null)}
                className="text-[#706b80] hover:text-[#242035]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Back-button guard & Screen-capture block notice */}
          {(backGuardToast || securityShieldActive) && (
            <div
              role="status"
              aria-live="polite"
              className="animate-modal-pop rounded-2xl border border-[#6845d7]/30 bg-[#f0edff] px-3.5 py-2.5 text-center text-xs font-bold text-[#5833c6]"
            >
              {securityShieldActive
                ? 'Screen capture & screenshots are blocked during private calls.'
                : 'Call stays active — use the End button to hang up.'}
            </div>
          )}

          {/* Primary Call Upgrade / Mutual Video Reveal CTA */}
          {activeCallType === 'VIDEO' ? (
            <button
              onClick={toggleRevealConsent}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                mutuallyRevealed
                  ? 'bg-[#ffebed] text-[#b62f3d]'
                  : myRevealConsent
                    ? 'bg-[#f0edff] text-[#6845d7]'
                    : 'bg-[#6845d7] text-white'
              }`}
            >
              {mutuallyRevealed ? (
                <>
                  <EyeOff className="h-4 w-4" />
                  Hide video instantly
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  {myRevealConsent ? 'Waiting for other person to agree...' : 'Request mutual reveal'}
                </>
              )}
            </button>
          ) : isMaleCaller ? (
            <div className={`grid gap-2 ${session.peer.acceptsVideo === false ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {session.peer.acceptsVideo !== false && (
                <button
                  type="button"
                  disabled={!callAccepted || videoSwitchBusy}
                  onClick={requestVideoSwitch}
                  className={`btn-press flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                    videoSwitchStatus === 'REQUESTING'
                      ? 'border border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                      : 'bg-[#6845d7] text-white'
                  }`}
                >
                  <Video className="h-4 w-4 shrink-0" />
                  {videoSwitchStatus === 'REQUESTING' ? 'Waiting… Tap to Cancel' : 'Switch to Video'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setGiftSheetError(null);
                  setGiftSheetOpen(true);
                }}
                className="btn-press flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#e2d9ff] bg-white px-3 py-2.5 text-xs font-bold text-[#5833c6] hover:bg-[#f0edff]"
              >
                <Gift className="h-4 w-4 shrink-0 text-[#fc6149]" />
                Send a Gift
              </button>
            </div>
          ) : session.peer.acceptsVideo !== false && me.acceptsVideo !== false ? (
            <button
              type="button"
              disabled={!callAccepted || videoSwitchBusy}
              onClick={requestVideoSwitch}
              className={`btn-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                videoSwitchStatus === 'REQUESTING'
                  ? 'border border-[#6845d7]/30 bg-[#f0edff] text-[#5833c6]'
                  : 'bg-[#6845d7] text-white'
              }`}
            >
              <Video className="h-4 w-4 shrink-0" />
              {videoSwitchStatus === 'REQUESTING' ? 'Waiting… Tap to Cancel' : 'Switch to Video Call'}
            </button>
          ) : null}

          {/* Bottom Circular Action Dock (Boys: Mute, Video, Gift, Block, End | Girls: Mute, Video, Pin+Note, Block, End) */}
          <div className="grid grid-cols-5 gap-1.5 py-1 text-center sm:gap-2">
            <button onClick={toggleMute} className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] sm:text-xs">
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full transition sm:h-[52px] sm:w-[52px] ${
                  muted ? 'bg-[#6845d7] text-white' : 'bg-[#ebe8f2] text-[#242035]'
                }`}
              >
                {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </span>
              {muted ? 'Unmute' : 'Mute'}
            </button>

            {activeCallType === 'VIDEO' ? (
              <button
                onClick={mutuallyRevealed ? toggleCam : toggleRevealConsent}
                className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] sm:text-xs"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition sm:h-[52px] sm:w-[52px] ${
                    mutuallyRevealed
                      ? camOff
                        ? 'bg-[#6845d7] text-white'
                        : 'bg-[#ebe8f2] text-[#242035]'
                      : myRevealConsent
                        ? 'bg-[#6845d7] text-white'
                        : 'bg-[#ebe8f2] text-[#242035]'
                  }`}
                >
                  {mutuallyRevealed ? (
                    camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </span>
                {mutuallyRevealed ? (camOff ? 'Cam off' : 'Camera') : 'Reveal'}
              </button>
            ) : (
              <button
                type="button"
                disabled={!callAccepted || videoSwitchBusy}
                onClick={videoSwitchStatus === 'INCOMING' ? () => respondVideoSwitch(true) : requestVideoSwitch}
                className="relative flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] disabled:opacity-50 sm:text-xs"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition sm:h-[52px] sm:w-[52px] ${
                    videoSwitchStatus === 'INCOMING'
                      ? 'animate-pulse bg-[#107758] text-white'
                      : videoSwitchStatus === 'REQUESTING'
                        ? 'bg-[#6845d7] text-white'
                        : 'bg-[#ebe8f2] text-[#242035]'
                  }`}
                >
                  <Video className="h-5 w-5" />
                </span>
                {videoSwitchStatus === 'INCOMING' ? 'Accept' : 'Video'}
              </button>
            )}

            {isMaleCaller && (
              <button
                type="button"
                onClick={() => {
                  setGiftSheetError(null);
                  setGiftSheetOpen(true);
                }}
                className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] sm:text-xs"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition sm:h-[52px] sm:w-[52px] ${
                    giftSheetOpen ? 'bg-[#6845d7] text-white' : 'bg-[#fff2eb] text-[#d64e32]'
                  }`}
                >
                  <Gift className="h-5 w-5" />
                </span>
                Gift
              </button>
            )}

            {me.gender === 'FEMALE' && (
              <button
                type="button"
                onClick={() => setNoteOpen(true)}
                className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] sm:text-xs"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition sm:h-[52px] sm:w-[52px] ${
                    noteOpen || pinNote.trim()
                      ? 'bg-[#6845d7] text-white'
                      : 'bg-[#f0edff] text-[#5833c6]'
                  }`}
                >
                  <Pin className={`h-5 w-5 ${favorited ? 'rotate-45 fill-current' : ''}`} />
                </span>
                Pin+Note
              </button>
            )}

            <button
              onClick={() => setBlockConfirmOpen(true)}
              className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#242035] sm:text-xs"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ebe8f2] text-[#242035] sm:h-[52px] sm:w-[52px]">
                <Ban className="h-5 w-5" />
              </span>
              Block
            </button>

            <button onClick={hangup} className="flex flex-col items-center gap-1.5 text-[11px] font-bold text-[#b62f3d] sm:text-xs">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#d63647] text-white sm:h-[52px] sm:w-[52px]">
                <PhoneOff className="h-5 w-5" />
              </span>
              End
            </button>
          </div>

          {/* Warm Peach "Two Takes" Icebreaker Deck */}
          {activeCard && (
            <div className="rounded-[20px] bg-[#ffe6d7] p-4 text-[#4b2331]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#973e2d]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Two takes · {topicDeck.label}
                </span>
                <button
                  type="button"
                  onClick={nextIcebreaker}
                  aria-label="Another prompt"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#242035] hover:bg-white/80"
                  title="Another prompt"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
              <h3 lang={showMalayalam ? 'ml' : 'en'} className="mt-1.5 text-base font-bold leading-snug text-[#242035]">
                {showMalayalam ? activeCard.malayalam : activeCard.text}
              </h3>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[#812e32]">
                <button onClick={() => setTwoTakeOpen(true)} className="hover:underline">
                  Play either / or →
                </button>
                <button
                  onClick={() => setShowMalayalam((v) => !v)}
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <Languages className="h-3.5 w-3.5" />
                  {showMalayalam ? 'English' : 'Malayalam'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Two Takes Either/Or Voting Sheet */}
      {twoTakeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#242035]">Two takes</h3>
              <button
                type="button"
                aria-label="Close two takes"
                onClick={() => setTwoTakeOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 rounded-2xl bg-[#f0edff] p-3.5 text-xs leading-relaxed text-[#242035]">
              Pick one privately. Choices appear once both of you vote — take 30 seconds each to explain why!
            </div>
            <div className="mt-4 space-y-2.5">
              {topicDeck.eitherOr.map((choice, i) => (
                <button
                  key={choice}
                  onClick={() => submitTwoTakePick(i)}
                  className={`w-full rounded-2xl px-4 py-3 text-sm font-bold transition ${
                    myPick === i ? 'bg-[#6845d7] text-white' : 'bg-[#f0edff] text-[#5833c6] hover:brightness-95'
                  }`}
                >
                  {choice}
                </button>
              ))}
            </div>
            {(myPick !== null || peerPick !== null) && (
              <div className="mt-4 rounded-2xl border border-[#e7e4ed] bg-white p-3.5 text-xs">
                <p>
                  <span className="font-bold">You:</span> {myPick !== null ? topicDeck.eitherOr[myPick] : 'Picking...'}
                </p>
                <p className="mt-1">
                  <span className="font-bold">{session.peer.nickname}:</span>{' '}
                  {myPick !== null && peerPick !== null
                    ? topicDeck.eitherOr[peerPick]
                    : peerPick !== null
                      ? 'Picked! Choose yours to reveal'
                      : 'Waiting for vote...'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Block Modal */}
      {blockConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#242035]">Block {session.peer.nickname}?</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#706b80]">
              This ends the call immediately and prevents future matches or reconnect invites with this account.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={quickBlockPeer}
                className="w-full rounded-2xl bg-[#ffebed] py-3 text-sm font-bold text-[#b62f3d]"
              >
                Block & end call
              </button>
              <button
                onClick={() => setBlockConfirmOpen(false)}
                className="w-full rounded-2xl bg-[#f0edff] py-3 text-sm font-bold text-[#5833c6]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitSafetyReport}
            className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#b62f3d]">Report & Block {session.peer.nickname}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#706b80]">
              Submitting immediately stops the call & billing, blocks this user, and routes a safety case to moderation.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mt-4 w-full rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-3 text-sm outline-none focus:border-[#6845d7]"
            >
              <option>Inappropriate or sexual conduct</option>
              <option>Abusive language or harassment</option>
              <option>Asking for phone number / external payment scam</option>
              <option>Possible underage concern</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              placeholder="Optional context..."
              className="mt-3 w-full rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#6845d7]"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="flex-1 rounded-2xl bg-[#f0edff] py-3 text-sm font-bold text-[#5833c6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="flex-1 rounded-2xl bg-[#d63647] py-3 text-sm font-bold text-white"
              >
                {submittingReport ? 'Ending...' : 'End & Report'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* In-Call Quick Coin Top-Up Drawer */}
      {topUpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201635]/55 p-4 backdrop-blur-sm">
          <div className="animate-modal-pop max-h-[88vh] w-full max-w-sm space-y-4 overflow-y-auto overscroll-contain rounded-[25px] bg-[#fbfaf8] p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#242035]">Quick Heart Top-Up</h3>
                <p className="text-xs text-[#706b80]">Add hearts without leaving your call ({remainingCoins} ♥ now)</p>
              </div>
              <button
                type="button"
                aria-label="Close top-up drawer"
                onClick={() => setTopUpOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {topUpMsg && <p className="rounded-xl bg-[#ffebed] px-3 py-2 text-xs font-bold text-[#b62f3d]">{topUpMsg}</p>}

            <div className="space-y-2">
              {quickPacks.slice(0, 4).map((pack) => (
                <div
                  key={pack.id}
                  className="flex items-center justify-between rounded-2xl border border-[#e7e4ed] bg-white px-4 py-3"
                >
                  <div>
                    <p className="text-base font-extrabold text-[#242035] tabular-nums">❤️ {pack.totalCoins} Hearts</p>
                    <p className="text-xs font-semibold text-[#6e6782]">
                      {pack.title}
                      {typeof pack.originalPriceInr === 'number' && pack.originalPriceInr > pack.priceInr && (
                        <span className="ml-2 text-[#948da6] line-through tabular-nums">₹{pack.originalPriceInr}</span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={buyingPackId === pack.id}
                    onClick={() => quickBuyCoinsInCall(pack)}
                    className="btn-press rounded-xl bg-[#242035] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {buyingPackId === pack.id ? 'Adding...' : `₹${pack.priceInr}`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pin & Private Note Modal (Girls only) */}
      {me.gender === 'FEMALE' && noteOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#201635]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form
            onSubmit={savePinNote}
            className="animate-modal-pop w-full max-w-md space-y-3 rounded-t-[26px] bg-[#fbfaf8] p-5 shadow-2xl sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#242035]">
                  {me.gender === 'FEMALE' ? `Pin & Note · ${session.peer.nickname}` : `Private Note · ${session.peer.nickname}`}
                </h3>
                <p className="text-xs text-[#706b80]">
                  Only visible to you in your {me.gender === 'FEMALE' ? 'Pin' : 'Favorites'} tab.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close note dialog"
                onClick={() => setNoteOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              value={pinNote}
              onChange={(e) => setPinNote(e.target.value)}
              rows={3}
              maxLength={240}
              placeholder="Write a personal note (e.g. Friendly, likes movie talks, prefers night calls)..."
              className="w-full rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#6845d7]"
            />

            {pinNoteSavedMsg && (
              <p className="rounded-xl bg-[#ecf8f1] px-3 py-1.5 text-xs font-bold text-[#107758]">{pinNoteSavedMsg}</p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={toggleFavoriteInCall}
                className={`flex-1 rounded-2xl py-2.5 text-xs font-bold ${
                  favorited ? 'bg-[#ffebed] text-[#b62f3d]' : 'border border-[#e7e4ed] bg-white text-[#242035]'
                }`}
              >
                {favorited ? (me.gender === 'FEMALE' ? 'Unpin' : 'Unfavourite') : me.gender === 'FEMALE' ? 'Pin only' : 'Fav only'}
              </button>
              <button
                type="submit"
                disabled={pinNoteSaving}
                className="btn-press flex-[1.5] rounded-2xl bg-[#6845d7] py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {pinNoteSaving ? 'Saving...' : me.gender === 'FEMALE' ? 'Pin & Save Note' : 'Save Note'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Simplified Boys-Only 3D Gifting Sheet */}
      {isMaleCaller && giftSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#201635]/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="animate-modal-pop flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-[#fbfaf8] shadow-2xl sm:rounded-[28px]">
            <div className="flex items-center justify-between border-b border-[#e7e4ed] bg-white px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-[#242035]">🎁 Send a Gift</h3>
                <div className="mt-0.5 flex items-center gap-2 text-xs">
                  <span className="font-bold text-[#6845d7] tabular-nums">♥ {myCoinBalance.toLocaleString()} hearts</span>
                  <button
                    type="button"
                    onClick={() => {
                      setGiftSheetOpen(false);
                      setTopUpOpen(true);
                    }}
                    className="rounded-full bg-[#f0edff] px-2 py-0.5 text-[11px] font-bold text-[#5833c6]"
                  >
                    + Top up
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleDisableAnimationsSetting}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    disableGiftAnimations ? 'bg-[#ffebed] text-[#b62f3d]' : 'bg-[#ecf8f1] text-[#107758]'
                  }`}
                >
                  {disableGiftAnimations ? 'Anim: Off' : 'Anim: On'}
                </button>
                <button
                  type="button"
                  aria-label="Close gift drawer"
                  onClick={() => setGiftSheetOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e7e4ed] bg-[#fbfaf8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3.5">
              <div className="grid grid-cols-4 gap-2">
                {RICH_GIFTS.map((g) => {
                  const isSelected = selectedGiftName === g.name;
                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => {
                        setSelectedGiftName(g.name);
                        setGiftSheetError(null);
                      }}
                      className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition ${
                        isSelected
                          ? 'border-[#6845d7] bg-[#f4f0ff] ring-2 ring-[#6845d7]/20'
                          : 'border-[#e7e4ed] bg-white hover:border-[#c8bcf6]'
                      }`}
                    >
                      <span
                        className={`gift-3d-icon text-3xl leading-none ${
                          isSelected && !disableGiftAnimations ? 'gift-3d-float' : ''
                        }`}
                      >
                        {g.emoji}
                      </span>
                      <span className="mt-1.5 text-[11px] font-bold text-[#242035]">{g.name}</span>
                      <span className="mt-0.5 text-[11px] font-bold text-[#6845d7] tabular-nums">
                        ♥ {g.coins.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e7e4ed] bg-white px-3.5 py-2.5">
                <span className="text-xs font-bold text-[#242035]">Quantity</span>
                <div className="flex items-center gap-1.5">
                  {([1, 5, 10, 20] as const).map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => {
                        setGiftQuantity(qty);
                        setGiftSheetError(null);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold tabular-nums transition ${
                        giftQuantity === qty ? 'bg-[#6845d7] text-white' : 'bg-[#f4f2f9] text-[#242035]'
                      }`}
                    >
                      ×{qty}
                    </button>
                  ))}
                </div>
              </div>

              {giftSheetError && (
                <p className="rounded-xl bg-[#ffebed] px-3 py-2 text-xs font-bold text-[#b62f3d]">{giftSheetError}</p>
              )}
            </div>

            <div className="border-t border-[#e7e4ed] bg-white p-4">
              {insufficientGiftCoins ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-amber-50 p-3 text-xs">
                  <span className="font-bold text-amber-900">
                    Need {(totalGiftCoins - myCoinBalance).toLocaleString()} more hearts
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGiftSheetOpen(false);
                      setTopUpOpen(true);
                    }}
                    className="btn-press shrink-0 rounded-xl bg-[#6845d7] px-3 py-1.5 font-bold text-white"
                  >
                    Add Hearts
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={giftSending}
                  onClick={() => sendGift(selectedGiftObj.name, selectedGiftObj.coins, giftQuantity)}
                  className="btn-press flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6845d7] py-3.5 text-sm font-bold text-white disabled:opacity-60"
                >
                  {giftSending ? 'Sending...' : `🟣 Send Gift — ${totalGiftCoins.toLocaleString()} Hearts`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
