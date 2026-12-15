'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Gift,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  ShieldAlert,
  Sparkles,
  Video,
  VideoOff,
} from 'lucide-react';
import { Socket } from 'socket.io-client';
import { ActiveCallSession, apiFetch, getApiUrl, SelfProfile } from '@/lib/api';

interface ChatItem {
  id: string;
  senderNickname: string;
  messageType: 'TEXT' | 'GIFT' | 'ICEBREAKER';
  content: string;
  giftCoins?: number;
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
  onBalanceChange: (newCoins: number) => void;
  onCallEnded: (reason?: string) => void;
}

const GIFTS = [
  { name: 'Rose', coins: 10 },
  { name: 'Chaya', coins: 25 },
  { name: 'Star', coins: 50 },
  { name: 'Crown', coins: 100 },
];

export default function ActiveCallStage({ session, me, token, socket, onBalanceChange, onCallEnded }: Props) {
  const [callAccepted, setCallAccepted] = useState(
    !session.isInitiator || session.callStatus === 'ACTIVE'
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(session.durationSeconds ?? 0);
  const [inFreeVibeCheck, setInFreeVibeCheck] = useState(
    (session.durationSeconds ?? 0) <= session.freeVibeCheckSeconds
  );
  const [darkScreenPaused, setDarkScreenPaused] = useState(false);
  const [remainingCoins, setRemainingCoins] = useState(me.coinBalance);
  const [sessionEarnedPaise, setSessionEarnedPaise] = useState(0);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [camOff, setCamOff] = useState(session.callType === 'AUDIO');
  const [myRevealConsent, setMyRevealConsent] = useState(false);
  const [mutuallyRevealed, setMutuallyRevealed] = useState(false);
  const [mediaStatus, setMediaStatus] = useState('Connecting media...');
  const [needsPlayTap, setNeedsPlayTap] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [showIcebreaker, setShowIcebreaker] = useState(true);
  const [videoCover, setVideoCover] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [icebreakers, setIcebreakers] = useState<IcebreakerCard[]>([]);
  const [activeCard, setActiveCard] = useState<IcebreakerCard | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate behavior');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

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
  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;
  const onBalanceChangeRef = useRef(onBalanceChange);
  onBalanceChangeRef.current = onBalanceChange;

  const finishCall = useCallback((reason?: string) => {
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
    onCallEndedRef.current(reason);
  }, []);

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
        // Ignore network errors during hangup cleanup
      }
    },
    [session.callId, token]
  );

  // Ensure unexpected tab close / refresh notifies backend & peer immediately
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

  // Keep screen awake + active MediaSession + recover audio/mic when returning from background/lock
  useEffect(() => {
    let active = true;

    async function acquireWakeLock() {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && active) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // WakeLock unsupported or denied on this browser
      }
    }

    acquireWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Call with ${session.peer.nickname}`,
          artist: 'Live Encrypted Call',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore unsupported MediaSession metadata
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquireWakeLock();
        localStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = !mutedRef.current;
        });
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
  }, [session.peer.nickname]);

  // Fetch Icebreaker prompt cards
  useEffect(() => {
    apiFetch<{ cards: IcebreakerCard[] }>('/api/calls/icebreakers')
      .then((res) => {
        setIcebreakers(res.cards);
        if (res.cards.length > 0) setActiveCard(res.cards[0]);
      })
      .catch(() => undefined);
  }, []);

  // Connect media (LiveKit SFU in production OR WebRTC P2P Socket.IO relay locally)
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
      if (!socket) return;
      if (pc.signalingState !== 'stable') return;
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
              setMediaStatus('LiveKit HD Connected');
            }
            if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
              track.attach(remoteAudioRef.current);
              setMediaStatus('LiveKit Audio Connected');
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
          if (session.callType === 'VIDEO') {
            await room.localParticipant.setCameraEnabled(true);
            const camPub = Array.from(room.localParticipant.videoTrackPublications.values())[0];
            if (camPub?.track && localVideoRef.current) {
              camPub.track.attach(localVideoRef.current);
            }
          }
          if (!cancelled) setMediaStatus('Connected (Encrypted SFU)');
          return;
        }

        // WebRTC P2P Relay with configured STUN + TURN servers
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
          setMediaStatus('Connected');
        };

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            setMediaStatus('Connected');
          } else if (pc.iceConnectionState === 'checking') {
            setMediaStatus('Connecting network...');
          } else if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
            setMediaStatus('NAT blocked — configure TURN or LiveKit Cloud');
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') setMediaStatus('Connected');
          else if (pc.connectionState === 'failed') setMediaStatus('Connection failed — configure TURN or LiveKit Cloud');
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

        const audioConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        };
        const constraints = {
          audio: audioConstraints,
          video: session.callType === 'VIDEO' ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        };
        // Fallback to audio-only if camera is already in use by another browser tab on the same PC
        let stream = await navigator.mediaDevices.getUserMedia(constraints).catch(() => null);
        if (!stream && session.callType === 'VIDEO') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false }).catch(() => null);
        }
        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        if (stream) {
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
        setMediaStatus(stream ? 'Connecting peer...' : 'Receive-only mode (cam/mic busy)');

        if (session.isInitiator && socket) {
          pendingReadyRef.current = false;
          await sendOffer(pc);
        } else if (socket) {
          if (pendingOfferRef.current) {
            const bufferedOffer = pendingOfferRef.current;
            pendingOfferRef.current = null;
            await acceptOfferAndReply(pc, bufferedOffer);
          } else {
            socket.emit('webrtc:ready', {
              toUserId: session.peer.id,
              callId: session.callId,
            });
          }
        }
      } catch {
        setMediaStatus('Call active (Audio/Chat ready)');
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
    socket,
    token,
    endCallOnServer,
    finishCall,
  ]);

  // Socket events for WebRTC signaling, chat, gifts, reveal, icebreakers, force-end
  useEffect(() => {
    if (!socket) return;

    const onReady = async (data: { callId: string }) => {
      if (data.callId !== session.callId || !session.isInitiator) return;
      if (!localMediaReadyRef.current || !pcRef.current) {
        pendingReadyRef.current = true;
        return;
      }
      const pc = pcRef.current;
      // Only send a fresh offer if we haven't connected yet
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
      }
    };

    const onChat = (msg: ChatItem & { callId: string }) => {
      if (msg.callId === session.callId) {
        setMessages((prev) => [...prev, msg]);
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
      }
    };

    const onIcebreaker = (data: { callId: string; card: IcebreakerCard }) => {
      if (data.callId === session.callId) setActiveCard(data.card);
    };

    const onAccepted = (data: { callId: string }) => {
      if (data.callId === session.callId) {
        setCallAccepted(true);
        setElapsedSeconds(0);
      }
    };

    const onTick = (data: {
      callId: string;
      durationSeconds: number;
      inFreeVibeCheck: boolean;
      callerCoinBalance: number;
      hostEarnedPaiseTotal: number;
    }) => {
      if (data.callId !== session.callId) return;
      setCallAccepted(true);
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
      socket.off('call:ended', onEnded);
      socket.off('call:force-ended', onEnded);
      socket.off('call:rejected', onRejected);
    };
  }, [socket, session.callId, session.peer.id, session.isInitiator, me.gender, finishCall]);

  // Fallback status poll while still ringing so missed socket accept/reject/end is caught promptly
  useEffect(() => {
    if (callAccepted) return;

    const ringPoller = setInterval(async () => {
      if (endedRef.current) return;
      try {
        const statusRes = await apiFetch<{
          status: string;
          durationSeconds: number;
          endReason?: string;
        }>(`/api/calls/${session.callId}/status`, {}, token);
        if (endedRef.current) return;
        if (statusRes.status === 'ACTIVE') {
          setCallAccepted(true);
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

  // 1-second UI stopwatch (starts only after peer accepts) + authoritative billing & status sync
  useEffect(() => {
    if (!callAccepted) return;

    const coinsPerSec = Math.max(1, Math.round((session.ratePerMin ?? 120) / 60));

    const timer = setInterval(() => {
      if (endedRef.current) return;
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        const free = next <= session.freeVibeCheckSeconds;
        setInFreeVibeCheck(free);
        if (!free && !darkPausedRef.current && me.gender === 'MALE') {
          setRemainingCoins((bal) => Math.max(0, bal - coinsPerSec));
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
          setElapsedSeconds(res.durationSeconds);
          setInFreeVibeCheck(res.inFreeVibeCheck);
          setRemainingCoins(res.callerCoinBalance);
          setSessionEarnedPaise(res.hostEarnedPaiseTotal);
          if (me.gender === 'MALE') {
            onBalanceChangeRef.current(res.callerCoinBalance);
          }
          if (res.shouldTerminate) {
            finishCall(res.terminateReason || 'ENDED');
          }
        } else {
          // Callee fallback sync every 3s in case socket push was missed behind CDN
          const statusRes = await apiFetch<{
            status: string;
            durationSeconds: number;
            inFreeVibeCheck: boolean;
            callerCoinBalance: number;
            hostEarnedPaiseTotal: number;
            endReason?: string;
          }>(`/api/calls/${session.callId}/status`, {}, token);
          if (endedRef.current) return;
          setElapsedSeconds(statusRes.durationSeconds);
          setInFreeVibeCheck(statusRes.inFreeVibeCheck);
          setRemainingCoins(statusRes.callerCoinBalance);
          setSessionEarnedPaise(statusRes.hostEarnedPaiseTotal);
          if (statusRes.status === 'ENDED' || statusRes.status === 'KILLED') {
            finishCall(statusRes.endReason || 'ENDED');
          }
        }
      } catch {
        // Check status in case heartbeat failed because call already ended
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
          // Ignore transient network blip
        }
      }
    }, syncIntervalMs);

    return () => {
      clearInterval(timer);
      clearInterval(heartbeat);
    };
  }, [callAccepted, session.callId, session.isInitiator, session.freeVibeCheckSeconds, session.ratePerMin, me.gender, token, finishCall]);

  // Anti-Dark-Screen Guard: sample remote video brightness every 3 seconds
  useEffect(() => {
    if (session.callType !== 'VIDEO') return;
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
      const avgLuma = lumaSum / (32 * 24);
      setDarkScreenPaused(avgLuma < 12);
    }, 3000);

    return () => clearInterval(checker);
  }, [session.callType]);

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
    const res = await apiFetch<{ mutuallyRevealed: boolean }>(
      `/api/calls/${session.callId}/reveal`,
      { method: 'POST', body: JSON.stringify({ consent: next }) },
      token
    ).catch(() => null);
    if (res) setMutuallyRevealed(res.mutuallyRevealed);
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    const res = await apiFetch<{ message: ChatItem }>(
      `/api/calls/${session.callId}/chat`,
      { method: 'POST', body: JSON.stringify({ content: text }) },
      token
    );
    setMessages((prev) => [...prev, res.message]);
  }

  async function sendGift(giftName: string, giftCoins: number) {
    try {
      const res = await apiFetch<{ senderBalance: number }>(
        `/api/calls/${session.callId}/gift`,
        { method: 'POST', body: JSON.stringify({ giftName, giftCoins }) },
        token
      );
      onBalanceChange(res.senderBalance);
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}`, senderNickname: me.nickname, messageType: 'GIFT', content: `Sent ${giftName} (${giftCoins}c)` },
      ]);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gift failed');
    }
  }

  function nextIcebreaker() {
    if (icebreakers.length === 0) return;
    const nextIdx = (icebreakers.findIndex((c) => c.id === activeCard?.id) + 1) % icebreakers.length;
    const card = icebreakers[nextIdx];
    setActiveCard(card);
    socket?.emit('call:icebreaker', { toUserId: session.peer.id, callId: session.callId, card });
  }

  async function hangup() {
    if (endedRef.current) return;
    socket?.emit('call:end', { callId: session.callId });
    const req = endCallOnServer('USER_ENDED', true);
    await Promise.race([req, new Promise((resolve) => setTimeout(resolve, 1200))]);
    finishCall('USER_ENDED');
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

  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const ss = String(elapsedSeconds % 60).padStart(2, '0');
  const vibeRemaining = Math.max(0, session.freeVibeCheckSeconds - elapsedSeconds);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0911] text-[#f7f5fa]">
      <audio ref={remoteAudioRef} autoPlay />

      {/* Top Status & Safety Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#14111d]/90 px-3 py-2.5 backdrop-blur sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff6b4a]/20 text-xs font-semibold text-[#ff6b4a] sm:h-10 sm:w-10 sm:text-sm">
            {session.peer.nickname.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold sm:text-base">{session.peer.nickname}</span>
              <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-xs text-[#a8a1ba] sm:inline">
                {session.peer.publicHandle}
              </span>
            </div>
            <p className="truncate text-[11px] text-[#a8a1ba] sm:text-xs">{mediaStatus}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {!callAccepted ? (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 sm:px-3 sm:text-xs">
              Ringing...
            </span>
          ) : inFreeVibeCheck ? (
            <span className="rounded-full bg-[#2dd4bf]/15 px-2.5 py-1 text-[11px] font-semibold text-[#2dd4bf] tabular-nums sm:px-3 sm:text-xs">
              Free {vibeRemaining}s
            </span>
          ) : me.gender === 'MALE' ? (
            <span className="rounded-full bg-[#f5b731]/15 px-2.5 py-1 text-[11px] font-semibold text-[#f5b731] tabular-nums sm:px-3 sm:text-xs">
              Bal: {remainingCoins}c
            </span>
          ) : (
            <span className="rounded-full bg-[#2dd4bf]/15 px-2.5 py-1 text-[11px] font-semibold text-[#2dd4bf] tabular-nums sm:px-3 sm:text-xs">
              +₹{(sessionEarnedPaise / 100).toFixed(2)}
            </span>
          )}
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium tabular-nums sm:px-3 sm:text-xs">
            {mm}:{ss}
          </span>
          <button
            onClick={() => setReportOpen(true)}
            className="flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/30 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Report</span>
            <span className="hidden sm:inline">&amp; Block</span>
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-black">
        {needsPlayTap && (
          <button
            onClick={() => {
              remoteVideoRef.current?.play().catch(() => undefined);
              remoteAudioRef.current?.play().catch(() => undefined);
              setNeedsPlayTap(false);
            }}
            className="absolute top-4 z-30 rounded-full bg-[#2dd4bf] px-4 py-2 text-xs font-bold text-[#0f0d15] shadow-lg"
          >
            Tap to Enable Sound & Video
          </button>
        )}
        {session.callType === 'VIDEO' ? (
          <div className="relative h-full w-full overflow-hidden bg-[#0b0911]">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`h-full w-full transition duration-500 ${
                videoCover ? 'object-cover' : 'object-contain'
              } ${mutuallyRevealed ? 'blur-0' : 'blur-2xl scale-105'}`}
            />

            <button
              onClick={() => setVideoCover((v) => !v)}
              className="absolute left-3 top-3 z-20 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-medium text-white/90 ring-1 ring-white/20 backdrop-blur hover:bg-black/80 sm:left-auto sm:right-4 sm:top-4"
            >
              {videoCover ? 'Fit Full Video' : 'Fill Screen'}
            </button>

            {!mutuallyRevealed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-6 text-center">
                <EyeOff className="mb-3 h-10 w-10 text-[#2dd4bf]" />
                <h3 className="text-lg font-semibold">Privacy Blur Active</h3>
                <p className="mt-1 max-w-sm text-sm text-[#d4cee3]">
                  Video stays softly blurred until both of you tap Reveal Video. Your identity stays protected.
                </p>
                <button
                  onClick={toggleRevealConsent}
                  className={`mt-4 flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                    myRevealConsent
                      ? 'bg-[#2dd4bf] text-[#0f0d15]'
                      : 'bg-white text-[#0f0d15] hover:bg-white/90'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                  {myRevealConsent ? 'Waiting for stranger...' : 'Reveal Video'}
                </button>
              </div>
            )}

            {darkScreenPaused && (
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-amber-500/90 px-3 py-1.5 text-xs font-semibold text-black">
                <AlertTriangle className="h-4 w-4" />
                Dark screen detected — coin billing paused
              </div>
            )}

            {/* Self PiP: top-right on mobile so bottom stays clear for Blur/Icebreaker */}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute right-3 top-3 z-20 h-32 w-24 rounded-2xl border border-white/20 bg-black object-cover shadow-xl sm:bottom-4 sm:right-4 sm:top-auto sm:h-44 sm:w-32"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center p-4 text-center">
            <div className="relative flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-[#ff6b4a]/30 to-[#f5b731]/20 ring-2 ring-[#ff6b4a]/40">
              <span className="text-4xl font-bold">{session.peer.nickname.slice(0, 2).toUpperCase()}</span>
            </div>
            <h2 className="mt-5 text-2xl font-semibold">{session.peer.nickname}</h2>
            <p className="mt-1 text-sm text-[#a8a1ba]">
              {session.peer.languages.join(', ').toUpperCase()} • Anonymous Audio Call
            </p>
          </div>
        )}

        {/* Floating AI Icebreaker Card (mobile bottom-full-width, desktop bottom-left) */}
        {activeCard && showIcebreaker && (
          <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-[#2dd4bf]/25 bg-[#191624]/85 p-3 backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-80">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#2dd4bf]">
                <Sparkles className="h-3.5 w-3.5" />
                Icebreaker
              </span>
              <div className="flex items-center gap-2">
                <button onClick={nextIcebreaker} className="text-[11px] font-medium text-[#d4cee3] hover:text-white">
                  Next
                </button>
                <button onClick={() => setShowIcebreaker(false)} className="text-[11px] text-[#a8a1ba] hover:text-white">
                  Hide
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-xs font-medium leading-snug">{activeCard.text}</p>
            <p className="mt-0.5 text-[11px] text-[#a8a1ba]">{activeCard.malayalam}</p>
          </div>
        )}
        {!showIcebreaker && activeCard && (
          <button
            onClick={() => setShowIcebreaker(true)}
            className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 rounded-full bg-[#191624]/85 px-3 py-1.5 text-xs font-medium text-[#2dd4bf] ring-1 ring-[#2dd4bf]/30 backdrop-blur"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Icebreaker
          </button>
        )}

        {/* Slide-up Chat & Gifts Drawer */}
        {chatOpen && (
          <div className="absolute inset-x-3 bottom-3 z-30 flex h-80 flex-col rounded-2xl border border-white/15 bg-[#191624] shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:h-96 sm:w-80">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <span className="text-sm font-semibold">Live Chat & Gifts</span>
              <button onClick={() => setChatOpen(false)} className="text-xs text-[#a8a1ba] hover:text-white">
                Close
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl px-3 py-2 ${
                    m.messageType === 'GIFT'
                      ? 'bg-[#f5b731]/20 text-[#f5b731]'
                      : 'bg-[#241f33] text-[#f7f5fa]'
                  }`}
                >
                  <span className="font-semibold">{m.senderNickname}: </span>
                  {m.content}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 border-t border-white/10 px-2 py-2">
              {GIFTS.map((g) => (
                <button
                  key={g.name}
                  onClick={() => sendGift(g.name, g.coins)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#241f33] py-1.5 text-[11px] font-medium hover:bg-[#f5b731]/20 hover:text-[#f5b731]"
                >
                  <Gift className="h-3 w-3" />
                  {g.name} ({g.coins})
                </button>
              ))}
            </div>
            <form onSubmit={sendChat} className="flex gap-2 border-t border-white/10 p-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message..."
                className="flex-1 rounded-xl bg-[#0f0d15] px-3 py-1.5 text-xs outline-none ring-1 ring-white/10 focus:ring-[#ff6b4a]"
              />
              <button type="submit" className="rounded-xl bg-[#ff6b4a] px-3 py-1.5 text-white">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center justify-center gap-4 border-t border-white/10 bg-[#14111d] px-6 py-4">
        <button
          onClick={toggleMute}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            muted ? 'bg-white text-[#0f0d15]' : 'bg-[#241f33] text-white hover:bg-white/15'
          }`}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {session.callType === 'VIDEO' && (
          <button
            onClick={toggleCam}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              camOff ? 'bg-white text-[#0f0d15]' : 'bg-[#241f33] text-white hover:bg-white/15'
            }`}
            title="Toggle Camera"
          >
            {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </button>
        )}

        <button
          onClick={() => setChatOpen((v) => !v)}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#241f33] text-white hover:bg-white/15"
          title="Chat & Gifts"
        >
          <MessageCircle className="h-5 w-5" />
        </button>

        <button
          onClick={hangup}
          className="flex h-12 items-center gap-2 rounded-full bg-red-600 px-6 font-semibold text-white hover:bg-red-500"
        >
          <PhoneOff className="h-5 w-5" />
          End Call
        </button>
      </div>

      {/* Report & Block Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={submitSafetyReport}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#191624] p-6 shadow-2xl"
          >
            <h3 className="text-lg font-semibold text-red-300">Report & Block Stranger</h3>
            <p className="mt-1 text-xs text-[#a8a1ba]">
              Submitting immediately ends this call, blocks this user from matching you again, and notifies our 24h moderation desk.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mt-4 w-full rounded-xl bg-[#0f0d15] px-3 py-2.5 text-sm outline-none ring-1 ring-white/15"
            >
              <option>Inappropriate or sexual behavior</option>
              <option>Abusive language / harassment</option>
              <option>Asking for phone number / external payment scam</option>
              <option>Underage / fake profile</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              placeholder="Optional details..."
              className="mt-3 w-full rounded-xl bg-[#0f0d15] px-3 py-2 text-sm outline-none ring-1 ring-white/15"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl bg-[#241f33] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
              >
                {submittingReport ? 'Ending...' : 'End Call & Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
