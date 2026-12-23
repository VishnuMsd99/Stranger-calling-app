import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../../data/models/user_profile.dart';
import '../../core/avatar_art.dart';

enum _PreCallPhase { searching, connecting, noHosts }

/// Full-screen Pre-Call Matching & "No Hosts Online" experience for Random Audio / Video calls.
class PreCallMatchingScreen extends StatefulWidget {
  const PreCallMatchingScreen({
    super.key,
    required this.appState,
    required this.callType,
  });

  final AppState appState;
  final String callType; // 'AUDIO' | 'VIDEO'

  @override
  State<PreCallMatchingScreen> createState() => _PreCallMatchingScreenState();
}

class _PreCallMatchingScreenState extends State<PreCallMatchingScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _radarCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  )..repeat();

  _PreCallPhase _phase = _PreCallPhase.searching;
  PublicProfile? _matchedHost;
  String? _statusNote;
  int _elapsedSec = 0;
  Timer? _secTimer;
  Timer? _matchTimeoutTimer;
  bool _cancelled = false;

  @override
  void initState() {
    super.initState();
    _beginMatch();
  }

  @override
  void dispose() {
    _cancelled = true;
    _secTimer?.cancel();
    _matchTimeoutTimer?.cancel();
    _radarCtrl.dispose();
    super.dispose();
  }

  String _languageName(String code) {
    if (code == 'ALL') return 'All Languages';
    for (final l in widget.appState.languages) {
      if (l.code == code) return l.label;
    }
    return code.toUpperCase();
  }

  Future<void> _beginMatch({bool forceAllLanguages = false}) async {
    final appState = widget.appState;
    if (forceAllLanguages) {
      appState.selectedLanguage = 'ALL';
    }
    _secTimer?.cancel();
    _matchTimeoutTimer?.cancel();
    setState(() {
      _phase = _PreCallPhase.searching;
      _matchedHost = null;
      _statusNote = null;
      _elapsedSec = 0;
    });

    _secTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _elapsedSec += 1);
    });

    final activeLang = appState.selectedLanguage;
    final wantsVideo = widget.callType == 'VIDEO';
    final eligible = appState.hosts
        .where(
          (h) =>
              h.isOnline &&
              !h.isBusy &&
              (wantsVideo ? h.acceptsVideo : h.acceptsAudio) &&
              (activeLang == 'ALL' || h.languages.contains(activeLang)),
        )
        .toList();

    // Brief visual pre-connect search phase before dialing so users see who is connecting
    await Future<void>.delayed(const Duration(milliseconds: 850));
    if (_cancelled || !mounted) return;

    if (eligible.isNotEmpty) {
      final picked = eligible[Random().nextInt(eligible.length)];
      setState(() {
        _phase = _PreCallPhase.connecting;
        _matchedHost = picked;
      });

      await Future<void>.delayed(const Duration(milliseconds: 550));
      if (_cancelled || !mounted) return;

      try {
        await appState.startDirectCall(
          picked.id,
          widget.callType,
          topic: picked.moods.isNotEmpty ? picked.moods.first : appState.selectedMood,
        );
        if (mounted && Navigator.of(context).canPop()) {
          Navigator.of(context).pop();
        }
      } catch (err) {
        if (!mounted) return;
        setState(() {
          _phase = _PreCallPhase.noHosts;
          _statusNote = err.toString().replaceFirst('Exception: ', '');
        });
      }
      return;
    }

    // Preview mode with 0 eligible hosts -> show No Hosts Online screen cleanly
    if (appState.token == 'preview-demo-token' || appState.token == null) {
      _secTimer?.cancel();
      if (mounted) {
        setState(() => _phase = _PreCallPhase.noHosts);
      }
      return;
    }

    // Live roulette queue with 10s cap before showing "No hosts online right now"
    _matchTimeoutTimer = Timer(const Duration(seconds: 10), () {
      if (!_cancelled && mounted && _phase == _PreCallPhase.searching) {
        widget.appState.callRepo.leaveRoulette(appState.token!).catchError((_) {});
        setState(() => _phase = _PreCallPhase.noHosts);
      }
    });

    try {
      final res = await appState.callRepo.joinRoulette(
        appState.token!,
        callType: widget.callType,
        language: appState.selectedLanguage,
        mood: appState.selectedMood,
      );
      if (_cancelled || !mounted) return;
      _matchTimeoutTimer?.cancel();
      if (res['matched'] == true) {
        final session = ActiveCallSession.fromJson(res);
        setState(() {
          _phase = _PreCallPhase.connecting;
          _matchedHost = session.peer;
        });
        await Future<void>.delayed(const Duration(milliseconds: 450));
        if (_cancelled || !mounted) return;
        appState.setActiveCallFromSession(session);
        if (Navigator.of(context).canPop()) {
          Navigator.of(context).pop();
        }
      } else {
        setState(() => _phase = _PreCallPhase.noHosts);
      }
    } catch (err) {
      _matchTimeoutTimer?.cancel();
      if (!_cancelled && mounted) {
        setState(() {
          _phase = _PreCallPhase.noHosts;
          _statusNote = err.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  Future<void> _goBackHome() async {
    _cancelled = true;
    _secTimer?.cancel();
    _matchTimeoutTimer?.cancel();
    final t = widget.appState.token;
    if (t != null && t != 'preview-demo-token') {
      await widget.appState.callRepo.leaveRoulette(t).catchError((_) {});
    }
    if (mounted && Navigator.of(context).canPop()) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isVideo = widget.callType == 'VIDEO';
    final langLabel = _languageName(widget.appState.selectedLanguage);
    final freeSec = widget.appState.rates.freeVibeCheckSeconds;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _goBackHome();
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
              padding: const EdgeInsets.fromLTRB(22, 16, 22, 28),
              child: Column(
                children: [
                  // Top Bar
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.08),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.darkCallBorder),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                isVideo ? Icons.videocam_rounded : Icons.call_rounded,
                                size: 14,
                                color: isVideo ? AppColors.coral : const Color(0xFFC4B5FD),
                              ),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  'Random ${isVideo ? "Video" : "Audio"} · $langLabel',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.10),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.darkCallBorder),
                        ),
                        child: Text(
                          'First ${freeSec}s free',
                          style: const TextStyle(
                            color: Color(0xFFE9D5FF),
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),

                  const Spacer(),

                  if (_phase == _PreCallPhase.noHosts) ...[
                    // Dedicated Empty-Online-Hosts Screen
                    Container(
                      width: 112,
                      height: 112,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.coral.withValues(alpha: 0.14),
                        border: Border.all(color: AppColors.coral.withValues(alpha: 0.4), width: 2),
                      ),
                      child: const Icon(
                        Icons.wifi_tethering_off_rounded,
                        size: 50,
                        color: AppColors.coral,
                      ),
                    ),
                    const SizedBox(height: 22),
                    const Text(
                      'No hosts online right now',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _statusNote ??
                          (widget.appState.selectedLanguage == 'ALL'
                              ? 'All hosts are currently busy or offline. Please try again in a moment.'
                              : 'No hosts are currently free in $langLabel. Try All Languages or go back home.'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xFFC4B5FD),
                        fontSize: 13.5,
                        height: 1.45,
                      ),
                    ),
                    const Spacer(),
                    if (widget.appState.selectedLanguage != 'ALL') ...[
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: () => _beginMatch(forceAllLanguages: true),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.accentViolet,
                            foregroundColor: Colors.white,
                          ),
                          icon: const Icon(Icons.public_rounded, size: 18),
                          label: const Text('Try All Languages'),
                        ),
                      ),
                      const SizedBox(height: 10),
                    ] else ...[
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: OutlinedButton.icon(
                          onPressed: () => _beginMatch(),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: Colors.white,
                            side: const BorderSide(color: AppColors.darkCallBorder),
                          ),
                          icon: const Icon(Icons.refresh_rounded, size: 18),
                          label: const Text('Try Again'),
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                    SizedBox(
                      width: double.infinity,
                      height: 50,
                      child: ElevatedButton.icon(
                        onPressed: _goBackHome,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.white,
                          foregroundColor: AppColors.primaryPlum,
                        ),
                        icon: const Icon(Icons.home_rounded, size: 19),
                        label: const Text('Go Back Home', style: TextStyle(fontWeight: FontWeight.w800)),
                      ),
                    ),
                  ] else ...[
                    // Searching / Connecting Animated Radar Stage (fixed-size box prevents layout bounce)
                    SizedBox(
                      width: 192,
                      height: 192,
                      child: AnimatedBuilder(
                        animation: _radarCtrl,
                        builder: (_, child) {
                          final v = _radarCtrl.value;
                          return Stack(
                            alignment: Alignment.center,
                            children: [
                              Container(
                                width: 146 + (v * 44),
                                height: 146 + (v * 44),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: (isVideo ? AppColors.coral : AppColors.accentViolet)
                                      .withValues(alpha: (1 - v) * 0.22),
                                ),
                              ),
                              Container(
                                width: 120 + (v * 22),
                                height: 120 + (v * 22),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: (isVideo ? AppColors.coral : AppColors.accentViolet)
                                        .withValues(alpha: (1 - v) * 0.55),
                                    width: 2,
                                  ),
                                ),
                              ),
                              child!,
                            ],
                          );
                        },
                        child: _matchedHost != null
                            ? Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: isVideo ? AppColors.coral : AppColors.accentViolet,
                                    width: 2.5,
                                  ),
                                ),
                                child: AvatarArt(
                                  avatarId: _matchedHost!.avatarId,
                                  nickname: _matchedHost!.nickname,
                                  size: 96,
                                ),
                              )
                            : Container(
                                width: 96,
                                height: 96,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  gradient: LinearGradient(
                                    begin: Alignment.topLeft,
                                    end: Alignment.bottomRight,
                                    colors: isVideo
                                        ? [AppColors.coral, const Color(0xFFE11D48)]
                                        : [AppColors.accentViolet, AppColors.accentVioletDark],
                                  ),
                                ),
                                child: Icon(
                                  isVideo ? Icons.videocam_rounded : Icons.graphic_eq_rounded,
                                  size: 42,
                                  color: Colors.white,
                                ),
                              ),
                      ),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      _phase == _PreCallPhase.connecting && _matchedHost != null
                          ? 'Connecting to ${_matchedHost!.nickname}...'
                          : 'Finding an online host...',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _phase == _PreCallPhase.connecting
                          ? 'Securing private ${isVideo ? "video" : "audio"} room...'
                          : 'Searching $langLabel hosts (${_elapsedSec}s)',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xFFC4B5FD),
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                    const SizedBox(height: 18),
                    // Animated Voice Readiness Bars (fixed height prevents layout shift)
                    SizedBox(
                      height: 28,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(7, (i) {
                          return AnimatedBuilder(
                            animation: _radarCtrl,
                            builder: (_, _) {
                              final phase = ((_radarCtrl.value * 2 * pi) + (i * 0.7));
                              final h = 10 + (sin(phase).abs() * 16);
                              return Container(
                                width: 4,
                                height: h,
                                margin: const EdgeInsets.symmetric(horizontal: 3),
                                decoration: BoxDecoration(
                                  color: i.isEven ? AppColors.mint : AppColors.accentViolet,
                                  borderRadius: BorderRadius.circular(99),
                                ),
                              );
                            },
                          );
                        }),
                      ),
                    ),
                    const Spacer(),
                    SizedBox(
                      width: double.infinity,
                      height: 50,
                      child: OutlinedButton.icon(
                        onPressed: _goBackHome,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          backgroundColor: Colors.white.withValues(alpha: 0.06),
                          side: const BorderSide(color: AppColors.darkCallBorder),
                        ),
                        icon: const Icon(Icons.arrow_back_rounded, size: 19),
                        label: const Text('Cancel & Go Back', style: TextStyle(fontWeight: FontWeight.w800)),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
