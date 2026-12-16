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
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Pin,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { Socket } from 'socket.io-client';
import { AvatarArt } from '@/components/AvatarArt';
import { ActiveCallSession, apiFetch, CallEndSummary, getApiUrl, SelfProfile } from '@/lib/api';
import { containsRestrictedContactInfo, getTopicDeck } from '@/lib/prompts';

interface ChatItem {
  id: string;
  senderNickname: string;
  messageType: 'TEXT' | 'GIFT' | 'ICEBREAKER';
  content: string;
  giftCoins?: number;
  isMine?: boolean;
}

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

const GIFTS = [
  { name: 'Rose', coins: 10 },
  { name: 'Chaya', coins: 25 },
  { name: 'Star', coins: 50 },
  { name: 'Crown', coins: 100 },
];

const GIFT_EMOJI: Record<string, string> = {
  Rose: '🌹',
  Chaya: '☕',
  Star: '⭐',
  Crown: '👑',
};

interface QuickPack {
  id: string;
  title: string;
  totalCoins: number;
  priceInr: number;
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
  const [camOff, setCamOff] = useState(true);
  const [myRevealConsent, setMyRevealConsent] = useState(false);
  const myRevealRef = useRef(false);
  const [mutuallyRevealed, setMutuallyRevealed] = useState(false);
  const [mediaStatus, setMediaStatus] = useState('Connecting audio booth...');
  const [needsPlayTap, setNeedsPlayTap] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const [videoCover, setVideoCover] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatWarning, setChatWarning] = useState('Please keep contact and payment details private.');
  const [chatError, setChatError] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([]);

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
  const coinsSpentRef = useRef(0);
  const hostEarnedRef = useRef(0);
  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;
  const onBalanceChangeRef = useRef(onBalanceChange);
  onBalanceChangeRef.current = onBalanceChange;

  const finishCall = useCallback(
    (reason?: string) => {
      if (endedRef.current) return;
      endedRef.current = true;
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
        callType: session.callType,
        topic: session.topic || topicDeck.topic,
        language: session.language || 'ml',
        peer: session.peer,
        durationSeconds: elapsedRef.current,
        coinsSpent: coinsSpentRef.current,
        hostEarnedPaise: hostEarnedRef.current,
        freeVibeCheckSeconds: session.freeVibeCheckSeconds,
        reason,
      });
    },
    [session.callId, session.callType, session.topic, session.language, session.peer, session.freeVibeCheckSeconds, topicDeck.topic]
  );

  const endCallOnServer = useCallback(
    async (reason: 'USER_ENDED' | 'PEER_DISCONNECTED' | 'REJECTED', keepalive = false) => {
      try {
        await fetch(`${getApiUrl()}/api/calls/${session.callId}/end`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
          keepalive,
          cache: 'no-store',
        });
      } catch {
        // Ignore cleanup fetch failure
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

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  // Keep screen awake + MediaSession + keep AUDIO alive when screen turns off,
  // while immediately withdrawing video reveal on backgrounding (PDF page 9)
  useEffect(() => {
    let active = true;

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

    requestWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Call with ${session.peer.nickname}`,
          artist: 'Webtooliner Private Booth',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore
      }
    }

    const handleVisibility = () => {
      if (!active) return;
      if (document.hidden && session.callType === 'VIDEO' && myRevealRef.current) {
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
      } else if (document.visibilityState === 'visible') {
        requestWakeLock();
        lkRoomRef.current?.localParticipant.setMicrophoneEnabled(!mutedRef.current).catch(() => undefined);
        remoteVideoRef.current?.play().catch(() => undefined);
        remoteAudioRef.current?.play().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // Ignore
        }
      }
    };
  }, [session.peer.nickname, session.callType, session.callId, token]);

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
    if (session.callType !== 'VIDEO') return;
    const enable = mutuallyRevealed;
    setCamOff(!enable);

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
    }

    if (!enable) {
      setDarkScreenPaused(false);
    }
  }, [mutuallyRevealed, session.callType]);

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
          const room = new Room();
          lkRoomRef.current = room;

          room.on(RoomEvent.TrackSubscribed, (track) => {
            setCallAccepted(true);
            if (track.kind === Track.Kind.Video && remoteVideoRef.current) {
              track.attach(remoteVideoRef.current);
              setMediaStatus('LiveKit HD Video Ready');
            }
            if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
              track.attach(remoteAudioRef.current);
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
          await room.localParticipant.setMicrophoneEnabled(true);
          // Do not publish camera until mutual reveal consent!
          await room.localParticipant.setCameraEnabled(false).catch(() => undefined);
          if (!cancelled) {
            setMediaStatus(session.callType === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected (encrypted)');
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

          if (session.callType === 'VIDEO' && remoteVideoRef.current) {
            if (remoteVideoRef.current.srcObject !== rStream) {
              remoteVideoRef.current.srcObject = rStream;
            }
            remoteVideoRef.current.muted = false;
            remoteVideoRef.current.volume = 1;
            remoteVideoRef.current.play().catch(() => setNeedsPlayTap(true));
          } else if (remoteAudioRef.current) {
            if (remoteAudioRef.current.srcObject !== rStream) {
              remoteAudioRef.current.srcObject = rStream;
            }
            remoteAudioRef.current.muted = false;
            remoteAudioRef.current.volume = 1;
            remoteAudioRef.current.play().catch(() => setNeedsPlayTap(true));
          }
          setMediaStatus(session.callType === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected');
        };

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            setMediaStatus(session.callType === 'VIDEO' ? 'Voice active · Camera hidden' : 'Voice connected');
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

    const onChat = (msg: ChatItem & { callId: string }) => {
      if (msg.callId === session.callId) {
        setMessages((prev) => [...prev, msg]);
        if (!chatOpenRef.current) setUnreadChat((c) => c + 1);
      }
    };

    const onGift = (gift: { callId: string; giftName: string; giftCoins: number; senderNickname: string }) => {
      if (gift.callId === session.callId) {
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            senderNickname: gift.senderNickname,
            messageType: 'GIFT',
            content: `Sent ${gift.giftName} (${gift.giftCoins} coins)`,
          },
        ]);
        triggerGiftBurst(gift.giftName, gift.senderNickname);
        if (!chatOpenRef.current) setUnreadChat((c) => c + 1);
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
        elapsedRef.current = 0;
        setElapsedSeconds(0);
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
      elapsedRef.current = data.durationSeconds;
      if (typeof data.totalCoinsCharged === 'number') {
        coinsSpentRef.current = data.totalCoinsCharged;
        setCoinsSpent(data.totalCoinsCharged);
      }
      hostEarnedRef.current = data.hostEarnedPaiseTotal;
      setElapsedSeconds(data.durationSeconds);
      setInFreeVibeCheck(data.inFreeVibeCheck);
      setRemainingCoins(data.callerCoinBalance);
      setSessionEarnedPaise(data.hostEarnedPaiseTotal);
      if (me.gender === 'MALE') {
        onBalanceChangeRef.current(data.callerCoinBalance);
      }
    };

    const onEnded = (data: { callId: string; reason?: string }) => {
      if (data.callId === session.callId) {
        finishCall(data.reason);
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
    socket.on('call:chat-message', onChat);
    socket.on('call:gift-received', onGift);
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
      socket.off('call:chat-message', onChat);
      socket.off('call:gift-received', onGift);
      socket.off('call:icebreaker', onIcebreaker);
      socket.off('call:twotake', onTwoTake);
      socket.off('call:ended', onEnded);
      socket.off('call:force-ended', onEnded);
      socket.off('call:rejected', onRejected);
    };
  }, [socket, session.callId, session.peer.id, session.isInitiator, me.gender, finishCall, triggerGiftBurst]);

  // Soft 60-second low-balance warning chime for paid callers
  useEffect(() => {
    const minRate = session.ratePerMin ?? 120;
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
  }, [me.gender, callAccepted, inFreeVibeCheck, remainingCoins, session.ratePerMin]);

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
          elapsedRef.current = statusRes.durationSeconds;
          setElapsedSeconds(statusRes.durationSeconds);
        } else if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
          finishCall(statusRes.endReason || 'PEER_ENDED');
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
    const coinsPerSec = Math.max(1, Math.round((session.ratePerMin ?? 120) / 60));

    const timer = setInterval(() => {
      if (endedRef.current) return;
      setElapsedSeconds((prev) => {
        const next = prev + 1;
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
          elapsedRef.current = res.durationSeconds;
          coinsSpentRef.current = res.totalCoinsCharged;
          hostEarnedRef.current = res.hostEarnedPaiseTotal;
          setElapsedSeconds(res.durationSeconds);
          setInFreeVibeCheck(res.inFreeVibeCheck);
          setCoinsSpent(res.totalCoinsCharged);
          setRemainingCoins(res.callerCoinBalance);
          setSessionEarnedPaise(res.hostEarnedPaiseTotal);
          if (me.gender === 'MALE') {
            onBalanceChangeRef.current(res.callerCoinBalance);
          }
          if (res.shouldTerminate) {
            finishCall(res.terminateReason || 'ENDED');
          }
        } else {
          const statusRes = await apiFetch<{
            status: string;
            durationSeconds: number;
            inFreeVibeCheck: boolean;
            callerCoinBalance: number;
            hostEarnedPaiseTotal: number;
            endReason?: string;
          }>(`/api/calls/${session.callId}/status`, {}, token);
          if (endedRef.current) return;
          elapsedRef.current = statusRes.durationSeconds;
          hostEarnedRef.current = statusRes.hostEarnedPaiseTotal;
          setElapsedSeconds(statusRes.durationSeconds);
          setInFreeVibeCheck(statusRes.inFreeVibeCheck);
          setRemainingCoins(statusRes.callerCoinBalance);
          setSessionEarnedPaise(statusRes.hostEarnedPaiseTotal);
          if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
            finishCall(statusRes.endReason || 'ENDED');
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
    session.ratePerMin,
    me.gender,
    token,
    finishCall,
  ]);

  // Anti-Dark-Screen Guard (runs only when video is actually mutually revealed)
  useEffect(() => {
    if (session.callType !== 'VIDEO' || !mutuallyRevealed) {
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
  }, [session.callType, mutuallyRevealed]);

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

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    if (containsRestrictedContactInfo(text)) {
      setChatWarning('Message held: phone numbers, @handles, links, and UPI IDs stay hidden.');
      setChatError(true);
      return;
    }
    setChatError(false);
    setChatWarning('Please keep contact and payment details private.');
    setChatInput('');
    try {
      const res = await apiFetch<{ message: ChatItem }>(
        `/api/calls/${session.callId}/chat`,
        { method: 'POST', body: JSON.stringify({ content: text }) },
        token
      );
      setMessages((prev) => [...prev, { ...res.message, isMine: true }]);
    } catch (err) {
      setChatWarning(err instanceof Error ? err.message : 'Message could not be sent');
      setChatError(true);
    }
  }

  async function sendGift(giftName: string, giftCoins: number) {
    try {
      const res = await apiFetch<{ senderBalance: number }>(
        `/api/calls/${session.callId}/gift`,
        { method: 'POST', body: JSON.stringify({ giftName, giftCoins }) },
        token
      );
      onBalanceChangeRef.current(res.senderBalance);
      setRemainingCoins(res.senderBalance);
      triggerGiftBurst(giftName, me.nickname);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          senderNickname: me.nickname,
          messageType: 'GIFT',
          content: `Sent ${giftName} (${giftCoins}c)`,
          isMine: true,
        },
      ]);
    } catch (err) {
      setChatWarning(err instanceof Error ? err.message : 'Gift failed');
      setChatError(true);
    }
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
    socket?.emit('call:end', { callId: session.callId });
    const req = endCallOnServer('USER_ENDED', true);
    await Promise.race([req, new Promise((resolve) => setTimeout(resolve, 1200))]);
    finishCall('USER_ENDED');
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
  const ratePerMin = session.ratePerMin ?? 120;

  return (
    <div className="animate-page-enter fixed inset-0 z-50 flex flex-col bg-[#fbfaf8] text-[#242035]">
      <audio ref={remoteAudioRef} autoPlay />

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
                Free preview: {vibeRemaining}s left · {me.gender === 'MALE' ? `${ratePerMin}c/min after` : 'Earning active after 15s'}
              </span>
            ) : me.gender === 'MALE' ? (
              <span className="tabular-nums">
                Paid time · Spent {coinsSpent}c · Bal: {remainingCoins}c
              </span>
            ) : (
              <span className="tabular-nums">Paid session · +₹{(sessionEarnedPaise / 100).toFixed(2)} accrued</span>
            )}
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-[#242035] tabular-nums">
              {mm}:{ss}
            </span>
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
                Low balance ({remainingCoins}c left, &lt;1 min) — top up to keep talking
              </span>
              <button
                type="button"
                onClick={() => setTopUpOpen(true)}
                className="btn-press shrink-0 rounded-xl bg-[#6845d7] px-3 py-1.5 font-bold text-white"
              >
                + Add Coins
              </button>
            </div>
          )}

          {/* Deep Plum Central Call Booth (Matching Prototype Screen) */}
          <div className="relative overflow-hidden rounded-[27px] bg-[#242035] px-4 py-6 text-center text-white">
            {giftBurst && (
              <div className="animate-modal-pop pointer-events-none absolute inset-x-4 top-4 z-30 flex flex-col items-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#fff4b5]/40 bg-[#2d1e4d]/95 px-4 py-2 shadow-xl backdrop-blur">
                  <span className="text-2xl leading-none">{giftBurst.emoji}</span>
                  <span className="text-xs font-bold text-[#fff4b5]">
                    {giftBurst.name} from {giftBurst.from}!
                  </span>
                </div>
              </div>
            )}
            {session.callType === 'VIDEO' ? (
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

          {/* Consent-Controlled Video Reveal CTA */}
          {session.callType === 'VIDEO' && (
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
          )}

          {/* Bottom Circular Action Dock (Prototype Style) */}
          <div className="grid grid-cols-5 gap-2 py-1 text-center">
            <button onClick={toggleMute} className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#242035]">
              <span
                className={`flex h-[52px] w-[52px] items-center justify-center rounded-full transition ${
                  muted ? 'bg-[#6845d7] text-white' : 'bg-[#ebe8f2] text-[#242035]'
                }`}
              >
                {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </span>
              {muted ? 'Unmute' : 'Mute'}
            </button>

            {session.callType === 'VIDEO' && mutuallyRevealed ? (
              <button onClick={toggleCam} className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#242035]">
                <span
                  className={`flex h-[52px] w-[52px] items-center justify-center rounded-full ${
                    camOff ? 'bg-[#6845d7] text-white' : 'bg-[#ebe8f2] text-[#242035]'
                  }`}
                >
                  {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                </span>
                {camOff ? 'Cam off' : 'Camera'}
              </button>
            ) : (
              <button
                onClick={nextIcebreaker}
                className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#242035]"
              >
                <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#ebe8f2] text-[#242035]">
                  <Sparkles className="h-5 w-5" />
                </span>
                Prompt
              </button>
            )}

            <button
              onClick={() => {
                setChatOpen((v) => !v);
                setUnreadChat(0);
              }}
              className="relative flex flex-col items-center gap-1.5 text-xs font-bold text-[#242035]"
            >
              <span
                className={`flex h-[52px] w-[52px] items-center justify-center rounded-full ${
                  chatOpen ? 'bg-[#6845d7] text-white' : 'bg-[#ebe8f2] text-[#242035]'
                }`}
              >
                <MessageCircle className="h-5 w-5" />
              </span>
              {unreadChat > 0 && !chatOpen && (
                <span className="absolute right-2 top-0 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#fc6149] px-1 text-[10px] font-bold text-white">
                  {unreadChat}
                </span>
              )}
              Chat
            </button>

            <button
              onClick={() => setBlockConfirmOpen(true)}
              className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#242035]"
            >
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#ebe8f2] text-[#242035]">
                <Ban className="h-5 w-5" />
              </span>
              Block
            </button>

            <button onClick={hangup} className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#b62f3d]">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#d63647] text-white">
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

          {/* Inline Chat & Virtual Gifts Sheet */}
          {chatOpen && (
            <div className="rounded-[21px] border border-[#e7e4ed] bg-white p-4">
              <div className="flex items-center justify-between border-b border-[#e7e4ed] pb-2.5">
                <span className="text-sm font-bold text-[#242035]">Live Alias Chat & Gifts</span>
                <div className="flex items-center gap-3">
                  {messages.length > 0 && (
                    <button
                      onClick={() => setMessages([])}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#6845d7] hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}
                  <button onClick={() => setChatOpen(false)} className="text-xs font-bold text-[#706b80]">
                    Close
                  </button>
                </div>
              </div>

              <div className="my-3 flex max-h-48 flex-col gap-2 overflow-y-auto overscroll-contain text-xs">
                {messages.length === 0 && (
                  <p className="py-4 text-center text-[#706b80]">Say hello! Contact numbers & UPI links are filtered automatically.</p>
                )}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 leading-relaxed ${
                      m.messageType === 'GIFT'
                        ? 'self-center bg-[#f0edff] font-bold text-[#6845d7]'
                        : m.isMine
                          ? 'self-end rounded-br-sm bg-[#6845d7] text-white'
                          : 'self-start rounded-bl-sm bg-[#efebf5] text-[#242035]'
                    }`}
                  >
                    {!m.isMine && m.messageType !== 'GIFT' && (
                      <span className="mr-1 font-bold">{m.senderNickname}:</span>
                    )}
                    {m.content}
                  </div>
                ))}
              </div>

              <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
                {GIFTS.map((g) => (
                  <button
                    key={g.name}
                    onClick={() => sendGift(g.name, g.coins)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e7e4ed] bg-[#fbfaf8] px-3 py-1.5 text-[11px] font-bold text-[#242035] hover:bg-[#f0edff] hover:text-[#6845d7]"
                  >
                    <Gift className="h-3 w-3 text-[#fc6149]" />
                    {g.name} ({g.coins}c)
                  </button>
                ))}
              </div>

              <p role="status" aria-live="polite" className={`mb-1.5 text-[11px] font-medium ${chatError ? 'text-[#b62f3d]' : 'text-[#706b80]'}`}>
                {chatWarning}
              </p>
              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  aria-label="Message input"
                  value={chatInput}
                  maxLength={240}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Say something…"
                  className="min-w-0 flex-1 rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] px-3.5 py-2.5 text-sm outline-none focus:border-[#6845d7]"
                />
                <button
                  type="submit"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#6845d7] text-white"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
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
                <h3 className="text-lg font-bold text-[#242035]">Quick Coin Top-Up</h3>
                <p className="text-xs text-[#706b80]">Add coins without leaving your call ({remainingCoins}c now)</p>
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
                    <p className="text-sm font-bold text-[#242035]">{pack.title}</p>
                    <p className="text-xs font-bold text-[#6845d7] tabular-nums">{pack.totalCoins} coins</p>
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
    </div>
  );
}
