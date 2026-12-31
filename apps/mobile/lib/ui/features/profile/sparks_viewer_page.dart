import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../../data/models/user_profile.dart';
import '../../core/avatar_art.dart';
import 'user_profile_page.dart';
import 'vibe_video_controller.dart';

class SparksViewerPage extends StatefulWidget {
  const SparksViewerPage({
    super.key,
    required this.appState,
    required this.host,
    required this.sparks,
    this.initialIndex = 0,
    this.onOpenProfile,
  });

  final AppState appState;
  final PublicProfile host;
  final List<SparkItem> sparks;
  final int initialIndex;
  final VoidCallback? onOpenProfile;

  @override
  State<SparksViewerPage> createState() => _SparksViewerPageState();
}

class _SparksViewerPageState extends State<SparksViewerPage> with SingleTickerProviderStateMixin {
  static const _reactionEmojis = ['❤️', '🔥', '😍', '👏', '😂', '✨'];

  late final List<SparkItem> _orderedSparks;
  late int _index;
  late final AnimationController _storyCtrl;
  AudioPlayer? _audioPlayer;
  StreamSubscription<void>? _completeSub;
  bool _playingAudio = false;
  VideoPlayerController? _videoCtrl;
  String? _videoTempPath;
  bool _playingVideo = false;
  bool _loadingVideo = false;
  bool _deleting = false;
  bool _pausedByHold = false;
  final Map<String, String?> _myReactions = {};
  final Map<String, int> _reactionTotals = {};
  final Map<String, List<SparkReactionCount>> _reactionBreakdowns = {};
  String? _floatingReaction;
  final List<({int id, String emoji, double seed})> _reactionBursts = [];
  int _burstSeq = 0;

  @override
  void initState() {
    super.initState();
    _storyCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 6))
      ..addStatusListener((status) {
        if (status == AnimationStatus.completed && mounted && !_deleting && !_pausedByHold) {
          _next();
        }
      });
    _orderedSparks = widget.initialIndex == 0
        ? (List<SparkItem>.of(widget.sparks)..sort((a, b) => b.createdAt.compareTo(a.createdAt)))
        : List<SparkItem>.of(widget.sparks);
    for (final s in _orderedSparks) {
      _myReactions[s.id] = s.myReaction;
      _reactionTotals[s.id] = s.reactionCount;
      _reactionBreakdowns[s.id] = s.reactions;
    }
    _index = widget.initialIndex.clamp(0, _orderedSparks.isEmpty ? 0 : _orderedSparks.length - 1);
    _markCurrentViewed();
  }

  Future<void> _sendReaction(SparkItem spark, String emoji) async {
    final prevMine = _myReactions[spark.id];
    final prevTotal = _reactionTotals[spark.id] ?? 0;
    final prevBreakdown = List<SparkReactionCount>.from(_reactionBreakdowns[spark.id] ?? const []);
    final nextMine = prevMine == emoji ? null : emoji;

    // Optimistic update
    final map = <String, int>{for (final r in prevBreakdown) r.emoji: r.count};
    if (prevMine != null && map.containsKey(prevMine)) {
      map[prevMine] = (map[prevMine]! - 1).clamp(0, 999999);
      if (map[prevMine] == 0) map.remove(prevMine);
    }
    if (nextMine != null) {
      map[nextMine] = (map[nextMine] ?? 0) + 1;
    }
    final nextBreakdown = map.entries
        .map((e) => SparkReactionCount(emoji: e.key, count: e.value))
        .toList()
      ..sort((a, b) => b.count.compareTo(a.count));
    final nextTotal = nextBreakdown.fold<int>(0, (sum, r) => sum + r.count);

    setState(() {
      _myReactions[spark.id] = nextMine;
      _reactionTotals[spark.id] = nextTotal;
      _reactionBreakdowns[spark.id] = nextBreakdown;
      if (nextMine != null) {
        _floatingReaction = nextMine;
        for (var i = 0; i < 6; i++) {
          final bid = ++_burstSeq;
          _reactionBursts.add((id: bid, emoji: nextMine, seed: (i - 2.5) * 0.42));
          Future<void>.delayed(const Duration(milliseconds: 1250), () {
            if (mounted) {
              setState(() => _reactionBursts.removeWhere((b) => b.id == bid));
            }
          });
        }
      }
    });
    if (nextMine != null) {
      Future<void>.delayed(const Duration(milliseconds: 950), () {
        if (mounted && _floatingReaction == nextMine) {
          setState(() => _floatingReaction = null);
        }
      });
    }

    try {
      final res = await widget.appState.reactToSpark(spark.id, emoji);
      if (!mounted) return;
      final serverBreakdown = (res['reactions'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(SparkReactionCount.fromJson)
          .toList();
      setState(() {
        _myReactions[spark.id] = res['myReaction'] as String?;
        _reactionTotals[spark.id] = (res['reactionCount'] as num?)?.toInt() ?? nextTotal;
        if (serverBreakdown.isNotEmpty || _reactionTotals[spark.id] == 0) {
          _reactionBreakdowns[spark.id] = serverBreakdown;
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _myReactions[spark.id] = prevMine;
        _reactionTotals[spark.id] = prevTotal;
        _reactionBreakdowns[spark.id] = prevBreakdown;
      });
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  void dispose() {
    _storyCtrl.dispose();
    _completeSub?.cancel();
    _audioPlayer?.dispose();
    _disposeVideo();
    super.dispose();
  }

  void _startStoryTimer(Duration duration) {
    if (!mounted) return;
    _storyCtrl.stop();
    _storyCtrl.duration = duration;
    _storyCtrl.forward(from: 0.0);
  }

  void _pauseStoryHold() {
    if (_pausedByHold) return;
    setState(() => _pausedByHold = true);
    _storyCtrl.stop();
    if (_playingAudio) _audioPlayer?.pause();
    if (_playingVideo) _videoCtrl?.pause();
  }

  void _resumeStoryHold() {
    if (!_pausedByHold) return;
    setState(() => _pausedByHold = false);
    if (_storyCtrl.value < 1.0) {
      _storyCtrl.forward();
    }
    if (_playingAudio) _audioPlayer?.resume();
    if (_playingVideo) _videoCtrl?.play();
  }

  void _disposeVideo() {
    try {
      _videoCtrl?.dispose();
    } catch (_) {}
    _videoCtrl = null;
    _playingVideo = false;
    _loadingVideo = false;
    cleanupVibeTempFile(_videoTempPath);
    _videoTempPath = null;
  }

  void _markCurrentViewed() {
    if (_orderedSparks.isEmpty) return;
    _storyCtrl.stop();
    _pausedByHold = false;
    final spark = _orderedSparks[_index];
    widget.appState.markSparkViewed(spark.id);
    _stopAudio();
    _disposeVideo();
    if (spark.mediaType == 'AUDIO' && spark.mediaUrl != null && spark.mediaUrl!.isNotEmpty) {
      _playAudio(spark.mediaUrl!);
    } else if (spark.mediaType == 'VIDEO' && spark.mediaUrl != null && spark.mediaUrl!.isNotEmpty) {
      _initAndPlayVideo(spark.id, spark.mediaUrl!);
    } else {
      _startStoryTimer(const Duration(seconds: 6));
    }
  }

  Future<void> _initAndPlayVideo(String sparkId, String src) async {
    if (mounted) setState(() => _loadingVideo = true);
    final handle = await createVibeVideoController(src);
    if (!mounted ||
        _orderedSparks.isEmpty ||
        _orderedSparks[_index].id != sparkId) {
      try {
        await handle.controller?.dispose();
      } catch (_) {}
      cleanupVibeTempFile(handle.tempFilePath);
      return;
    }
    final ctrl = handle.controller;
    if (ctrl == null) {
      setState(() {
        _loadingVideo = false;
        _playingVideo = false;
      });
      _startStoryTimer(const Duration(seconds: 6));
      return;
    }
    try {
      await ctrl.setLooping(false);
      await ctrl.play();
      if (!mounted) return;
      final vidDur = ctrl.value.duration;
      final effectiveDur = vidDur.inSeconds >= 2 ? vidDur : const Duration(seconds: 15);
      setState(() {
        _videoCtrl = ctrl;
        _videoTempPath = handle.tempFilePath;
        _loadingVideo = false;
        _playingVideo = true;
      });
      _startStoryTimer(effectiveDur);
    } catch (_) {
      setState(() {
        _videoCtrl = ctrl;
        _videoTempPath = handle.tempFilePath;
        _loadingVideo = false;
        _playingVideo = false;
      });
      _startStoryTimer(const Duration(seconds: 6));
    }
  }

  Future<void> _toggleVideoPlayback() async {
    final ctrl = _videoCtrl;
    if (ctrl == null) return;
    if (ctrl.value.isPlaying) {
      await ctrl.pause();
      _storyCtrl.stop();
      if (mounted) setState(() => _playingVideo = false);
    } else {
      await ctrl.play();
      _storyCtrl.forward();
      if (mounted) setState(() => _playingVideo = true);
    }
  }

  Future<void> _stopAudio() async {
    await _audioPlayer?.stop();
    if (mounted) setState(() => _playingAudio = false);
  }

  Future<void> _playAudio(String src) async {
    try {
      final player = _audioPlayer ??= AudioPlayer();
      _completeSub?.cancel();
      _completeSub = player.onPlayerComplete.listen((_) {
        if (!mounted) return;
        setState(() => _playingAudio = false);
        _next();
      });
      if (_playingAudio) {
        await player.stop();
        _storyCtrl.stop();
        if (mounted) setState(() => _playingAudio = false);
        return;
      }
      if (mounted) setState(() => _playingAudio = true);
      if (src.startsWith('data:')) {
        final commaIdx = src.indexOf(',');
        if (commaIdx > 0) {
          final bytes = base64Decode(src.substring(commaIdx + 1));
          await player.play(BytesSource(bytes));
          final d = await player.getDuration();
          final audioDur = (d != null && d.inSeconds >= 2) ? d : const Duration(seconds: 15);
          _startStoryTimer(audioDur);
          return;
        }
      } else if (src.startsWith('http')) {
        await player.play(UrlSource(src));
        final d = await player.getDuration();
        final audioDur = (d != null && d.inSeconds >= 2) ? d : const Duration(seconds: 15);
        _startStoryTimer(audioDur);
        return;
      }
      if (mounted) setState(() => _playingAudio = false);
      _startStoryTimer(const Duration(seconds: 6));
    } catch (_) {
      if (mounted) setState(() => _playingAudio = false);
      _startStoryTimer(const Duration(seconds: 6));
    }
  }

  List<Color> _bgGradient(String tone) {
    switch (tone) {
      case 'rose':
        return const [Color(0xFF881337), Color(0xFFE11D48)];
      case 'emerald':
        return const [Color(0xFF064E3B), Color(0xFF059669)];
      case 'night':
        return const [Color(0xFF0F0A1E), Color(0xFF312E81)];
      default:
        return const [Color(0xFF281A52), Color(0xFF6D28D9)];
    }
  }

  void _next() {
    if (_index + 1 < _orderedSparks.length) {
      setState(() => _index += 1);
      _markCurrentViewed();
    } else {
      Navigator.of(context).pop();
    }
  }

  void _prev() {
    if (_index > 0) {
      setState(() => _index -= 1);
      _markCurrentViewed();
    }
  }

  Future<void> _deleteCurrent() async {
    final spark = _orderedSparks[_index];
    _storyCtrl.stop();
    setState(() => _deleting = true);
    try {
      await widget.appState.deleteSpark(spark.id);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() => _deleting = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  String _timeAgoLabel(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return 'Active';
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inHours < 1) return '${diff.inMinutes}m ago';
    return '${diff.inHours}h ago';
  }

  @override
  Widget build(BuildContext context) {
    if (_orderedSparks.isEmpty) {
      return Scaffold(
        backgroundColor: AppColors.darkCallBg,
        body: Center(
          child: TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('No active Vibes', style: TextStyle(color: Colors.white)),
          ),
        ),
      );
    }

    final spark = _orderedSparks[_index];
    final isMine = widget.appState.me?.id == widget.host.id;
    final myReaction = _myReactions[spark.id];
    final reactionTotal = _reactionTotals[spark.id] ?? spark.reactionCount;
    final reactionBreakdown = _reactionBreakdowns[spark.id] ?? spark.reactions;

    return Scaffold(
      backgroundColor: AppColors.darkCallBg,
      body: SafeArea(
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: _bgGradient(spark.bgTone),
            ),
          ),
          child: Column(
            children: [
                // Top segment animated progress bars (WhatsApp / Instagram Status style)
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                  child: AnimatedBuilder(
                    animation: _storyCtrl,
                    builder: (_, _) => Row(
                      children: List.generate(_orderedSparks.length, (i) {
                        final fill = i < _index ? 1.0 : (i == _index ? _storyCtrl.value : 0.0);
                        return Expanded(
                          child: Container(
                            height: 3.5,
                            margin: const EdgeInsets.symmetric(horizontal: 2),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.28),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: FractionallySizedBox(
                              alignment: Alignment.centerLeft,
                              widthFactor: fill.clamp(0.0, 1.0),
                              child: Container(color: Colors.white),
                            ),
                          ),
                        );
                      }),
                    ),
                  ),
                ),

                // Header Bar
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                  child: Row(
                    children: [
                      Expanded(
                        child: InkWell(
                          onTap: () {
                            if (widget.onOpenProfile != null) {
                              Navigator.of(context).pop();
                              widget.onOpenProfile!();
                            }
                          },
                          borderRadius: BorderRadius.circular(999),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              AvatarArt(avatarId: widget.host.avatarId, nickname: widget.host.nickname, size: 36),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Flexible(
                                          child: Text(
                                            widget.host.nickname,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 14,
                                              fontWeight: FontWeight.w800,
                                            ),
                                          ),
                                        ),
                                        if (widget.host.isVerifiedHost) ...[
                                          const SizedBox(width: 4),
                                          const Icon(Icons.verified_rounded, size: 14, color: Color(0xFF6EE7B7)),
                                        ],
                                      ],
                                    ),
                                    Text(
                                      '✨ Vibe · ${_timeAgoLabel(spark.createdAt)}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(color: Colors.white.withValues(alpha: 0.78), fontSize: 11),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      if (!isMine || widget.onOpenProfile != null)
                        TextButton.icon(
                          onPressed: () {
                            if (widget.onOpenProfile != null) {
                              Navigator.of(context).pop();
                              widget.onOpenProfile!();
                            } else {
                              Navigator.of(context).push<void>(
                                MaterialPageRoute<void>(
                                  builder: (_) => UserProfilePage(
                                    appState: widget.appState,
                                    userId: widget.host.id,
                                  ),
                                ),
                              );
                            }
                          },
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white,
                            backgroundColor: Colors.white.withValues(alpha: 0.16),
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                            minimumSize: Size.zero,
                          ),
                          icon: const Icon(Icons.person_rounded, size: 14, color: Colors.white),
                          label: const Text(
                            'View Profile',
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
                          ),
                        ),
                      if (isMine) ...[
                        const SizedBox(width: 6),
                        IconButton(
                          onPressed: _deleting ? null : _deleteCurrent,
                          icon: const Icon(Icons.delete_outline_rounded, color: Colors.white),
                          tooltip: 'Delete Vibe',
                        ),
                      ],
                      IconButton(
                        onPressed: () => Navigator.of(context).pop(),
                        icon: const Icon(Icons.close_rounded, color: Colors.white),
                      ),
                    ],
                  ),
                ),

                // Main Content Stage (tap left/right to navigate Vibes, hold to pause)
                Expanded(
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onLongPressStart: (_) => _pauseStoryHold(),
                    onLongPressEnd: (_) => _resumeStoryHold(),
                    onTapUp: (details) {
                      final width = MediaQuery.of(context).size.width;
                      if (details.globalPosition.dx < width * 0.3) {
                        _prev();
                      } else {
                        _next();
                      }
                    },
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        Center(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 22),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (spark.mediaType == 'IMAGE' && spark.mediaUrl != null && spark.mediaUrl!.isNotEmpty) ...[
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(24),
                                    child: ConstrainedBox(
                                      constraints: BoxConstraints(
                                        maxHeight: MediaQuery.of(context).size.height * 0.52,
                                      ),
                                      child: spark.mediaUrl!.startsWith('data:image/')
                                          ? Image.memory(
                                              base64Decode(spark.mediaUrl!.split(',').last),
                                              fit: BoxFit.contain,
                                            )
                                          : Image.network(spark.mediaUrl!, fit: BoxFit.contain),
                                    ),
                                  ),
                                  if (spark.caption.isNotEmpty) const SizedBox(height: 16),
                                ],
                                if (spark.mediaType == 'VIDEO' && spark.mediaUrl != null && spark.mediaUrl!.isNotEmpty) ...[
                                  GestureDetector(
                                    onTap: _toggleVideoPlayback,
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(24),
                                      child: ConstrainedBox(
                                        constraints: BoxConstraints(
                                          maxHeight: MediaQuery.of(context).size.height * 0.52,
                                        ),
                                        child: Container(
                                          color: Colors.black.withValues(alpha: 0.35),
                                          child: _videoCtrl != null && _videoCtrl!.value.isInitialized
                                              ? Stack(
                                                  alignment: Alignment.center,
                                                  children: [
                                                    AspectRatio(
                                                      aspectRatio: _videoCtrl!.value.aspectRatio,
                                                      child: VideoPlayer(_videoCtrl!),
                                                    ),
                                                    if (!_playingVideo)
                                                      Container(
                                                        padding: const EdgeInsets.all(14),
                                                        decoration: BoxDecoration(
                                                          color: Colors.black.withValues(alpha: 0.55),
                                                          shape: BoxShape.circle,
                                                        ),
                                                        child: const Icon(Icons.play_arrow_rounded, size: 42, color: Colors.white),
                                                      ),
                                                  ],
                                                )
                                              : Padding(
                                                  padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 24),
                                                  child: Column(
                                                    mainAxisSize: MainAxisSize.min,
                                                    children: [
                                                      Icon(
                                                        _loadingVideo ? Icons.hourglass_top_rounded : Icons.videocam_rounded,
                                                        size: 54,
                                                        color: Colors.white,
                                                      ),
                                                      const SizedBox(height: 10),
                                                      Text(
                                                        _loadingVideo ? 'Loading 60s Video Vibe...' : '60s Video Vibe',
                                                        style: const TextStyle(
                                                          color: Colors.white,
                                                          fontSize: 15,
                                                          fontWeight: FontWeight.w800,
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  if (spark.caption.isNotEmpty) const SizedBox(height: 16),
                                ],
                                if (spark.mediaType == 'AUDIO' && spark.mediaUrl != null) ...[
                                  GestureDetector(
                                    onTap: () => _playAudio(spark.mediaUrl!),
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.14),
                                        borderRadius: BorderRadius.circular(28),
                                        border: Border.all(color: Colors.white.withValues(alpha: 0.3)),
                                      ),
                                      child: Column(
                                        children: [
                                          Icon(
                                            _playingAudio ? Icons.pause_circle_filled_rounded : Icons.play_circle_filled_rounded,
                                            size: 62,
                                            color: Colors.white,
                                          ),
                                          const SizedBox(height: 10),
                                          Text(
                                            _playingAudio ? 'Playing Voice Vibe...' : 'Tap to hear Voice Vibe',
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 15,
                                              fontWeight: FontWeight.w800,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  if (spark.caption.isNotEmpty) const SizedBox(height: 16),
                                ],
                                if (spark.caption.isNotEmpty)
                                  Text(
                                    spark.caption,
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: spark.mediaType == 'TEXT' ? 24 : 16,
                                      fontWeight: spark.mediaType == 'TEXT' ? FontWeight.w800 : FontWeight.w600,
                                      height: 1.38,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                        for (final burst in _reactionBursts)
                          Positioned(
                            bottom: 18,
                            child: IgnorePointer(
                              child: TweenAnimationBuilder<double>(
                                key: ValueKey('burst-${burst.id}'),
                                tween: Tween(begin: 0.0, end: 1.0),
                                duration: const Duration(milliseconds: 1180),
                                curve: Curves.easeOutCubic,
                                builder: (_, t, child) {
                                  final dy = -t * 240.0;
                                  final dx = burst.seed * 54.0 * t + math.sin(t * math.pi * 2.5 + burst.seed * 4) * 14.0;
                                  final opacity = t < 0.2 ? (t / 0.2) : (1.0 - ((t - 0.2) / 0.8)).clamp(0.0, 1.0);
                                  final scale = 0.75 + math.sin(t * math.pi) * 0.55;
                                  return Transform.translate(
                                    offset: Offset(dx, dy),
                                    child: Opacity(
                                      opacity: opacity,
                                      child: Transform.scale(scale: scale, child: child),
                                    ),
                                  );
                                },
                                child: Text(burst.emoji, style: const TextStyle(fontSize: 32)),
                              ),
                            ),
                          ),
                        if (_floatingReaction != null)
                          IgnorePointer(
                            child: TweenAnimationBuilder<double>(
                              key: ValueKey('pop-${spark.id}-$_floatingReaction'),
                              tween: Tween(begin: 0.55, end: 1.32),
                              duration: const Duration(milliseconds: 420),
                              curve: Curves.elasticOut,
                              builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
                              child: Container(
                                padding: const EdgeInsets.all(20),
                                decoration: BoxDecoration(
                                  color: Colors.black.withValues(alpha: 0.38),
                                  shape: BoxShape.circle,
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.white.withValues(alpha: 0.28),
                                      blurRadius: 24,
                                      spreadRadius: 2,
                                    ),
                                  ],
                                ),
                                child: Text(_floatingReaction!, style: const TextStyle(fontSize: 58)),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),

                // Emoji Reaction Strip (No comments — quick 1-tap emoji reactions)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (!isMine)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: _reactionEmojis.map((emoji) {
                              final selected = myReaction == emoji;
                              final count = reactionBreakdown
                                  .where((r) => r.emoji == emoji)
                                  .fold<int>(0, (s, r) => s + r.count);
                              return Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 2),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(999),
                                  onTap: () => _sendReaction(spark, emoji),
                                  child: AnimatedContainer(
                                    duration: const Duration(milliseconds: 160),
                                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                    decoration: BoxDecoration(
                                      color: selected ? Colors.white : Colors.transparent,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(emoji, style: const TextStyle(fontSize: 18)),
                                        if (count > 0) ...[
                                          const SizedBox(width: 3),
                                          Text(
                                            '$count',
                                            style: TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w800,
                                              color: selected ? AppColors.primaryPlum : Colors.white,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                        )
                      else if (reactionBreakdown.isNotEmpty)
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          alignment: WrapAlignment.center,
                          children: reactionBreakdown.map((r) {
                            return Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                '${r.emoji} ${r.count}',
                                style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800),
                              ),
                            );
                          }).toList(),
                        ),
                    ],
                  ),
                ),

                // Footer Action Bar (View & Reaction summary only — no Audio/Video call buttons)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 18),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          isMine ? Icons.visibility_outlined : Icons.auto_awesome_rounded,
                          size: 16,
                          color: Colors.white,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          isMine
                              ? 'Seen by ${spark.viewCount ?? 0} · $reactionTotal reactions'
                              : 'Private 24h Vibe · ${widget.host.nickname}',
                          style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700),
                        ),
                      ],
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
