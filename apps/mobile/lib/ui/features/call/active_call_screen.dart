import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../../data/models/wallet_models.dart';
import '../../../data/services/security_bridge.dart';
import '../../core/avatar_art.dart';
import '../../core/widgets.dart';

class ActiveCallScreen extends StatefulWidget {
  const ActiveCallScreen({
    super.key,
    required this.appState,
    required this.session,
  });

  final AppState appState;
  final ActiveCallSession session;

  @override
  State<ActiveCallScreen> createState() => _ActiveCallScreenState();
}

class _ActiveCallScreenState extends State<ActiveCallScreen>
    with WidgetsBindingObserver, SingleTickerProviderStateMixin {
  late String _activeCallType = widget.session.callType;
  late int _activeRatePerMin = widget.session.ratePerMin;
  late bool _callAccepted = !widget.session.isInitiator || widget.session.callStatus == 'ACTIVE';
  late int _elapsedSeconds = widget.session.durationSeconds;
  late bool _inFreePreview = widget.session.durationSeconds <= widget.session.freeVibeCheckSeconds;
  late int _remainingCoins = widget.appState.me?.coinBalance ?? 0;

  int _coinsSpent = 0;
  int _hostEarnedPaise = 0;

  bool _muted = false;
  bool _speakerOn = false;
  late bool _camOff = _activeCallType != 'VIDEO';
  late bool _myRevealConsent = _activeCallType == 'VIDEO';
  late bool _mutuallyRevealed = _activeCallType == 'VIDEO';
  bool _selfSpeaking = false;
  bool _peerSpeaking = false;
  late bool _favorited = widget.appState.favorites.any((f) => f.id == widget.session.peer.id);

  String _videoSwitchStatus = 'IDLE'; // IDLE | REQUESTING | INCOMING | DECLINED
  String? _videoSwitchFrom;
  int? _videoSwitchRate;
  String? _videoSwitchNotice;
  bool _videoSwitchBusy = false;

  // Games & Prompts (Two Takes + Three Clues + Switch Languages)
  List<IcebreakerCard> _cards = const [];
  IcebreakerCard? _activeCard;
  bool _showMalayalam = false;

  // Boys-only gift state & incoming reaction
  String _selectedGift = 'Rose';
  int _giftQty = 1;
  bool _giftSending = false;
  Map<String, dynamic>? _incomingGift;
  String? _reactedText;
  String? _senderReactionBanner;

  // Girls-only Pin & Private Note
  final _noteCtrl = TextEditingController();
  bool _savingNote = false;

  Room? _room;
  EventsListener<RoomEvent>? _roomListener;
  VideoTrack? _remoteVideoTrack;
  VideoTrack? _localVideoTrack;
  String _mediaStatus = 'Connecting secure audio...';

  Timer? _tickTimer;
  Timer? _heartbeatTimer;
  Timer? _ringPoller;
  Timer? _previewVideoSwitchTimer;
  DateTime? _callStartAnchor;
  DateTime? _lastHeartbeatAt;
  final List<void Function()> _socketUnsubs = [];
  bool _ended = false;
  bool _lowBalanceSnacked = false;
  bool _recharging = false;
  String? _pendingPlayPackId;
  List<CoinPack> _rechargePacks = const [];
  StreamSubscription<List<PurchaseDetails>>? _purchaseSub;

  int get _estimatedPaidSecondsLeft => _activeRatePerMin > 0 ? (_remainingCoins * 60) ~/ _activeRatePerMin : 0;

  bool get _showLowBalanceBanner =>
      _callAccepted &&
      (widget.appState.me?.isMale ?? false) &&
      (_estimatedPaidSecondsLeft <= 60 || _remainingCoins <= _activeRatePerMin);

  int _expectedCoinsAt(int elapsedSeconds) {
    final billable = max(0, elapsedSeconds - widget.session.freeVibeCheckSeconds);
    return (billable * _activeRatePerMin) ~/ 60;
  }

  void _syncElapsedFromServer(int? serverSec, {bool allowReset = false}) {
    final now = DateTime.now();
    if (allowReset) {
      _lastHeartbeatAt = now;
      // Only reset when transitioning from RINGING -> ACTIVE and local clock hasn't advanced
      if (_callStartAnchor != null && _elapsedSeconds > 2) return;
      final startSec = serverSec ?? 0;
      _callStartAnchor = now.subtract(Duration(seconds: startSec));
      _elapsedSeconds = startSec;
      return;
    }
    if (_callStartAnchor == null) {
      final base = max(_elapsedSeconds, serverSec ?? 0);
      _callStartAnchor = now.subtract(Duration(seconds: base));
      _elapsedSeconds = base;
      return;
    }
    if (serverSec != null) {
      final wall = max(_elapsedSeconds, now.difference(_callStartAnchor!).inSeconds);
      // Guard against 51 <-> 56 jumping: never go backwards, and only jump ahead if server is >2s ahead
      if (serverSec > wall + 2) {
        _callStartAnchor = now.subtract(Duration(seconds: serverSec));
        _elapsedSeconds = serverSec;
      }
    }
  }

  late final AnimationController _voiceAnimCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  )..repeat();

  Future<void> _applyAudioOutputRouting() async {
    await AudioManager.instance.setSpeakerOutputPreferred(_speakerOn, force: _speakerOn).catchError((_) {});
    await SecurityBridge.setSpeakerphone(_speakerOn);
  }

  void _toggleSpeakerMode() {
    setState(() => _speakerOn = !_speakerOn);
    _applyAudioOutputRouting();
  }

  @override
  void didUpdateWidget(covariant ActiveCallScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!_callAccepted && widget.session.callStatus == 'ACTIVE') {
      setState(() {
        _callAccepted = true;
        _syncElapsedFromServer(widget.session.durationSeconds, allowReset: true);
      });
    }
  }

  void _syncLocalCamera() {
    final shouldPublish = _callAccepted && _activeCallType == 'VIDEO' && _mutuallyRevealed && !_camOff;
    unawaited(_room?.localParticipant?.setCameraEnabled(shouldPublish).catchError((_) => null));
  }

  void _onAppStateChanged() {
    if (!mounted || _ended) return;
    final liveSession = widget.appState.activeCall;
    if (liveSession != null &&
        liveSession.callId == widget.session.callId &&
        !_callAccepted &&
        liveSession.callStatus == 'ACTIVE') {
      setState(() {
        _callAccepted = true;
        _syncElapsedFromServer(liveSession.durationSeconds, allowReset: true);
      });
      _syncLocalCamera();
    }
  }

  @override
  void initState() {
    super.initState();
    if (_callAccepted) {
      final now = DateTime.now();
      _callStartAnchor = now.subtract(Duration(seconds: _elapsedSeconds));
      _lastHeartbeatAt = now;
    }
    _rechargePacks = List<CoinPack>.from(widget.appState.packs);
    if ((widget.appState.me?.isMale ?? false) &&
        _rechargePacks.isEmpty &&
        widget.appState.token != null &&
        widget.appState.token != 'preview-demo-token') {
      _loadRechargePacks();
    }
    if (!kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS)) {
      try {
        _purchaseSub = InAppPurchase.instance.purchaseStream.listen(
          _onInCallPurchaseUpdated,
          onError: (Object err) {
            if (mounted) {
              setState(() => _recharging = false);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('Google Play Billing error: $err')),
              );
            }
          },
        );
      } catch (_) {
        // Store plugin unavailable in tests/unsupported hosts
      }
    }
    WidgetsBinding.instance.addObserver(this);
    widget.appState.addListener(_onAppStateChanged);
    widget.appState.registerActiveCallHangup(() => _endCallAndClose('USER_ENDED'));
    WakelockPlus.enable().catchError((_) {});
    SecurityBridge.setSecureScreen(true); // Native Android FLAG_SECURE
    _applyAudioOutputRouting();
    SecurityBridge.startOngoingCallService(
      peerName: widget.session.peer.nickname,
      callType: _activeCallType,
    );

    _prefillPinNote();
    _loadIcebreakers();
    _connectLiveKit();
    _bindSocketEvents();
    _startTimers();
  }

  @override
  void dispose() {
    _purchaseSub?.cancel();
    widget.appState.registerActiveCallHangup(null);
    widget.appState.removeListener(_onAppStateChanged);
    WidgetsBinding.instance.removeObserver(this);
    _tickTimer?.cancel();
    _heartbeatTimer?.cancel();
    _ringPoller?.cancel();
    _previewVideoSwitchTimer?.cancel();
    _voiceAnimCtrl.dispose();
    for (final unsub in _socketUnsubs) {
      unsub();
    }
    _roomListener?.dispose();
    _room?.dispose();
    _noteCtrl.dispose();
    WakelockPlus.disable().catchError((_) {});
    SecurityBridge.setSecureScreen(false);
    SecurityBridge.stopOngoingCallService();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Keep voice audio & mic active when minimized or backgrounded; immediately withdraw camera reveal for privacy.
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden) {
      if (_activeCallType == 'VIDEO' && _myRevealConsent) {
        setState(() {
          _myRevealConsent = false;
          _mutuallyRevealed = false;
          _camOff = true;
        });
        _room?.localParticipant?.setCameraEnabled(false).catchError((_) => null);
        final token = widget.appState.token;
        if (token != null) {
          widget.appState.callRepo.setRevealConsent(token, widget.session.callId, false).catchError((_) => false);
        }
      }
      if (!_ended && (state == AppLifecycleState.paused || state == AppLifecycleState.hidden)) {
        SecurityBridge.startOngoingCallService(
          peerName: widget.session.peer.nickname,
          callType: _activeCallType,
        );
        if (!_muted) {
          unawaited(_room?.localParticipant?.setMicrophoneEnabled(true).catchError((_) => null));
        }
        unawaited(_applyAudioOutputRouting());
      }
    } else if (state == AppLifecycleState.resumed) {
      WakelockPlus.enable().catchError((_) {});
      SecurityBridge.setSecureScreen(true);
      _room?.localParticipant?.setMicrophoneEnabled(!_muted).catchError((_) => null);
      unawaited(_applyAudioOutputRouting());
    }
  }

  void _prefillPinNote() {
    for (final f in widget.appState.favorites) {
      if (f.id == widget.session.peer.id && f.note.isNotEmpty) {
        _noteCtrl.text = f.note;
        break;
      }
    }
  }

  Future<void> _loadIcebreakers() async {
    try {
      final cards = await widget.appState.callRepo.fetchIcebreakers();
      if (mounted && cards.isNotEmpty) {
        setState(() {
          _cards = cards;
          _activeCard = cards.first;
        });
      }
    } catch (_) {
      // Optional
    }
  }

  Future<void> _connectLiveKit() async {
    final url = widget.session.media.livekitUrl;
    final lkToken = widget.session.media.token;
    if (url == null || url.isEmpty || lkToken == null || lkToken.isEmpty) {
      setState(() => _mediaStatus = 'Audio call active');
      return;
    }

    try {
      final room = Room(
        roomOptions: const RoomOptions(
          adaptiveStream: false,
          dynacast: false,
          defaultAudioOutputOptions: AudioOutputOptions(speakerOn: false),
        ),
      );
      _room = room;
      final listener = room.createListener();
      _roomListener = listener;

      listener
        ..on<TrackSubscribedEvent>((event) {
          if (!mounted) return;
          setState(() {
            final wasAccepted = _callAccepted;
            _callAccepted = true;
            if (!wasAccepted) _syncElapsedFromServer(0, allowReset: true);
            if (event.track is VideoTrack) {
              _remoteVideoTrack = event.track as VideoTrack;
              _mediaStatus = 'HD Video Ready';
            } else if (event.track is AudioTrack) {
              _mediaStatus = 'Voice Connected';
            }
          });
        })
        ..on<LocalTrackPublishedEvent>((event) {
          if (!mounted) return;
          final track = event.publication.track;
          if (track is LocalVideoTrack) {
            setState(() => _localVideoTrack = track);
          }
        })
        ..on<ParticipantConnectedEvent>((_) {
          if (mounted) {
            setState(() {
              final wasAccepted = _callAccepted;
              _callAccepted = true;
              if (!wasAccepted) _syncElapsedFromServer(0, allowReset: true);
            });
            _syncLocalCamera();
          }
        })
        ..on<ActiveSpeakersChangedEvent>((event) {
          if (!mounted) return;
          final localSid = room.localParticipant?.sid;
          final selfSpeaking = event.speakers.any((p) => p.sid == localSid);
          final peerSpeaking = event.speakers.any((p) => p.sid != localSid);
          if (selfSpeaking != _selfSpeaking || peerSpeaking != _peerSpeaking) {
            setState(() {
              _selfSpeaking = selfSpeaking;
              _peerSpeaking = peerSpeaking;
            });
          }
        })
        ..on<ParticipantDisconnectedEvent>((_) {
          if (!_ended && (room.remoteParticipants.isEmpty)) {
            _endCallAndClose('PEER_ENDED');
          }
        })
        ..on<RoomDisconnectedEvent>((_) async {
          if (_ended) return;
          final token = widget.appState.token;
          if (token == null) return;
          try {
            final st = await widget.appState.callRepo.getCallStatus(token, widget.session.callId);
            if (st['status'] == 'ENDED' || st['status'] == 'KILLED') {
              _finishLocally((st['endReason'] as String?) ?? 'PEER_ENDED');
            }
          } catch (_) {}
        });

      await room.connect(url, lkToken);
      await room.localParticipant?.setMicrophoneEnabled(true);
      SecurityBridge.startOngoingCallService(
        peerName: widget.session.peer.nickname,
        callType: _activeCallType,
      );
      await room.localParticipant?.setCameraEnabled(_callAccepted && _activeCallType == 'VIDEO' && _mutuallyRevealed && !_camOff);
      await _applyAudioOutputRouting();

      if (mounted) {
        setState(() {
          _mediaStatus = _activeCallType == 'VIDEO' ? 'HD Video active' : 'Voice connected (encrypted)';
        });
      }
    } catch (_) {
      if (mounted) setState(() => _mediaStatus = 'Voice call active');
    }
  }

  void _bindSocketEvents() {
    final s = widget.appState.socketService;
    final callId = widget.session.callId;

    _socketUnsubs.addAll([
      s.on('call:accepted', (data) {
        if (data['callId'] == callId && mounted) {
          setState(() {
            final wasAccepted = _callAccepted;
            _callAccepted = true;
            if (!wasAccepted) {
              _syncElapsedFromServer(0, allowReset: true);
            }
          });
          _syncLocalCamera();
        }
      }),
      s.on('call:tick', (data) {
        if (data['callId'] != callId || !mounted) return;
        setState(() {
          _callAccepted = true;
          _syncElapsedFromServer((data['durationSeconds'] as num?)?.toInt());
          _inFreePreview = data['inFreeVibeCheck'] as bool? ?? _inFreePreview;
          _coinsSpent = (data['totalCoinsCharged'] as num?)?.toInt() ?? _coinsSpent;
          _remainingCoins = (data['callerCoinBalance'] as num?)?.toInt() ?? _remainingCoins;
          _hostEarnedPaise = (data['hostEarnedPaiseTotal'] as num?)?.toInt() ?? _hostEarnedPaise;
        });
        if (widget.appState.me?.isMale ?? false) {
          widget.appState.updateCoinBalanceLocally(_remainingCoins);
        }
      }),
      s.on('call:reveal-updated', (data) {
        if (data['callId'] != callId || !mounted) return;
        final revealed = data['mutuallyRevealed'] as bool? ?? false;
        setState(() {
          _mutuallyRevealed = revealed;
          if (!revealed) {
            _myRevealConsent = false;
            _camOff = true;
          } else {
            _camOff = false;
          }
        });
        _room?.localParticipant?.setCameraEnabled(revealed).catchError((_) => null);
      }),
      s.on('call:video-switch-request', (data) {
        if (data['callId'] != callId || !mounted) return;
        setState(() {
          _videoSwitchStatus = 'INCOMING';
          _videoSwitchFrom = (data['fromNickname'] as String?) ?? widget.session.peer.nickname;
          _videoSwitchRate = (data['videoRatePerMin'] as num?)?.toInt();
          _videoSwitchNotice = null;
        });
      }),
      s.on('call:video-switch-response', (data) {
        if (data['callId'] != callId || !mounted) return;
        final accepted = data['accepted'] as bool? ?? false;
        setState(() {
          if (accepted) {
            _activeCallType = 'VIDEO';
            if (data['ratePerMin'] is num) {
              _activeRatePerMin = (data['ratePerMin'] as num).toInt();
            }
            _myRevealConsent = true;
            _mutuallyRevealed = true;
            _camOff = false;
            _videoSwitchStatus = 'IDLE';
            _videoSwitchNotice = 'Video Call active!';
          } else {
            _videoSwitchStatus = (data['cancelled'] as bool? ?? false) ? 'IDLE' : 'DECLINED';
            _videoSwitchNotice = 'Kept voice call active.';
          }
        });
        if (accepted) _syncLocalCamera();
      }),
      s.on('call:gift-received', (data) {
        if (data['callId'] != callId || !mounted) return;
        setState(() {
          _incomingGift = data;
          _reactedText = null;
        });
      }),
      s.on('call:gift-reaction', (data) {
        if (data['callId'] != callId || !mounted) return;
        setState(() {
          _senderReactionBanner =
              '${widget.session.peer.nickname} reacted ${data['reaction'] ?? '💖'} to your ${data['giftName'] ?? 'gift'}';
        });
        Future<void>.delayed(const Duration(seconds: 5), () {
          if (mounted) setState(() => _senderReactionBanner = null);
        });
      }),
      s.on('call:icebreaker', (data) {
        if (data['callId'] == callId && data['card'] is Map<String, dynamic> && mounted) {
          setState(() => _activeCard = IcebreakerCard.fromJson(data['card'] as Map<String, dynamic>));
        }
      }),
      s.on('call:ended', (data) {
        if (data['callId'] == callId) {
          _finishLocally(
            data['reason'] as String?,
            serverDurationSeconds: (data['durationSeconds'] as num?)?.toInt(),
            serverCoinsSpent: (data['coinsCharged'] as num?)?.toInt(),
            serverHostEarnedPaise: (data['hostEarnedPaiseTotal'] as num?)?.toInt(),
            serverCallerCoinBalance: (data['callerCoinBalance'] as num?)?.toInt(),
            serverHostEarningsPaise: (data['hostEarningsPaise'] as num?)?.toInt(),
          );
        }
      }),
      s.on('call:force-ended', (data) {
        if (data['callId'] == callId) {
          _finishLocally(
            data['reason'] as String?,
            serverDurationSeconds: (data['durationSeconds'] as num?)?.toInt(),
            serverCoinsSpent: (data['coinsCharged'] as num?)?.toInt(),
            serverHostEarnedPaise: (data['hostEarnedPaiseTotal'] as num?)?.toInt(),
            serverCallerCoinBalance: (data['callerCoinBalance'] as num?)?.toInt(),
            serverHostEarningsPaise: (data['hostEarningsPaise'] as num?)?.toInt(),
          );
        }
      }),
      s.on('call:rejected', (data) {
        if (data['callId'] == callId) _finishLocally('REJECTED');
      }),
    ]);
  }

  void _syncVideoSwitchFromPayload(Map<String, dynamic> payload) {
    if (payload['callType'] == 'VIDEO' && _activeCallType != 'VIDEO') {
      _activeCallType = 'VIDEO';
      _myRevealConsent = true;
      _mutuallyRevealed = true;
      _camOff = false;
      _videoSwitchStatus = 'IDLE';
      _videoSwitchNotice = 'Video Call active!';
      _syncLocalCamera();
    }
    if (payload['ratePerMin'] is num) {
      _activeRatePerMin = (payload['ratePerMin'] as num).toInt();
    }
    final pending = payload['pendingVideoSwitch'];
    if (_activeCallType == 'AUDIO') {
      if (pending is Map) {
        _videoSwitchStatus = 'INCOMING';
        _videoSwitchFrom = (pending['fromNickname'] as String?) ?? widget.session.peer.nickname;
        _videoSwitchRate = (pending['videoRatePerMin'] as num?)?.toInt();
        _videoSwitchNotice = null;
      } else if (_videoSwitchStatus == 'INCOMING') {
        _videoSwitchStatus = 'IDLE';
      }
    }
  }

  void _startTimers() {
    _ringPoller = Timer.periodic(const Duration(milliseconds: 2500), (_) async {
      if (_callAccepted || _ended) return;
      final token = widget.appState.token;
      if (token == null || token == 'preview-demo-token') return;
      try {
        final st = await widget.appState.callRepo.getCallStatus(token, widget.session.callId);
        if (_ended || !mounted) return;
        if (st['status'] == 'ACTIVE') {
          setState(() {
            final wasAccepted = _callAccepted;
            _callAccepted = true;
            _syncElapsedFromServer((st['durationSeconds'] as num?)?.toInt(), allowReset: !wasAccepted);
          });
        } else if (st['status'] == 'ENDED' || st['status'] == 'KILLED') {
          _finishLocally(
            (st['endReason'] as String?) ?? 'PEER_ENDED',
            serverDurationSeconds: (st['durationSeconds'] as num?)?.toInt(),
          );
        }
      } catch (_) {}
    });

    _tickTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!_callAccepted || _ended || !mounted) return;
      final prevElapsed = _elapsedSeconds;
      final wallElapsed = _callStartAnchor == null
          ? _elapsedSeconds + 1
          : DateTime.now().difference(_callStartAnchor!).inSeconds;
      final nextElapsed = max(_elapsedSeconds + 1, wallElapsed);
      final deltaCoins = max(0, _expectedCoinsAt(nextElapsed) - _expectedCoinsAt(prevElapsed));
      setState(() {
        _callStartAnchor ??= DateTime.now().subtract(Duration(seconds: _elapsedSeconds));
        _elapsedSeconds = nextElapsed;
        _inFreePreview = _elapsedSeconds <= widget.session.freeVibeCheckSeconds;
        if (!_inFreePreview && (widget.appState.me?.isMale ?? false)) {
          _remainingCoins = (_remainingCoins - deltaCoins).clamp(0, 9999999);
          _coinsSpent += deltaCoins;
        }
      });
      widget.appState.updateActiveCallElapsed(nextElapsed);
      if (!_lowBalanceSnacked &&
          _showLowBalanceBanner &&
          !_inFreePreview &&
          _estimatedPaidSecondsLeft <= 45) {
        _lowBalanceSnacked = true;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _estimatedPaidSecondsLeft > 0
                  ? 'Low Heart balance (~${_estimatedPaidSecondsLeft}s left). Tap Add Coins to avoid disconnection.'
                  : 'Heart balance empty! Tap Add Coins now to keep talking.',
            ),
            action: SnackBarAction(
              label: 'Add Coins',
              onPressed: _openInCallRechargeSheet,
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    });

    final syncSeconds = widget.session.isInitiator ? 5 : 3;
    _heartbeatTimer = Timer.periodic(Duration(seconds: syncSeconds), (_) async {
      if (!_callAccepted || _ended) return;
      final token = widget.appState.token;
      if (token == null || token == 'preview-demo-token') return;
      try {
        if (widget.session.isInitiator) {
          final now = DateTime.now();
          final deltaMs = _lastHeartbeatAt == null ? 5000 : now.difference(_lastHeartbeatAt!).inMilliseconds;
          final delta = (deltaMs / 1000).round().clamp(1, 60);
          _lastHeartbeatAt = now;
          final res = await widget.appState.callRepo.sendHeartbeat(token, widget.session.callId, deltaSeconds: delta);
          if (_ended || !mounted) return;
          setState(() {
            _syncVideoSwitchFromPayload(res);
            _syncElapsedFromServer((res['durationSeconds'] as num?)?.toInt());
            _inFreePreview = res['inFreeVibeCheck'] as bool? ?? _inFreePreview;
            _coinsSpent = (res['totalCoinsCharged'] as num?)?.toInt() ?? _coinsSpent;
            _remainingCoins = (res['callerCoinBalance'] as num?)?.toInt() ?? _remainingCoins;
            _hostEarnedPaise = (res['hostEarnedPaiseTotal'] as num?)?.toInt() ?? _hostEarnedPaise;
          });
          if (widget.appState.me?.isMale ?? false) {
            widget.appState.updateCoinBalanceLocally(_remainingCoins);
          }
          if (res['shouldTerminate'] == true) {
            _finishLocally(
              (res['terminateReason'] as String?) ?? 'ENDED',
              serverDurationSeconds: (res['durationSeconds'] as num?)?.toInt(),
              serverCoinsSpent: (res['totalCoinsCharged'] as num?)?.toInt(),
              serverHostEarnedPaise: (res['hostEarnedPaiseTotal'] as num?)?.toInt(),
              serverCallerCoinBalance: (res['callerCoinBalance'] as num?)?.toInt(),
            );
          }
        } else {
          final st = await widget.appState.callRepo.getCallStatus(token, widget.session.callId);
          if (_ended || !mounted) return;
          setState(() {
            _syncVideoSwitchFromPayload(st);
            _syncElapsedFromServer((st['durationSeconds'] as num?)?.toInt());
            _inFreePreview = st['inFreeVibeCheck'] as bool? ?? _inFreePreview;
            _coinsSpent = (st['totalCoinsCharged'] as num?)?.toInt() ?? _coinsSpent;
            _remainingCoins = (st['callerCoinBalance'] as num?)?.toInt() ?? _remainingCoins;
            _hostEarnedPaise = (st['hostEarnedPaiseTotal'] as num?)?.toInt() ?? _hostEarnedPaise;
          });
          if (widget.appState.me?.isFemale ?? false) {
            widget.appState.applySettledCallBalances(
              hostEarningsPaise: (st['hostEarningsPaise'] as num?)?.toInt(),
            );
          }
          if (st['status'] == 'ENDED' || st['status'] == 'KILLED') {
            _finishLocally(
              (st['endReason'] as String?) ?? 'ENDED',
              serverDurationSeconds: (st['durationSeconds'] as num?)?.toInt(),
              serverCoinsSpent: (st['totalCoinsCharged'] as num?)?.toInt(),
              serverHostEarnedPaise: (st['hostEarnedPaiseTotal'] as num?)?.toInt(),
              serverCallerCoinBalance: (st['callerCoinBalance'] as num?)?.toInt(),
              serverHostEarningsPaise: (st['hostEarningsPaise'] as num?)?.toInt(),
            );
          }
        }
      } catch (_) {}
    });
  }

  void _finishLocally(
    String? reason, {
    int? serverDurationSeconds,
    int? serverCoinsSpent,
    int? serverHostEarnedPaise,
    int? serverCallerCoinBalance,
    int? serverHostEarningsPaise,
  }) {
    if (_ended) return;
    _ended = true;
    _room?.disconnect().catchError((_) {});
    final finalDuration = (serverDurationSeconds != null && serverDurationSeconds > 0)
        ? serverDurationSeconds
        : _elapsedSeconds;
    final finalCoinsSpent = serverCoinsSpent ?? _coinsSpent;
    final finalHostEarnedPaise = serverHostEarnedPaise ?? _hostEarnedPaise;
    widget.appState.applySettledCallBalances(
      callerCoinBalance: serverCallerCoinBalance,
      hostEarningsPaise: serverHostEarningsPaise,
    );
    widget.appState.finishActiveCall(
      CallEndSummary(
        callId: widget.session.callId,
        callType: _activeCallType,
        topic: widget.session.topic ?? 'Chill Talk',
        language: widget.session.language ?? 'ml',
        peer: widget.session.peer,
        durationSeconds: finalDuration,
        coinsSpent: finalCoinsSpent,
        hostEarnedPaise: finalHostEarnedPaise,
        freeVibeCheckSeconds: widget.session.freeVibeCheckSeconds,
        reason: reason,
      ),
      showReceipt: _callAccepted,
    );
  }

  Future<void> _endCallAndClose(String reason) async {
    if (_ended) return;
    final token = widget.appState.token;
    final wasAccepted = _callAccepted;
    int? serverDur;
    int? serverCoins;
    int? serverHostPaise;
    int? serverCallerCoins;
    int? serverHostWalletPaise;

    if (token != null && token != 'preview-demo-token') {
      if (!wasAccepted) {
        // Ringing cancel: cut immediately without blocking on HTTP latency
        widget.appState.socketService.emit('call:end', {'callId': widget.session.callId});
        unawaited(
          widget.appState.callRepo
              .endCall(token, widget.session.callId, reason: reason)
              .catchError((_) => <String, dynamic>{}),
        );
        _finishLocally(reason, serverDurationSeconds: 0);
        return;
      }
      try {
        final endRes = await widget.appState.callRepo
            .endCall(token, widget.session.callId, reason: reason)
            .timeout(const Duration(milliseconds: 1600));
        serverDur = (endRes['durationSeconds'] as num?)?.toInt();
        serverCoins = (endRes['coinsCharged'] as num?)?.toInt();
        serverHostPaise = (endRes['hostEarnedPaiseTotal'] as num?)?.toInt();
        serverCallerCoins = (endRes['callerCoinBalance'] as num?)?.toInt();
        serverHostWalletPaise = (endRes['hostEarningsPaise'] as num?)?.toInt();
      } catch (_) {
        widget.appState.socketService.emit('call:end', {'callId': widget.session.callId});
      }
    }
    _finishLocally(
      reason,
      serverDurationSeconds: serverDur,
      serverCoinsSpent: serverCoins,
      serverHostEarnedPaise: serverHostPaise,
      serverCallerCoinBalance: serverCallerCoins,
      serverHostEarningsPaise: serverHostWalletPaise,
    );
  }

  Future<void> _toggleReveal() async {
    final token = widget.appState.token;
    if (token == null) return;
    final next = !_myRevealConsent;
    setState(() => _myRevealConsent = next);
    if (!next) {
      setState(() {
        _mutuallyRevealed = false;
        _camOff = true;
      });
      await _room?.localParticipant?.setCameraEnabled(false).catchError((_) => null);
    }
    if (token == 'preview-demo-token') {
      if (mounted) {
        setState(() {
          _videoSwitchNotice = next
              ? 'Reveal request sent — waiting for ${widget.session.peer.nickname}.'
              : 'Camera hidden.';
        });
      }
      return;
    }
    final mutual = await widget.appState.callRepo
        .setRevealConsent(token, widget.session.callId, next)
        .catchError((_) => false);
    if (mounted) setState(() => _mutuallyRevealed = mutual);
  }

  Future<void> _requestOrCancelVideoSwitch() async {
    final token = widget.appState.token;
    if (token == null || _activeCallType == 'VIDEO' || _videoSwitchBusy) return;

    if (token == 'preview-demo-token') {
      if (_videoSwitchStatus == 'REQUESTING') {
        _previewVideoSwitchTimer?.cancel();
        setState(() {
          _videoSwitchStatus = 'IDLE';
          _videoSwitchNotice = 'Kept audio call active.';
        });
        return;
      }
      setState(() {
        _videoSwitchStatus = 'REQUESTING';
        _videoSwitchNotice = 'Requesting video switch with ${widget.session.peer.nickname}...';
      });
      _previewVideoSwitchTimer?.cancel();
      _previewVideoSwitchTimer = Timer(const Duration(milliseconds: 900), () {
        if (!mounted || _ended || _videoSwitchStatus != 'REQUESTING') return;
        final videoRate = widget.appState.rates.videoCoinsPerMin > 0
            ? widget.appState.rates.videoCoinsPerMin
            : 300;
        setState(() {
          _activeCallType = 'VIDEO';
          _activeRatePerMin = videoRate;
          _myRevealConsent = true;
          _mutuallyRevealed = true;
          _camOff = false;
          _videoSwitchStatus = 'IDLE';
          _videoSwitchNotice = 'Video Call active!';
        });
      });
      return;
    }

    setState(() => _videoSwitchBusy = true);
    try {
      final action = _videoSwitchStatus == 'REQUESTING' ? 'CANCEL' : 'REQUEST';
      final res = await widget.appState.callRepo.sendVideoSwitch(token, widget.session.callId, action);
      if (!mounted) return;
      if (res['callType'] == 'VIDEO') {
        setState(() {
          _activeCallType = 'VIDEO';
          if (res['ratePerMin'] is num) _activeRatePerMin = (res['ratePerMin'] as num).toInt();
          _myRevealConsent = true;
          _mutuallyRevealed = true;
          _camOff = false;
          _videoSwitchStatus = 'IDLE';
          _videoSwitchNotice = 'Video Call active!';
        });
        _syncLocalCamera();
      } else {
        setState(() {
          _videoSwitchStatus = action == 'REQUEST' ? 'REQUESTING' : 'IDLE';
          _videoSwitchNotice = action == 'REQUEST'
              ? 'Waiting for ${widget.session.peer.nickname} to accept video...'
              : 'Video request cancelled.';
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _videoSwitchBusy = false);
    }
  }

  Future<void> _respondVideoSwitch(bool accept) async {
    final token = widget.appState.token;
    if (token == null || _videoSwitchBusy) return;
    setState(() => _videoSwitchBusy = true);
    try {
      final res = await widget.appState.callRepo.sendVideoSwitch(
        token,
        widget.session.callId,
        accept ? 'ACCEPT' : 'DECLINE',
      );
      if (!mounted) return;
      setState(() {
        if (accept) {
          _activeCallType = 'VIDEO';
          if (res['ratePerMin'] is num) _activeRatePerMin = (res['ratePerMin'] as num).toInt();
          _myRevealConsent = true;
          _mutuallyRevealed = true;
          _camOff = false;
          _videoSwitchNotice = 'Video Call active!';
        } else {
          _videoSwitchNotice = 'Kept audio call active.';
        }
        _videoSwitchStatus = 'IDLE';
      });
      if (accept) _syncLocalCamera();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _videoSwitchBusy = false);
    }
  }

  // Boys-only direct 1-tap gift send (no extra confirmation step)
  Future<void> _openBoysGiftSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final giftObj = kVirtualGiftCatalog.firstWhere(
            (g) => g.name == _selectedGift,
            orElse: () => kVirtualGiftCatalog.first,
          );
          final totalCoins = giftObj.coins * _giftQty;
          final insufficient = _remainingCoins < totalCoins;

          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('🎁 Send a Gift', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                          Text('❤️ $_remainingCoins hearts available', style: const TextStyle(fontSize: 12, color: AppColors.accentViolet, fontWeight: FontWeight.w700)),
                        ],
                      ),
                      IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 4,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      childAspectRatio: 0.92,
                    ),
                    itemCount: kVirtualGiftCatalog.length,
                    itemBuilder: (_, idx) {
                      final g = kVirtualGiftCatalog[idx];
                      final selected = g.name == _selectedGift;
                      return InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => setSheetState(() => _selectedGift = g.name),
                        child: Container(
                          decoration: BoxDecoration(
                            color: selected ? AppColors.softViolet : Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: selected ? AppColors.accentViolet : AppColors.border,
                              width: selected ? 1.8 : 1,
                            ),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(g.emoji, style: const TextStyle(fontSize: 24)),
                              Text(g.name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                              Text('❤️ ${g.coins}', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.accentViolet)),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Quantity', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
                      Wrap(
                        spacing: 6,
                        children: [1, 5, 10, 20].map((q) {
                          final active = _giftQty == q;
                          return ChoiceChip(
                            label: Text('×$q'),
                            selected: active,
                            onSelected: (_) => setSheetState(() => _giftQty = q),
                          );
                        }).toList(),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: (insufficient || _giftSending)
                          ? null
                          : () async {
                              final token = widget.appState.token;
                              if (token == null) return;
                              setSheetState(() => _giftSending = true);
                              try {
                                if (token == 'preview-demo-token') {
                                  final newBal = (_remainingCoins - totalCoins).clamp(0, 99999999);
                                  if (mounted) {
                                    setState(() {
                                      _remainingCoins = newBal;
                                      _coinsSpent += totalCoins;
                                    });
                                    widget.appState.updateCoinBalanceLocally(newBal);
                                  }
                                  if (ctx.mounted) Navigator.pop(ctx);
                                  if (mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text('Sent ${giftObj.emoji} ${giftObj.name} ×$_giftQty!')),
                                    );
                                  }
                                  return;
                                }
                                final res = await widget.appState.callRepo.sendGift(
                                  token,
                                  widget.session.callId,
                                  giftName: giftObj.name,
                                  unitCoins: giftObj.coins,
                                  quantity: _giftQty,
                                );
                                final newBal = (res['senderBalance'] as num?)?.toInt() ?? (_remainingCoins - totalCoins);
                                if (mounted) {
                                  setState(() => _remainingCoins = newBal);
                                  widget.appState.updateCoinBalanceLocally(newBal);
                                }
                                if (ctx.mounted) Navigator.pop(ctx);
                                if (mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(content: Text('Sent ${giftObj.emoji} ${giftObj.name} ×$_giftQty!')),
                                  );
                                }
                              } catch (e) {
                                if (mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                                }
                              } finally {
                                if (ctx.mounted) setSheetState(() => _giftSending = false);
                              }
                            },
                      child: Text(
                        insufficient
                            ? 'Need ${totalCoins - _remainingCoins} more coins'
                            : (_giftSending ? 'Sending...' : '🟣 Send Gift — $totalCoins Coins'),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  // Girls-only Pin + Private Note Sheet
  Future<void> _openGirlsPinNoteSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(ctx).viewInsets.bottom + 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Pin & Note · ${widget.session.peer.nickname}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            const Text('Only visible to you in your Pin tab.', style: TextStyle(fontSize: 12, color: AppColors.textMuted)),
            const SizedBox(height: 10),
            TextField(
              controller: _noteCtrl,
              maxLines: 3,
              maxLength: 240,
              decoration: const InputDecoration(hintText: 'Write a personal note...'),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () async {
                      await widget.appState.toggleFavorite(widget.session.peer.id);
                      if (mounted) setState(() => _favorited = !_favorited);
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                    child: Text(_favorited ? 'Unpin' : 'Pin only'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: _savingNote
                        ? null
                        : () async {
                            setState(() => _savingNote = true);
                            await widget.appState.savePinNote(widget.session.peer.id, _noteCtrl.text.trim());
                            if (mounted) {
                              setState(() {
                                _favorited = true;
                                _savingNote = false;
                              });
                            }
                            if (ctx.mounted) Navigator.pop(ctx);
                          },
                    child: const Text('Pin & Save Note'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showReportDialog() async {
    final reported = await showDialog<bool>(
      context: context,
      builder: (_) => _ReportBlockDialog(
        appState: widget.appState,
        peerId: widget.session.peer.id,
        peerNickname: widget.session.peer.nickname,
        callId: widget.session.callId,
      ),
    );
    if (reported == true && mounted) {
      widget.appState.showNotice(
        'Reported & blocked ${widget.session.peer.nickname}',
      );
      _finishLocally('SAFETY_REPORT');
    }
  }

  Future<void> _openIcebreakerSheet() async {
    if (_activeCard == null) return;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.peachBg,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => StatefulBuilder(
        builder: (sheetCtx, setSheetState) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Icebreaker Question',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.peachText),
                    ),
                    Row(
                      children: [
                        TextButton(
                          onPressed: () {
                            setState(() => _showMalayalam = !_showMalayalam);
                            setSheetState(() {});
                          },
                          child: Text(_showMalayalam ? 'English' : 'മലയാളം', style: const TextStyle(fontSize: 12)),
                        ),
                        IconButton(
                          onPressed: () {
                            if (_cards.isEmpty) return;
                            final idx = _cards.indexWhere((c) => c.id == _activeCard?.id);
                            final next = _cards[(idx + 1) % _cards.length];
                            setState(() => _activeCard = next);
                            setSheetState(() {});
                            widget.appState.socketService.emit('call:icebreaker', {
                              'toUserId': widget.session.peer.id,
                              'callId': widget.session.callId,
                              'card': {'id': next.id, 'text': next.text, 'malayalam': next.malayalam},
                            });
                          },
                          icon: const Icon(Icons.refresh_rounded, size: 20),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  _showMalayalam ? _activeCard!.malayalam : _activeCard!.text,
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _loadRechargePacks() async {
    try {
      final fetched = await widget.appState.walletRepo.fetchPacks();
      if (mounted && fetched.isNotEmpty) {
        setState(() => _rechargePacks = fetched);
      }
    } catch (_) {}
  }

  void _applyRechargedBalance(int nextBalance, int addedCoins) {
    if (!mounted) return;
    setState(() {
      _remainingCoins = nextBalance;
      _lowBalanceSnacked = false;
      _recharging = false;
    });
    widget.appState.updateCoinBalanceLocally(nextBalance);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Added $addedCoins Hearts! Balance: $nextBalance')),
    );
  }

  Future<void> _onInCallPurchaseUpdated(List<PurchaseDetails> purchases) async {
    final t = widget.appState.token;
    final activePacks = _rechargePacks.isNotEmpty ? _rechargePacks : widget.appState.packs;
    for (final purchase in purchases) {
      if (purchase.status == PurchaseStatus.pending) {
        if (mounted) setState(() => _recharging = true);
        continue;
      }
      if (purchase.status == PurchaseStatus.error) {
        if (mounted) {
          setState(() => _recharging = false);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(purchase.error?.message ?? 'Purchase cancelled or failed')),
          );
        }
      } else if (purchase.status == PurchaseStatus.purchased || purchase.status == PurchaseStatus.restored) {
        final matchingPack = activePacks.cast<CoinPack?>().firstWhere(
              (p) => p?.playSku == purchase.productID || p?.id == _pendingPlayPackId,
              orElse: () => null,
            );
        if (t != null && matchingPack != null) {
          try {
            final res = await widget.appState.walletRepo.verifyGooglePlayPurchase(
              t,
              packId: matchingPack.id,
              purchaseToken: purchase.verificationData.serverVerificationData,
            );
            final newBal = res['coinBalance'] is num
                ? (res['coinBalance'] as num).toInt()
                : _remainingCoins + matchingPack.totalCoins;
            _applyRechargedBalance(newBal, matchingPack.totalCoins);
          } catch (e) {
            if (mounted) {
              setState(() => _recharging = false);
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
            }
          }
        }
      }
      if (purchase.pendingCompletePurchase) {
        await InAppPurchase.instance.completePurchase(purchase);
      }
      if (mounted) setState(() => _recharging = false);
    }
  }

  Future<void> _buyPackInCall(CoinPack pack, void Function(void Function()) setSheetState) async {
    final t = widget.appState.token;
    if (t == null || _recharging) return;
    setSheetState(() => _recharging = true);
    setState(() => _recharging = true);
    try {
      if (t == 'preview-demo-token') {
        final nextBal = _remainingCoins + pack.totalCoins;
        _applyRechargedBalance(nextBal, pack.totalCoins);
        if (mounted && Navigator.of(context).canPop()) Navigator.of(context).pop();
        return;
      }
      if (!kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS)) {
        var available = false;
        ProductDetailsResponse? response;
        try {
          final iap = InAppPurchase.instance;
          available = await iap.isAvailable().timeout(const Duration(seconds: 4));
          if (available) {
            response = await iap.queryProductDetails({pack.playSku}).timeout(const Duration(seconds: 5));
          }
          if (available && response != null && response.productDetails.isNotEmpty) {
            _pendingPlayPackId = pack.id;
            await iap.buyConsumable(
              purchaseParam: PurchaseParam(productDetails: response.productDetails.first),
              autoConsume: true,
            );
            if (mounted && Navigator.of(context).canPop()) Navigator.of(context).pop();
            return;
          }
        } catch (_) {
          available = false;
        }
        if (!widget.appState.paymentSandboxEnabled) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  !available
                      ? 'Google Play Billing is unavailable on this device.'
                      : 'Play Store product "${pack.playSku}" is not configured yet.',
                ),
              ),
            );
          }
          return;
        }
        if (!mounted) return;
        final confirmTest = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Test Payment (Sandbox)'),
            content: Text(
              'Play Store billing products are not live yet. Complete a sandbox test recharge for ${pack.totalCoins} Hearts (₹${pack.priceInr})?',
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
              ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete Test Pay')),
            ],
          ),
        );
        if (confirmTest != true) return;
      }

      final order = await widget.appState.walletRepo.createOrder(t, pack.id);
      if (order['provider'] == 'RAZORPAY') {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Use Google Play Billing on Android to purchase hearts.')),
          );
        }
        return;
      }
      final verified = await widget.appState.walletRepo.verifyOrder(
        t,
        orderId: (order['orderId'] as String?) ?? '',
        providerOrderId: (order['providerOrderId'] as String?) ?? '',
        providerPaymentId: 'pay_incall_${DateTime.now().millisecondsSinceEpoch}',
      );
      final newBal = verified['coinBalance'] is num
          ? (verified['coinBalance'] as num).toInt()
          : _remainingCoins + pack.totalCoins;
      _applyRechargedBalance(newBal, pack.totalCoins);
      widget.appState.markFirstRechargeUsedLocally();
      if (mounted && Navigator.of(context).canPop()) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) {
        setState(() => _recharging = false);
        setSheetState(() {});
      }
    }
  }

  Future<void> _openInCallRechargeSheet() async {
    if (_rechargePacks.isEmpty && widget.appState.packs.isNotEmpty) {
      _rechargePacks = List<CoinPack>.from(widget.appState.packs);
    } else if (_rechargePacks.isEmpty &&
        widget.appState.token != null &&
        widget.appState.token != 'preview-demo-token') {
      await _loadRechargePacks();
    }
    if (!mounted) return;
    final isFirstRecharge = widget.appState.walletSummary?.isFirstRechargeAvailable ?? true;
    final packsToShow = (_rechargePacks.isNotEmpty ? _rechargePacks : widget.appState.packs)
        .where((p) => p.id != 'pack-welcome' || isFirstRecharge)
        .toList();

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => StatefulBuilder(
        builder: (_, setSheetState) => SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.75),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(18, 16, 18, 22),
              child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(Icons.favorite_rounded, color: AppColors.coral, size: 22),
                    const SizedBox(width: 8),
                    const Expanded(
                      child: Text(
                        'Quick Top-Up (Stay in Call)',
                        style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                    IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close_rounded)),
                  ],
                ),
                Text(
                  'Balance: $_remainingCoins Hearts (~${_estimatedPaidSecondsLeft}s left at $_activeRatePerMin c/min)',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                ),
                const SizedBox(height: 12),
                if (packsToShow.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 18),
                    child: Center(
                      child: Text('Loading Heart packs...', style: TextStyle(color: AppColors.textMuted)),
                    ),
                  )
                else
                  ...packsToShow.take(4).map((pack) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: InkWell(
                        onTap: _recharging ? null : () => _buyPackInCall(pack, setSheetState),
                        borderRadius: BorderRadius.circular(16),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: AppColors.background,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        const Icon(Icons.favorite_rounded, color: AppColors.coral, size: 17),
                                        const SizedBox(width: 5),
                                        Text(
                                          '${pack.coins} Hearts',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w900,
                                            fontSize: 15,
                                            color: AppColors.primaryPlum,
                                          ),
                                        ),
                                        if (pack.bonusCoins > 0) ...[
                                          const SizedBox(width: 6),
                                          Text(
                                            '+${pack.bonusCoins} free bonus',
                                            style: const TextStyle(
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.mintDark,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                    const SizedBox(height: 2),
                                    Row(
                                      children: [
                                        Text(
                                          pack.title,
                                          style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                        ),
                                        if (pack.originalPriceLabel != null) ...[
                                          const SizedBox(width: 6),
                                          Text(
                                            pack.originalPriceLabel!,
                                            style: const TextStyle(
                                              fontSize: 11,
                                              color: Color(0xFF948DA6),
                                              decoration: TextDecoration.lineThrough,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                              ElevatedButton(
                                onPressed: _recharging ? null : () => _buyPackInCall(pack, setSheetState),
                                style: ElevatedButton.styleFrom(
                                  minimumSize: const Size(74, 38),
                                  padding: const EdgeInsets.symmetric(horizontal: 14),
                                ),
                                child: Text(_recharging ? '...' : pack.priceLabel),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
              ],
            ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildVoiceAvatar({required double size, required bool ringing}) {
    final speaking = _peerSpeaking || _selfSpeaking;
    final ringColor = ringing
        ? AppColors.accentViolet
        : (_muted ? AppColors.textMuted : (speaking ? AppColors.mint : AppColors.accentViolet));
    final outerBoxSize = size + 62;

    return SizedBox(
      width: outerBoxSize,
      height: outerBoxSize,
      child: AnimatedBuilder(
        animation: _voiceAnimCtrl,
        builder: (_, child) {
          final v = _voiceAnimCtrl.value;
          final expand = ringing
              ? (v * 34)
              : (_muted ? 4.0 : (speaking ? (8 + v * 28) : (4 + sin(v * 2 * pi).abs() * 14)));
          final alpha = ringing
              ? (1 - v) * 0.25
              : (_muted ? 0.08 : (1 - (v * 0.5)) * (speaking ? 0.28 : 0.16));

          return Stack(
            alignment: Alignment.center,
            children: [
              Container(
                width: size + 26 + expand,
                height: size + 26 + expand,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: ringColor.withValues(alpha: alpha),
                ),
              ),
              Container(
                width: size + 12 + (expand * 0.45),
                height: size + 12 + (expand * 0.45),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: ringColor.withValues(alpha: _muted ? 0.25 : 0.6),
                    width: 2,
                  ),
                ),
              ),
              child!,
            ],
          );
        },
        child: Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: ringColor.withValues(alpha: 0.75), width: 2.5),
          ),
          child: AvatarArt(
            avatarId: widget.session.peer.avatarId,
            nickname: widget.session.peer.nickname,
            size: size,
          ),
        ),
      ),
    );
  }

  Widget _buildVoiceIndicator({required bool ringing}) {
    final speaking = _peerSpeaking || _selfSpeaking;
    final label = ringing
        ? (_muted ? 'Mic muted · Ringing' : 'Calling · Mic ready')
        : _muted
            ? 'Mic muted'
            : _peerSpeaking
                ? '${widget.session.peer.nickname} is speaking'
                : _selfSpeaking
                    ? 'You are speaking'
                    : 'Voice active · Live';
    final accent = ringing
        ? AppColors.accentViolet
        : (_muted ? AppColors.coral : AppColors.mint);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: accent.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            height: 20,
            child: AnimatedBuilder(
              animation: _voiceAnimCtrl,
              builder: (_, _) {
                return Row(
                  mainAxisSize: MainAxisSize.min,
                  children: List.generate(5, (i) {
                    final phase = (_voiceAnimCtrl.value * 2 * pi) + (i * 0.85);
                    final double h;
                    if (_muted) {
                      h = 4.0;
                    } else if (ringing) {
                      h = 5.0 + (sin(phase).abs() * 7.0);
                    } else if (speaking) {
                      h = 6.0 + (sin(phase).abs() * 14.0);
                    } else {
                      h = 5.0 + (sin(phase).abs() * 9.0);
                    }
                    return Container(
                      width: 3,
                      height: h,
                      margin: const EdgeInsets.symmetric(horizontal: 1.6),
                      decoration: BoxDecoration(
                        color: accent,
                        borderRadius: BorderRadius.circular(99),
                      ),
                    );
                  }),
                );
              },
            ),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: _muted ? const Color(0xFFFDA4AF) : Colors.white,
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me!;
    final isMale = me.isMale;
    final mm = (_elapsedSeconds ~/ 60).toString().padLeft(2, '0');
    final ss = (_elapsedSeconds % 60).toString().padLeft(2, '0');
    final vibeLeft = (widget.session.freeVibeCheckSeconds - _elapsedSeconds).clamp(0, 999);

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && mounted) {
          widget.appState.minimizeActiveCall();
        }
      },
      child: Scaffold(
        backgroundColor: AppColors.darkCallBg,
        body: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0xFF1A1036), AppColors.darkCallBg, Color(0xFF0A0614)],
            ),
          ),
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
              child: Column(
                children: [
                  // Top Status & Balance Bar
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            InkWell(
                              borderRadius: BorderRadius.circular(999),
                              onTap: widget.appState.minimizeActiveCall,
                              child: Tooltip(
                                message: 'Back to app (keep call running)',
                                child: Container(
                                  padding: const EdgeInsets.all(7),
                                  decoration: BoxDecoration(
                                    color: AppColors.darkCallSurface,
                                    shape: BoxShape.circle,
                                    border: Border.all(color: AppColors.darkCallBorder),
                                  ),
                                  child: const Icon(Icons.arrow_back_rounded, size: 16, color: Colors.white),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Flexible(
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: AppColors.darkCallSurface,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: AppColors.darkCallBorder),
                                ),
                                child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                _activeCallType == 'VIDEO' ? Icons.videocam_rounded : Icons.graphic_eq_rounded,
                                size: 14,
                                color: _callAccepted ? AppColors.onlineGreen : const Color(0xFFC4B5FD),
                              ),
                              const SizedBox(width: 5),
                              Flexible(
                                child: Text(
                                  !_callAccepted
                                      ? (_activeCallType == 'VIDEO' ? 'Calling Video' : 'Calling Voice')
                                      : (_activeCallType == 'VIDEO' ? 'Video Call · Private' : 'HD Audio · Private'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                      const SizedBox(width: 8),
                      if (_callAccepted && _activeCard != null) ...[
                        InkWell(
                          borderRadius: BorderRadius.circular(999),
                          onTap: _openIcebreakerSheet,
                          child: Container(
                            padding: const EdgeInsets.all(7),
                            decoration: BoxDecoration(
                              color: AppColors.darkCallSurface,
                              shape: BoxShape.circle,
                              border: Border.all(color: AppColors.darkCallBorder),
                            ),
                            child: const Icon(Icons.auto_awesome_outlined, size: 16, color: Color(0xFFE9D5FF)),
                          ),
                        ),
                        const SizedBox(width: 8),
                      ],
                      InkWell(
                        onTap: isMale ? _openInCallRechargeSheet : null,
                        borderRadius: BorderRadius.circular(999),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                          decoration: BoxDecoration(
                            color: _showLowBalanceBanner ? AppColors.danger.withValues(alpha: 0.25) : AppColors.darkCallSurface,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: _showLowBalanceBanner ? AppColors.coral : AppColors.darkCallBorder,
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                isMale ? '♥ $_remainingCoins' : '+₹${(_hostEarnedPaise / 100).toStringAsFixed(2)}',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: isMale ? const Color(0xFFFDA4AF) : const Color(0xFF6EE7B7),
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                              if (isMale) ...[
                                const SizedBox(width: 5),
                                const Icon(Icons.add_circle_rounded, size: 14, color: Color(0xFFFDA4AF)),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  const SafetyMarqueeTicker(),

                  // Notifications when triggered
                  if (_incomingGift != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.softViolet,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(giftEmojiFor((_incomingGift!['giftName'] as String?) ?? ''), style: const TextStyle(fontSize: 22)),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  '${_incomingGift!['senderNickname']} sent ${_incomingGift!['giftName']} (${_incomingGift!['giftCoins']}c)!',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                                ),
                              ),
                              InkWell(
                                onTap: () => setState(() => _incomingGift = null),
                                child: const Icon(Icons.close, size: 18),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          if (_reactedText != null)
                            Text('Sent: $_reactedText', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.mintDark))
                          else
                            Wrap(
                              spacing: 6,
                              children: ['🙏 Thank you!', '💖 Love it!', '🔥 Awesome!'].map((r) {
                                return ActionChip(
                                  label: Text(r, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                                  onPressed: () {
                                    widget.appState.socketService.emit('call:gift-reaction', {
                                      'toUserId': widget.session.peer.id,
                                      'callId': widget.session.callId,
                                      'giftName': _incomingGift!['giftName'] ?? 'Gift',
                                      'reaction': r,
                                    });
                                    setState(() => _reactedText = r);
                                  },
                                );
                              }).toList(),
                            ),
                        ],
                      ),
                    ),
                  ],

                  if (_senderReactionBanner != null) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(color: AppColors.mintBg, borderRadius: BorderRadius.circular(12)),
                      child: Text(
                        _senderReactionBanner!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: AppColors.mintDark, fontWeight: FontWeight.w700, fontSize: 12),
                      ),
                    ),
                  ],

                  if (_videoSwitchStatus == 'INCOMING' && _activeCallType == 'AUDIO') ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.softViolet,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: AppColors.accentViolet, width: 1.5),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${_videoSwitchFrom ?? widget.session.peer.nickname} wants to switch to Video Call',
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                          ),
                          Text(
                            'Cameras stay hidden until Mutual Reveal.${isMale && _videoSwitchRate != null ? " Video rate: $_videoSwitchRate c/m." : ""}',
                            style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: ElevatedButton(
                                  onPressed: _videoSwitchBusy ? null : () => _respondVideoSwitch(true),
                                  style: ElevatedButton.styleFrom(minimumSize: const Size(0, 40)),
                                  child: const Text('Accept Video'),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: _videoSwitchBusy ? null : () => _respondVideoSwitch(false),
                                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                                  child: const Text('Keep Audio'),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],

                  // Full-Screen Center Stage (Ringing vs Connected Audio vs Connected Video)
                  Expanded(
                    child: !_callAccepted
                        ? LayoutBuilder(
                            builder: (_, constraints) => SingleChildScrollView(
                              physics: const ClampingScrollPhysics(),
                              child: ConstrainedBox(
                                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    _buildVoiceAvatar(size: 100, ringing: true),
                                    const SizedBox(height: 16),
                                    Text(
                                      widget.session.peer.nickname,
                                      textAlign: TextAlign.center,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Colors.white),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      '${widget.session.peer.publicHandle} · Ringing...',
                                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFFC4B5FD)),
                                    ),
                                    const SizedBox(height: 14),
                                    _buildVoiceIndicator(ringing: true),
                                    const SizedBox(height: 12),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                                      decoration: BoxDecoration(
                                        color: AppColors.darkCallSurface,
                                        borderRadius: BorderRadius.circular(999),
                                        border: Border.all(color: AppColors.darkCallBorder),
                                      ),
                                      child: Text(
                                        'First ${widget.session.freeVibeCheckSeconds}s free once answered',
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w700,
                                          color: Color(0xFFE9D5FF),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          )
                        : _activeCallType == 'VIDEO'
                            ? Column(
                                children: [
                                  const SizedBox(height: 10),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              widget.session.peer.nickname,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white),
                                            ),
                                            Text(
                                              _inFreePreview
                                                  ? 'Free preview: ${vibeLeft}s left'
                                                  : isMale
                                                      ? '$_activeRatePerMin c/min · Spent ${_coinsSpent}c'
                                                      : 'Video Call · ${widget.session.peer.publicHandle}',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 11.5,
                                                fontWeight: FontWeight.w600,
                                                color: Color(0xFFC4B5FD),
                                                fontFeatures: AppColors.tabularFigures,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Text(
                                        '$mm:$ss',
                                        style: const TextStyle(
                                          fontSize: 22,
                                          fontWeight: FontWeight.w800,
                                          color: Colors.white,
                                          fontFeatures: AppColors.tabularFigures,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                  Expanded(
                                    child: Container(
                                      width: double.infinity,
                                      decoration: BoxDecoration(
                                        color: AppColors.darkCallSurface,
                                        borderRadius: BorderRadius.circular(26),
                                        border: Border.all(color: AppColors.darkCallBorder),
                                      ),
                                      clipBehavior: Clip.antiAlias,
                                      child: Stack(
                                        children: [
                                          if (_mutuallyRevealed && _remoteVideoTrack != null)
                                            Positioned.fill(
                                              child: VideoTrackRenderer(_remoteVideoTrack!, fit: VideoViewFit.cover),
                                            )
                                          else
                                            Center(
                                              child: Padding(
                                                padding: const EdgeInsets.all(20),
                                                child: Column(
                                                  mainAxisAlignment: MainAxisAlignment.center,
                                                  children: [
                                                    _buildVoiceAvatar(size: 88, ringing: false),
                                                    const SizedBox(height: 14),
                                                    Text(
                                                      _mutuallyRevealed
                                                          ? 'HD Video Connecting...'
                                                          : 'Camera paused',
                                                      style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800),
                                                    ),
                                                    const SizedBox(height: 4),
                                                    Text(
                                                      _mutuallyRevealed
                                                          ? 'Starting live video with ${widget.session.peer.nickname}...'
                                                          : 'Tap Reveal when you want to turn video back on.',
                                                      textAlign: TextAlign.center,
                                                      style: const TextStyle(color: Color(0xFFE0D9EE), fontSize: 12),
                                                    ),
                                                    const SizedBox(height: 12),
                                                    _buildVoiceIndicator(ringing: false),
                                                  ],
                                                ),
                                              ),
                                            ),
                                          if (_mutuallyRevealed && _localVideoTrack != null)
                                            Positioned(
                                              right: 12,
                                              top: 12,
                                              width: 84,
                                              height: 118,
                                              child: ClipRRect(
                                                borderRadius: BorderRadius.circular(14),
                                                child: VideoTrackRenderer(_localVideoTrack!, fit: VideoViewFit.cover),
                                              ),
                                            ),
                                          Positioned(
                                            bottom: 10,
                                            left: 12,
                                            right: 12,
                                            child: Center(
                                              child: Container(
                                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                                decoration: BoxDecoration(color: Colors.black45, borderRadius: BorderRadius.circular(999)),
                                                child: Text(
                                                  '🔒 ${me.publicHandle} · Protected',
                                                  style: const TextStyle(color: Colors.white70, fontSize: 10.5, fontWeight: FontWeight.w700),
                                                ),
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ],
                              )
                            : LayoutBuilder(
                                builder: (_, constraints) => SingleChildScrollView(
                                  physics: const ClampingScrollPhysics(),
                                  child: ConstrainedBox(
                                    constraints: BoxConstraints(minHeight: constraints.maxHeight),
                                    child: Column(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        _buildVoiceAvatar(size: 108, ringing: false),
                                        const SizedBox(height: 14),
                                        Text(
                                          widget.session.peer.nickname,
                                          textAlign: TextAlign.center,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Colors.white),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          '${widget.session.peer.publicHandle} · $_mediaStatus',
                                          textAlign: TextAlign.center,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 12, color: Color(0xFFB5AACC)),
                                        ),
                                        const SizedBox(height: 10),
                                        Text(
                                          '$mm:$ss',
                                          textAlign: TextAlign.center,
                                          style: const TextStyle(
                                            fontSize: 36,
                                            fontWeight: FontWeight.w800,
                                            color: Colors.white,
                                            height: 1.05,
                                            fontFeatures: AppColors.tabularFigures,
                                          ),
                                        ),
                                        const SizedBox(height: 12),
                                        _buildVoiceIndicator(ringing: false),
                                        const SizedBox(height: 10),
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                                          decoration: BoxDecoration(
                                            color: _inFreePreview
                                                ? AppColors.mint.withValues(alpha: 0.16)
                                                : AppColors.darkCallSurface,
                                            borderRadius: BorderRadius.circular(999),
                                            border: Border.all(color: AppColors.darkCallBorder),
                                          ),
                                          child: Text(
                                            _inFreePreview
                                                ? 'Free preview: ${vibeLeft}s left · ${isMale ? "$_activeRatePerMin c/min after" : "Earning after intro"}'
                                                : isMale
                                                    ? '$_activeRatePerMin coins/min · Spent ${_coinsSpent}c'
                                                    : 'Connected · Private Voice Call',
                                            style: const TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w700,
                                              color: Color(0xFFE7E2F4),
                                              fontFeatures: AppColors.tabularFigures,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                  ),

                  if (_videoSwitchNotice != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _videoSwitchNotice!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFFC4B5FD)),
                    ),
                  ],

                  if (_showLowBalanceBanner) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      decoration: BoxDecoration(
                        color: (_estimatedPaidSecondsLeft <= 20 ? AppColors.danger : const Color(0xFFD97706))
                            .withValues(alpha: 0.22),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: _estimatedPaidSecondsLeft <= 20 ? AppColors.coral : const Color(0xFFFBBF24),
                        ),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            Icons.warning_amber_rounded,
                            size: 18,
                            color: _estimatedPaidSecondsLeft <= 20 ? const Color(0xFFFDA4AF) : const Color(0xFFFDE68A),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _estimatedPaidSecondsLeft <= 0
                                  ? 'Heart balance is empty! Recharge now to keep talking.'
                                  : 'Low balance · ~${_estimatedPaidSecondsLeft}s left. Recharge to stay on call.',
                              style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white),
                            ),
                          ),
                          const SizedBox(width: 8),
                          ElevatedButton(
                            onPressed: _openInCallRechargeSheet,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.coral,
                              foregroundColor: Colors.white,
                              minimumSize: const Size(0, 34),
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                            ),
                            child: const Text('Add Coins', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                          ),
                        ],
                      ),
                    ),
                  ],

                  const SizedBox(height: 12),

                  // Primary Video Toggle CTA (when connected, unless incoming prompt is already shown or Video disabled)
                  if (_callAccepted &&
                      !(_activeCallType == 'AUDIO' && _videoSwitchStatus == 'INCOMING') &&
                      (_activeCallType == 'VIDEO' ||
                          (widget.session.peer.acceptsVideo &&
                              (!(widget.appState.me?.isFemale ?? false) || (widget.appState.me?.acceptsVideo ?? true))))) ...[
                    SizedBox(
                      width: double.infinity,
                      height: 46,
                      child: _activeCallType == 'VIDEO'
                          ? ElevatedButton.icon(
                              onPressed: _toggleReveal,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: _mutuallyRevealed ? AppColors.danger : AppColors.accentViolet,
                              ),
                              icon: Icon(_mutuallyRevealed ? Icons.visibility_off : Icons.visibility),
                              label: Text(
                                _mutuallyRevealed
                                    ? 'Hide video instantly'
                                    : (_myRevealConsent ? 'Waiting for peer...' : 'Request mutual reveal'),
                              ),
                            )
                          : ElevatedButton.icon(
                              onPressed: !_videoSwitchBusy ? _requestOrCancelVideoSwitch : null,
                              icon: const Icon(Icons.videocam_rounded),
                              label: Text(_videoSwitchStatus == 'REQUESTING' ? 'Waiting… Tap to Cancel' : 'Switch to Video Call'),
                            ),
                    ),
                    const SizedBox(height: 14),
                  ],

                  // Full-Screen Bottom Action Dock
                  if (!_callAccepted)
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _DockButton(
                          icon: _muted ? Icons.mic_off : Icons.mic,
                          label: _muted ? 'Unmute' : 'Mute',
                          active: _muted,
                          onTap: () {
                            setState(() => _muted = !_muted);
                            _room?.localParticipant?.setMicrophoneEnabled(!_muted).catchError((_) => null);
                          },
                        ),
                        _DockButton(
                          icon: _speakerOn ? Icons.volume_up_rounded : Icons.hearing_rounded,
                          label: _speakerOn ? 'Speaker' : 'Earpiece',
                          active: _speakerOn,
                          onTap: _toggleSpeakerMode,
                        ),
                        _DockButton(
                          icon: Icons.call_end_rounded,
                          label: 'End',
                          danger: true,
                          onTap: () => _endCallAndClose('USER_ENDED'),
                        ),
                      ],
                    )
                  else
                    Row(
                      children: [
                        Expanded(
                          child: _DockButton(
                            icon: _muted ? Icons.mic_off : Icons.mic,
                            label: _muted ? 'Unmute' : 'Mute',
                            active: _muted,
                            onTap: () {
                              setState(() => _muted = !_muted);
                              _room?.localParticipant?.setMicrophoneEnabled(!_muted).catchError((_) => null);
                            },
                          ),
                        ),
                        Expanded(
                          child: _DockButton(
                            icon: _activeCallType == 'VIDEO' ? (_camOff ? Icons.videocam_off : Icons.videocam) : Icons.videocam,
                            label: _activeCallType == 'VIDEO'
                                ? (_camOff ? 'Cam off' : 'Camera')
                                : (_videoSwitchStatus == 'INCOMING' ? 'Accept' : 'Video'),
                            active: _videoSwitchStatus == 'REQUESTING' || _videoSwitchStatus == 'INCOMING',
                            onTap: _activeCallType == 'VIDEO' && _mutuallyRevealed
                                ? () {
                                    setState(() => _camOff = !_camOff);
                                    _room?.localParticipant?.setCameraEnabled(!_camOff).catchError((_) => null);
                                  }
                                : _activeCallType == 'VIDEO'
                                    ? _toggleReveal
                                    : _videoSwitchStatus == 'INCOMING'
                                        ? () => _respondVideoSwitch(true)
                                        : _requestOrCancelVideoSwitch,
                          ),
                        ),
                        if (isMale)
                          Expanded(
                            child: _DockButton(
                              icon: Icons.card_giftcard_rounded,
                              label: 'Gift',
                              tint: AppColors.coral,
                              onTap: _openBoysGiftSheet,
                            ),
                          )
                        else
                          Expanded(
                            child: _DockButton(
                              icon: Icons.push_pin_rounded,
                              label: 'Pin+Note',
                              active: _favorited,
                              onTap: _openGirlsPinNoteSheet,
                            ),
                          ),
                        Expanded(
                          child: _DockButton(
                            icon: _speakerOn ? Icons.volume_up_rounded : Icons.hearing_rounded,
                            label: _speakerOn ? 'Speaker' : 'Earpiece',
                            active: _speakerOn,
                            onTap: _toggleSpeakerMode,
                          ),
                        ),
                        Expanded(
                          child: _DockButton(
                            icon: Icons.flag_outlined,
                            label: 'Report',
                            tint: const Color(0xFFFDA4AF),
                            onTap: _showReportDialog,
                          ),
                        ),
                        Expanded(
                          child: _DockButton(
                            icon: Icons.call_end_rounded,
                            label: 'End',
                            danger: true,
                            onTap: () => _endCallAndClose('USER_ENDED'),
                          ),
                        ),
                      ],
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DockButton extends StatelessWidget {
  const _DockButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.active = false,
    this.danger = false,
    this.tint,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool active;
  final bool danger;
  final Color? tint;

  @override
  Widget build(BuildContext context) {
    final bg = danger
        ? AppColors.coral
        : active
            ? AppColors.accentViolet
            : AppColors.darkCallSurface;
    final fg = (danger || active) ? Colors.white : (tint ?? Colors.white);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: bg,
                  shape: BoxShape.circle,
                  border: (danger || active) ? null : Border.all(color: AppColors.darkCallBorder),
                ),
                child: Icon(icon, color: fg, size: 21),
              ),
              const SizedBox(height: 5),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  label,
                  maxLines: 1,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: danger ? AppColors.coral : const Color(0xFFE7E2F4),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReportBlockDialog extends StatefulWidget {
  const _ReportBlockDialog({
    required this.appState,
    required this.peerId,
    required this.peerNickname,
    required this.callId,
  });

  final AppState appState;
  final String peerId;
  final String peerNickname;
  final String callId;

  @override
  State<_ReportBlockDialog> createState() => _ReportBlockDialogState();
}

class _ReportBlockDialogState extends State<_ReportBlockDialog> {
  String _selectedReason = 'Nudity';
  final TextEditingController _detailsCtrl = TextEditingController();
  bool _submitting = false;
  String? _submitError;

  @override
  void dispose() {
    _detailsCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final token = widget.appState.token;
    setState(() {
      _submitting = true;
      _submitError = null;
    });
    try {
      if (token != null && token != 'preview-demo-token') {
        await widget.appState.callRepo.submitReport(
          token,
          reportedUserId: widget.peerId,
          callId: widget.callId,
          reason: _selectedReason,
          details: _detailsCtrl.text.trim(),
          blockUser: true,
        );
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _submitting = false;
          _submitError = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(
        'Report & Block ${widget.peerNickname}',
        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            DropdownButtonFormField<String>(
              initialValue: _selectedReason,
              isExpanded: true,
              decoration: const InputDecoration(
                isDense: true,
                contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              ),
              items: const [
                DropdownMenuItem(value: 'Nudity', child: Text('Nudity', overflow: TextOverflow.ellipsis)),
                DropdownMenuItem(
                  value: 'Sexual Conduct',
                  child: Text('Sexual Conduct', overflow: TextOverflow.ellipsis),
                ),
                DropdownMenuItem(
                  value: 'Not Responding',
                  child: Text('Not Responding', overflow: TextOverflow.ellipsis),
                ),
                DropdownMenuItem(
                  value: 'Abusive / Harassment',
                  child: Text('Abusive / Harassment', overflow: TextOverflow.ellipsis),
                ),
                DropdownMenuItem(
                  value: 'Asking Personal Info',
                  child: Text('Asking Personal Info / Scam', overflow: TextOverflow.ellipsis),
                ),
              ],
              onChanged: _submitting
                  ? null
                  : (v) {
                      if (v != null) setState(() => _selectedReason = v);
                    },
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _detailsCtrl,
              enabled: !_submitting,
              maxLines: 2,
              decoration: const InputDecoration(hintText: 'Optional details...'),
            ),
            if (_submitError != null) ...[
              const SizedBox(height: 8),
              Text(
                _submitError!,
                style: const TextStyle(fontSize: 12, color: AppColors.danger, fontWeight: FontWeight.w600),
              ),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _submitting ? null : () => Navigator.of(context).pop(false),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          onPressed: _submitting ? null : _submit,
          style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
          child: Text(_submitting ? 'Reporting...' : 'End & Report'),
        ),
      ],
    );
  }
}
