import 'dart:async';
import 'dart:convert';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../../data/models/user_profile.dart';
import '../../core/avatar_art.dart';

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

class _SparksViewerPageState extends State<SparksViewerPage> {
  late int _index;
  AudioPlayer? _audioPlayer;
  StreamSubscription<void>? _completeSub;
  bool _playingAudio = false;
  bool _deleting = false;

  @override
  void initState() {
    super.initState();
    _index = widget.initialIndex.clamp(0, widget.sparks.isEmpty ? 0 : widget.sparks.length - 1);
    _markCurrentViewed();
  }

  @override
  void dispose() {
    _completeSub?.cancel();
    _audioPlayer?.dispose();
    super.dispose();
  }

  void _markCurrentViewed() {
    if (widget.sparks.isEmpty) return;
    final spark = widget.sparks[_index];
    widget.appState.markSparkViewed(spark.id);
    _stopAudio();
    if (spark.mediaType == 'AUDIO' && spark.mediaUrl != null && spark.mediaUrl!.isNotEmpty) {
      _playAudio(spark.mediaUrl!);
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
        if (mounted) setState(() => _playingAudio = false);
      });
      if (_playingAudio) {
        await player.stop();
        if (mounted) setState(() => _playingAudio = false);
        return;
      }
      if (mounted) setState(() => _playingAudio = true);
      if (src.startsWith('data:')) {
        final commaIdx = src.indexOf(',');
        if (commaIdx > 0) {
          final bytes = base64Decode(src.substring(commaIdx + 1));
          await player.play(BytesSource(bytes));
          return;
        }
      } else if (src.startsWith('http')) {
        await player.play(UrlSource(src));
        return;
      }
      if (mounted) setState(() => _playingAudio = false);
    } catch (_) {
      if (mounted) setState(() => _playingAudio = false);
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
    if (_index + 1 < widget.sparks.length) {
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
    final spark = widget.sparks[_index];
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
    if (widget.sparks.isEmpty) {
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

    final spark = widget.sparks[_index];
    final isMine = widget.appState.me?.id == widget.host.id;

    return Scaffold(
      backgroundColor: AppColors.darkCallBg,
      body: SafeArea(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapUp: (details) {
            final width = MediaQuery.of(context).size.width;
            if (details.globalPosition.dx < width * 0.3) {
              _prev();
            } else {
              _next();
            }
          },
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
                // Top segment progress bars
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                  child: Row(
                    children: List.generate(widget.sparks.length, (i) {
                      return Expanded(
                        child: Container(
                          height: 3.5,
                          margin: const EdgeInsets.symmetric(horizontal: 2),
                          decoration: BoxDecoration(
                            color: i <= _index ? Colors.white : Colors.white.withValues(alpha: 0.28),
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                      );
                    }),
                  ),
                ),

                // Header Bar
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                  child: Row(
                    children: [
                      InkWell(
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
                            AvatarArt(avatarId: widget.host.avatarId, nickname: widget.host.nickname, size: 38),
                            const SizedBox(width: 10),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      widget.host.nickname,
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w800,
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
                                  style: TextStyle(color: Colors.white.withValues(alpha: 0.78), fontSize: 11),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const Spacer(),
                      if (widget.onOpenProfile != null)
                        TextButton(
                          onPressed: () {
                            Navigator.of(context).pop();
                            widget.onOpenProfile!();
                          },
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white,
                            backgroundColor: Colors.white.withValues(alpha: 0.14),
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            minimumSize: Size.zero,
                          ),
                          child: const Text('Profile', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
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

                // Main Content Stage
                Expanded(
                  child: Center(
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
                ),

                // Footer Action Bar
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 18),
                  child: (isMine || (widget.appState.me?.isFemale ?? false))
                      ? Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.visibility_outlined, size: 16, color: Colors.white),
                              const SizedBox(width: 6),
                              Text(
                                'Seen by ${spark.viewCount ?? 0} approved followers · 24h Private Vibe',
                                style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                        )
                      : Row(
                          children: [
                            if (widget.host.acceptsAudio)
                              Expanded(
                                child: ElevatedButton.icon(
                                  onPressed: (!widget.host.isOnline || widget.host.isBusy)
                                      ? null
                                      : () {
                                          Navigator.of(context).pop();
                                          widget.appState.startDirectCall(widget.host.id, 'AUDIO');
                                        },
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.white,
                                    foregroundColor: AppColors.primaryPlum,
                                    minimumSize: const Size(0, 48),
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                                  ),
                                  icon: const Icon(Icons.call_rounded, size: 18),
                                  label: const Text('Call Audio', style: TextStyle(fontWeight: FontWeight.w800)),
                                ),
                              ),
                            if (widget.host.acceptsAudio && widget.host.acceptsVideo) const SizedBox(width: 10),
                            if (widget.host.acceptsVideo)
                              Expanded(
                                child: ElevatedButton.icon(
                                  onPressed: (!widget.host.isOnline || widget.host.isBusy)
                                      ? null
                                      : () {
                                          Navigator.of(context).pop();
                                          widget.appState.startDirectCall(widget.host.id, 'VIDEO');
                                        },
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: AppColors.coral,
                                    foregroundColor: Colors.white,
                                    minimumSize: const Size(0, 48),
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                                  ),
                                  icon: const Icon(Icons.videocam_rounded, size: 18),
                                  label: const Text('Video Call', style: TextStyle(fontWeight: FontWeight.w800)),
                                ),
                              ),
                          ],
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
