import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:video_player/video_player.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import 'vibe_video_controller.dart';

Future<bool?> showSparksComposerSheet(BuildContext context, AppState appState) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (_) => _SparksComposerSheet(appState: appState),
  );
}

class _SparksComposerSheet extends StatefulWidget {
  const _SparksComposerSheet({required this.appState});

  final AppState appState;

  @override
  State<_SparksComposerSheet> createState() => _SparksComposerSheetState();
}

class _SparksComposerSheetState extends State<_SparksComposerSheet> {
  static const int _maxVideoBytes = 10 * 1024 * 1024; // 10 MB

  static const _themes = <({String id, String label, List<Color> gradient})>[
    (id: 'plum', label: 'Royal Plum', gradient: [Color(0xFF281A52), Color(0xFF6D28D9)]),
    (id: 'rose', label: 'Velvet Rose', gradient: [Color(0xFF881337), Color(0xFFE11D48)]),
    (id: 'emerald', label: 'Fresh Mint', gradient: [Color(0xFF064E3B), Color(0xFF059669)]),
    (id: 'night', label: 'Midnight', gradient: [Color(0xFF0F0A1E), Color(0xFF312E81)]),
  ];

  String _mode = 'TEXT'; // 'TEXT' | 'AUDIO' | 'IMAGE' | 'VIDEO'
  String _tone = 'plum';
  final _captionCtrl = TextEditingController();

  String? _imageDataUrl;
  String? _audioDataUrl;
  String? _videoDataUrl;
  String? _videoSizeLabel;
  String? _videoTempPath;
  VideoPlayerController? _videoCtrl;
  bool _videoPlaying = false;
  bool _loadingMedia = false;

  AudioRecorder? _recorder;
  AudioPlayer? _player;
  Timer? _recTimer;
  bool _recording = false;
  bool _playingAudio = false;
  int _recSeconds = 0;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _captionCtrl.addListener(_onCaptionChanged);
  }

  void _onCaptionChanged() {
    if (_mode == 'TEXT' && mounted) setState(() {});
  }

  @override
  void dispose() {
    _captionCtrl.removeListener(_onCaptionChanged);
    _recTimer?.cancel();
    _recorder?.dispose();
    _player?.dispose();
    _disposeVideoPreview();
    _captionCtrl.dispose();
    super.dispose();
  }

  void _disposeVideoPreview() {
    try {
      _videoCtrl?.dispose();
    } catch (_) {}
    _videoCtrl = null;
    _videoPlaying = false;
    cleanupVibeTempFile(_videoTempPath);
    _videoTempPath = null;
  }

  Future<({Uint8List bytes, String ext})?> _compressImage(Uint8List raw, String name) async {
    final fallbackExt = name.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
    if (raw.length <= 240000) return (bytes: raw, ext: fallbackExt);
    for (final width in [720, 560, 400]) {
      try {
        final codec = await ui.instantiateImageCodec(raw, targetWidth: width);
        final frame = await codec.getNextFrame();
        final data = await frame.image.toByteData(format: ui.ImageByteFormat.png);
        frame.image.dispose();
        codec.dispose();
        if (data != null) {
          final bytes = data.buffer.asUint8List();
          if (bytes.length <= 240000) return (bytes: bytes, ext: 'png');
        }
      } catch (_) {
        break;
      }
    }
    return null;
  }

  Future<void> _pickPhoto(ImageSource source) async {
    setState(() {
      _loadingMedia = true;
      _error = null;
    });
    try {
      final picker = ImagePicker();
      final file = await picker.pickImage(
        source: source,
        maxWidth: 960,
        maxHeight: 960,
        imageQuality: 80,
      );
      if (file == null) {
        if (mounted) setState(() => _loadingMedia = false);
        return;
      }
      final raw = await file.readAsBytes();
      final compressed = await _compressImage(raw, file.name);
      if (compressed == null) {
        if (mounted) {
          setState(() {
            _loadingMedia = false;
            _error = 'Photo is still too large. Please try another photo.';
          });
        }
        return;
      }
      if (!mounted) return;
      setState(() {
        _imageDataUrl = 'data:image/${compressed.ext};base64,${base64Encode(compressed.bytes)}';
        _loadingMedia = false;
        _error = null;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadingMedia = false;
          _error = 'Could not open ${source == ImageSource.camera ? 'camera' : 'gallery'}: $e';
        });
      }
    }
  }

  String _mimeForVideoName(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    if (lower.endsWith('.3gp')) return 'video/3gpp';
    if (lower.endsWith('.mkv')) return 'video/x-matroska';
    return 'video/mp4';
  }

  Future<void> _pickVideo(ImageSource source) async {
    setState(() {
      _loadingMedia = true;
      _error = null;
    });
    try {
      final picker = ImagePicker();
      final file = await picker.pickVideo(
        source: source,
        maxDuration: const Duration(seconds: 60),
      );
      if (file == null) {
        if (mounted) setState(() => _loadingMedia = false);
        return;
      }
      final bytes = await file.readAsBytes();
      if (bytes.length > _maxVideoBytes) {
        if (mounted) {
          setState(() {
            _loadingMedia = false;
            _error = 'Video exceeds 10 MB limit. Record a shorter clip (up to 60s).';
          });
        }
        return;
      }
      final mime = _mimeForVideoName(file.name);
      final dataUrl = 'data:$mime;base64,${base64Encode(bytes)}';
      _disposeVideoPreview();
      final handle = await createVibeVideoController(
        dataUrl,
        localFilePath: kIsWeb ? null : file.path,
      );
      if (handle.controller != null &&
          handle.controller!.value.duration > const Duration(seconds: 62)) {
        await handle.controller!.dispose();
        cleanupVibeTempFile(handle.tempFilePath);
        if (mounted) {
          setState(() {
            _loadingMedia = false;
            _error = 'Video is longer than 60 seconds. Please trim it to 60s or less.';
          });
        }
        return;
      }
      if (!mounted) {
        await handle.controller?.dispose();
        cleanupVibeTempFile(handle.tempFilePath);
        return;
      }
      final mb = (bytes.length / (1024 * 1024)).toStringAsFixed(1);
      final secs = handle.controller?.value.duration.inSeconds ?? 0;
      setState(() {
        _videoDataUrl = dataUrl;
        _videoCtrl = handle.controller;
        _videoTempPath = handle.tempFilePath;
        _videoPlaying = false;
        _videoSizeLabel = secs > 0 ? '${secs}s · $mb MB' : '$mb MB';
        _loadingMedia = false;
        _error = null;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadingMedia = false;
          _error = 'Could not load video: $e';
        });
      }
    }
  }

  Future<void> _toggleVideoPlay() async {
    final ctrl = _videoCtrl;
    if (ctrl == null) return;
    if (ctrl.value.isPlaying) {
      await ctrl.pause();
      if (mounted) setState(() => _videoPlaying = false);
    } else {
      await ctrl.setLooping(true);
      await ctrl.play();
      if (mounted) setState(() => _videoPlaying = true);
    }
  }

  Future<void> _toggleRecord() async {
    if (_recording) {
      await _stopRecord();
      return;
    }
    try {
      final rec = _recorder ??= AudioRecorder();
      if (!await rec.hasPermission()) {
        if (mounted) setState(() => _error = 'Microphone permission required for Voice Vibe.');
        return;
      }
      String pathArg = '';
      if (!kIsWeb) {
        final dir = await getTemporaryDirectory();
        pathArg = '${dir.path}/spark_${DateTime.now().millisecondsSinceEpoch}.m4a';
      }
      await rec.start(
        const RecordConfig(
          encoder: kIsWeb ? AudioEncoder.opus : AudioEncoder.aacLc,
          bitRate: 24000,
          sampleRate: 22050,
          numChannels: 1,
        ),
        path: pathArg,
      );
      _recTimer?.cancel();
      if (mounted) {
        setState(() {
          _recording = true;
          _recSeconds = 0;
          _error = null;
        });
      }
      _recTimer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) {
          t.cancel();
          return;
        }
        setState(() => _recSeconds += 1);
        if (_recSeconds >= 15) _stopRecord();
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Mic error: $e');
    }
  }

  Future<void> _stopRecord() async {
    _recTimer?.cancel();
    _recTimer = null;
    try {
      final path = await _recorder?.stop();
      if (mounted) setState(() => _recording = false);
      if (path == null || path.isEmpty) return;
      if (path.startsWith('data:')) {
        if (mounted) setState(() => _audioDataUrl = path);
        return;
      }
      final bytes = await XFile(path).readAsBytes();
      if (bytes.length > 240000) {
        if (mounted) setState(() => _error = 'Voice Vibe exceeded 240 KB. Keep it under 15s.');
        return;
      }
      const mime = kIsWeb ? 'audio/webm' : 'audio/mp4';
      if (mounted) {
        setState(() {
          _audioDataUrl = 'data:$mime;base64,${base64Encode(bytes)}';
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _recording = false;
          _error = 'Could not save recording: $e';
        });
      }
    }
  }

  Future<void> _togglePreviewAudio() async {
    final src = _audioDataUrl;
    if (src == null) return;
    final p = _player ??= AudioPlayer();
    if (_playingAudio) {
      await p.stop();
      if (mounted) setState(() => _playingAudio = false);
      return;
    }
    p.onPlayerComplete.listen((_) {
      if (mounted) setState(() => _playingAudio = false);
    });
    final bytes = base64Decode(src.split(',').last);
    await p.play(BytesSource(bytes));
    if (mounted) setState(() => _playingAudio = true);
  }

  Future<void> _publish() async {
    final caption = _captionCtrl.text.trim();
    if (_mode == 'TEXT' && caption.length < 2) {
      setState(() => _error = 'Write a short mood or status note for your Vibe.');
      return;
    }
    if (_mode == 'AUDIO' && (_audioDataUrl == null || _audioDataUrl!.isEmpty)) {
      setState(() => _error = 'Record a short voice clip first.');
      return;
    }
    if (_mode == 'IMAGE' && (_imageDataUrl == null || _imageDataUrl!.isEmpty)) {
      setState(() => _error = 'Take a live camera photo or pick one from Gallery.');
      return;
    }
    if (_mode == 'VIDEO' && (_videoDataUrl == null || _videoDataUrl!.isEmpty)) {
      setState(() => _error = 'Record a short video (up to 60s) or pick one from Gallery.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await widget.appState.postSpark(
        mediaType: _mode,
        caption: caption,
        mediaUrl: _mode == 'AUDIO'
            ? _audioDataUrl
            : _mode == 'IMAGE'
                ? _imageDataUrl
                : _mode == 'VIDEO'
                    ? _videoDataUrl
                    : null,
        bgTone: _tone,
      );
      if (mounted) {
        Navigator.of(context).pop(true);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Private Vibe posted for 24h! Only approved followers can view it.')),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _submitting = false;
          _error = e.toString();
        });
      }
    }
  }

  ({String id, String label, List<Color> gradient}) get _activeTheme =>
      _themes.firstWhere((t) => t.id == _tone, orElse: () => _themes.first);

  Widget _buildModeTab(String id, IconData icon, String label) {
    final active = _mode == id;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() {
          _mode = id;
          _error = null;
        }),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 4),
          decoration: BoxDecoration(
            color: active ? Colors.white : Colors.transparent,
            borderRadius: BorderRadius.circular(13),
            boxShadow: active
                ? [
                    BoxShadow(
                      color: AppColors.primaryPlum.withValues(alpha: 0.08),
                      blurRadius: 8,
                      offset: const Offset(0, 2),
                    ),
                  ]
                : null,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 18,
                color: active ? AppColors.accentViolet : AppColors.textMuted,
              ),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                  color: active ? AppColors.primaryPlum : AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSourceTile({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback? onTap,
    bool highlight = false,
  }) {
    return Expanded(
      child: InkWell(
        onTap: _loadingMedia ? null : onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
          decoration: BoxDecoration(
            color: highlight ? AppColors.softViolet.withValues(alpha: 0.65) : AppColors.background,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: highlight ? AppColors.accentViolet.withValues(alpha: 0.4) : AppColors.border,
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: highlight ? AppColors.accentViolet : Colors.white,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  icon,
                  size: 20,
                  color: highlight ? Colors.white : AppColors.accentViolet,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                title,
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w800,
                  color: AppColors.primaryPlum,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMoodPreviewCard() {
    final text = _captionCtrl.text.trim();
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: _activeTheme.gradient,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: _activeTheme.gradient.last.withValues(alpha: 0.25),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.lock_rounded, color: Colors.white, size: 11),
                    SizedBox(width: 4),
                    Text(
                      '24h Private Vibe',
                      style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
              Text(
                _activeTheme.label,
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.78),
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            text.isEmpty ? 'Your Vibe story preview appears here...' : text,
            textAlign: TextAlign.center,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: text.isEmpty ? Colors.white.withValues(alpha: 0.65) : Colors.white,
              fontSize: 15.5,
              height: 1.35,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 12, 20, 22 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
              ),
            ),
            const SizedBox(height: 14),

            // Header
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: _activeTheme.gradient),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 20),
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Post a Private Vibe',
                        style: TextStyle(fontSize: 17.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                      Text(
                        '24h status · Visible only to approved followers',
                        style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded, color: AppColors.textMuted),
                  visualDensity: VisualDensity.compact,
                ),
              ],
            ),
            const SizedBox(height: 16),

            // 4-Mode Selector (Mood / Voice / Photo / 60s Video)
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AppColors.softViolet,
                borderRadius: BorderRadius.circular(16),
              ),
              child: Row(
                children: [
                  _buildModeTab('TEXT', Icons.edit_note_rounded, 'Mood'),
                  _buildModeTab('AUDIO', Icons.mic_rounded, 'Voice'),
                  _buildModeTab('IMAGE', Icons.photo_camera_rounded, 'Photo'),
                  _buildModeTab('VIDEO', Icons.videocam_rounded, '60s Video'),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Live Mood Preview Card
            if (_mode == 'TEXT') ...[
              _buildMoodPreviewCard(),
              const SizedBox(height: 12),
            ],

            // Voice Mode
            if (_mode == 'AUDIO') ...[
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      AppColors.softViolet.withValues(alpha: 0.7),
                      AppColors.background,
                    ],
                  ),
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    ElevatedButton.icon(
                      onPressed: _toggleRecord,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _recording ? AppColors.danger : AppColors.accentViolet,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: Icon(_recording ? Icons.stop_rounded : Icons.mic_rounded, size: 18),
                      label: Text(_recording ? 'Stop (${15 - _recSeconds}s)' : (_audioDataUrl != null ? 'Re-record' : 'Record 15s')),
                    ),
                    const SizedBox(width: 10),
                    if (_audioDataUrl != null && !_recording)
                      OutlinedButton.icon(
                        onPressed: _togglePreviewAudio,
                        icon: Icon(_playingAudio ? Icons.stop_rounded : Icons.play_arrow_rounded, size: 18),
                        label: Text(_playingAudio ? 'Stop' : 'Play'),
                      )
                    else
                      const Expanded(
                        child: Text(
                          'Share a 15s voice greeting with your followers',
                          style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
            ],

            // Photo Mode (Live Camera + Gallery)
            if (_mode == 'IMAGE') ...[
              if (_imageDataUrl != null) ...[
                Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(18),
                      child: Image.memory(
                        base64Decode(_imageDataUrl!.split(',').last),
                        fit: BoxFit.cover,
                        height: 190,
                        width: double.infinity,
                      ),
                    ),
                    Positioned(
                      right: 10,
                      top: 10,
                      child: Row(
                        children: [
                          InkWell(
                            onTap: () => _pickPhoto(ImageSource.camera),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.65),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.camera_alt_rounded, color: Colors.white, size: 14),
                                  SizedBox(width: 4),
                                  Text('Retake', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          InkWell(
                            onTap: () => setState(() => _imageDataUrl = null),
                            child: Container(
                              padding: const EdgeInsets.all(6),
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.65),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(Icons.close_rounded, color: Colors.white, size: 15),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ] else
                Row(
                  children: [
                    _buildSourceTile(
                      icon: Icons.camera_alt_rounded,
                      title: 'Live Camera',
                      subtitle: 'Snap fresh photo',
                      highlight: true,
                      onTap: () => _pickPhoto(ImageSource.camera),
                    ),
                    const SizedBox(width: 10),
                    _buildSourceTile(
                      icon: Icons.photo_library_rounded,
                      title: 'Gallery',
                      subtitle: 'Choose saved photo',
                      onTap: () => _pickPhoto(ImageSource.gallery),
                    ),
                  ],
                ),
              const SizedBox(height: 12),
            ],

            // 60s Video Mode (Live Video Camera + Gallery Video)
            if (_mode == 'VIDEO') ...[
              if (_videoDataUrl != null) ...[
                Container(
                  height: 195,
                  decoration: BoxDecoration(
                    color: const Color(0xFF140D24),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      if (_videoCtrl != null && _videoCtrl!.value.isInitialized)
                        GestureDetector(
                          onTap: _toggleVideoPlay,
                          child: Center(
                            child: AspectRatio(
                              aspectRatio: _videoCtrl!.value.aspectRatio,
                              child: VideoPlayer(_videoCtrl!),
                            ),
                          ),
                        )
                      else
                        Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Icon(Icons.videocam_rounded, color: Colors.white, size: 38),
                            const SizedBox(height: 6),
                            Text(
                              'Video Vibe Ready (${_videoSizeLabel ?? "up to 60s"})',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13),
                            ),
                          ],
                        ),
                      if (_videoCtrl != null && _videoCtrl!.value.isInitialized && !_videoPlaying)
                        GestureDetector(
                          onTap: _toggleVideoPlay,
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.55),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 34),
                          ),
                        ),
                      if (_videoSizeLabel != null)
                        Positioned(
                          left: 10,
                          top: 10,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.65),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              '60s Video · $_videoSizeLabel',
                              style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ),
                      Positioned(
                        right: 10,
                        top: 10,
                        child: InkWell(
                          onTap: () => setState(() {
                            _videoDataUrl = null;
                            _videoSizeLabel = null;
                            _disposeVideoPreview();
                          }),
                          child: Container(
                            padding: const EdgeInsets.all(6),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.65),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.close_rounded, color: Colors.white, size: 15),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ] else
                Row(
                  children: [
                    _buildSourceTile(
                      icon: Icons.videocam_rounded,
                      title: 'Record Video',
                      subtitle: 'Live camera · max 60s',
                      highlight: true,
                      onTap: () => _pickVideo(ImageSource.camera),
                    ),
                    const SizedBox(width: 10),
                    _buildSourceTile(
                      icon: Icons.video_library_rounded,
                      title: 'Upload Video',
                      subtitle: 'MP4/MOV · up to 10 MB',
                      onTap: () => _pickVideo(ImageSource.gallery),
                    ),
                  ],
                ),
              const SizedBox(height: 12),
            ],

            if (_loadingMedia) ...[
              const LinearProgressIndicator(minHeight: 3),
              const SizedBox(height: 10),
            ],

            // Caption Input
            TextField(
              controller: _captionCtrl,
              maxLength: 220,
              maxLines: _mode == 'TEXT' ? 3 : 2,
              decoration: InputDecoration(
                labelText: _mode == 'TEXT' ? 'Write your Vibe mood or status' : 'Caption (optional)',
                hintText: 'E.g. Free for cozy late-night talks!',
                filled: true,
                fillColor: AppColors.background,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(16),
                  borderSide: const BorderSide(color: AppColors.border),
                ),
              ),
            ),
            const SizedBox(height: 8),

            // Clean Background Theme Swatches (replaces confusing "Card Vibe:")
            Row(
              children: [
                const Text(
                  'Background Theme',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                ),
                const Spacer(),
                for (final t in _themes)
                  Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: Semantics(
                      label: 'Theme ${t.label}',
                      selected: _tone == t.id,
                      child: GestureDetector(
                        onTap: () => setState(() => _tone = t.id),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          width: 28,
                          height: 28,
                          decoration: BoxDecoration(
                            gradient: LinearGradient(colors: t.gradient),
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: _tone == t.id ? AppColors.primaryPlum : Colors.white,
                              width: _tone == t.id ? 2.5 : 1.5,
                            ),
                            boxShadow: _tone == t.id
                                ? [
                                    BoxShadow(
                                      color: t.gradient.last.withValues(alpha: 0.35),
                                      blurRadius: 8,
                                    ),
                                  ]
                                : null,
                          ),
                          child: _tone == t.id
                              ? const Icon(Icons.check_rounded, color: Colors.white, size: 15)
                              : null,
                        ),
                      ),
                    ),
                  ),
              ],
            ),

            if (_error != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.danger.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(color: AppColors.danger, fontSize: 12, fontWeight: FontWeight.w700),
                ),
              ),
            ],
            const SizedBox(height: 16),

            SizedBox(
              height: 50,
              child: ElevatedButton.icon(
                onPressed: (_submitting || _loadingMedia) ? null : _publish,
                style: ElevatedButton.styleFrom(
                  backgroundColor: _activeTheme.gradient.last,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                icon: const Icon(Icons.auto_awesome_rounded, size: 18),
                label: Text(
                  _submitting ? 'Posting Vibe...' : 'Post Private Vibe',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
