import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';

Future<bool?> showSparksComposerSheet(BuildContext context, AppState appState) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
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
  String _mode = 'TEXT'; // 'TEXT' | 'AUDIO' | 'IMAGE'
  String _tone = 'plum';
  final _captionCtrl = TextEditingController();

  String? _imageDataUrl;
  String? _audioDataUrl;
  AudioRecorder? _recorder;
  AudioPlayer? _player;
  Timer? _recTimer;
  bool _recording = false;
  bool _playing = false;
  int _recSeconds = 0;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _recTimer?.cancel();
    _recorder?.dispose();
    _player?.dispose();
    _captionCtrl.dispose();
    super.dispose();
  }

  Future<({Uint8List bytes, String ext})?> _compressImage(Uint8List raw, String name) async {
    final fallbackExt = name.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
    if (raw.length <= 240000) return (bytes: raw, ext: fallbackExt);
    for (final width in [640, 480, 320]) {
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

  Future<void> _pickPhoto() async {
    try {
      final picker = ImagePicker();
      final file = await picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 720,
        maxHeight: 720,
        imageQuality: 75,
      );
      if (file == null) return;
      final raw = await file.readAsBytes();
      final compressed = await _compressImage(raw, file.name);
      if (compressed == null) {
        if (mounted) setState(() => _error = 'Choose a smaller photo (under 240 KB).');
        return;
      }
      setState(() {
        _imageDataUrl = 'data:image/${compressed.ext};base64,${base64Encode(compressed.bytes)}';
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Could not pick photo: $e');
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
    if (_playing) {
      await p.stop();
      if (mounted) setState(() => _playing = false);
      return;
    }
    p.onPlayerComplete.listen((_) {
      if (mounted) setState(() => _playing = false);
    });
    final bytes = base64Decode(src.split(',').last);
    await p.play(BytesSource(bytes));
    if (mounted) setState(() => _playing = true);
  }

  Future<void> _publish() async {
    final caption = _captionCtrl.text.trim();
    if (_mode == 'TEXT' && caption.length < 2) {
      setState(() => _error = 'Write a short status note for your Vibe.');
      return;
    }
    if (_mode == 'AUDIO' && (_audioDataUrl == null || _audioDataUrl!.isEmpty)) {
      setState(() => _error = 'Record a short voice clip first.');
      return;
    }
    if (_mode == 'IMAGE' && (_imageDataUrl == null || _imageDataUrl!.isEmpty)) {
      setState(() => _error = 'Pick a photo for your Vibe.');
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

  @override
  Widget build(BuildContext context) {
    final tones = [
      (id: 'plum', label: 'Plum', color: const Color(0xFF6D28D9)),
      (id: 'rose', label: 'Rose', color: const Color(0xFFE11D48)),
      (id: 'emerald', label: 'Mint', color: const Color(0xFF059669)),
      (id: 'night', label: 'Night', color: const Color(0xFF1E1B4B)),
    ];

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 14, 20, 22 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: AppColors.softViolet, borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.auto_awesome_rounded, color: AppColors.accentViolet, size: 20),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Post a Private Vibe',
                        style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                      Text(
                        'Locked by default · Visible 24h only to accepted followers',
                        style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Mode switcher: Text / Voice / Photo
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'TEXT', icon: Icon(Icons.edit_note_rounded, size: 17), label: Text('Mood')),
                ButtonSegment(value: 'AUDIO', icon: Icon(Icons.mic_rounded, size: 17), label: Text('Voice')),
                ButtonSegment(value: 'IMAGE', icon: Icon(Icons.photo_outlined, size: 17), label: Text('Photo')),
              ],
              selected: {_mode},
              onSelectionChanged: (v) => setState(() {
                _mode = v.first;
                _error = null;
              }),
            ),
            const SizedBox(height: 14),

            if (_mode == 'AUDIO')
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppColors.background,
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
                      ),
                      icon: Icon(_recording ? Icons.stop_rounded : Icons.mic_rounded, size: 18),
                      label: Text(_recording ? 'Stop (${15 - _recSeconds}s)' : (_audioDataUrl != null ? 'Re-record' : 'Record 15s')),
                    ),
                    const SizedBox(width: 10),
                    if (_audioDataUrl != null && !_recording)
                      OutlinedButton.icon(
                        onPressed: _togglePreviewAudio,
                        icon: Icon(_playing ? Icons.stop_rounded : Icons.play_arrow_rounded, size: 18),
                        label: Text(_playing ? 'Stop' : 'Play'),
                      ),
                  ],
                ),
              ),

            if (_mode == 'IMAGE') ...[
              InkWell(
                onTap: _pickPhoto,
                borderRadius: BorderRadius.circular(18),
                child: Container(
                  height: 150,
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: _imageDataUrl != null
                      ? ClipRRect(
                          borderRadius: BorderRadius.circular(17),
                          child: Image.memory(
                            base64Decode(_imageDataUrl!.split(',').last),
                            fit: BoxFit.cover,
                            width: double.infinity,
                          ),
                        )
                      : const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.add_photo_alternate_outlined, size: 34, color: AppColors.accentViolet),
                            SizedBox(height: 6),
                            Text('Tap to choose a photo', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.primaryPlum)),
                          ],
                        ),
                ),
              ),
              const SizedBox(height: 12),
            ],

            if (_mode != 'TEXT') const SizedBox(height: 12),

            TextField(
              controller: _captionCtrl,
              maxLength: 220,
              maxLines: _mode == 'TEXT' ? 3 : 2,
              decoration: InputDecoration(
                labelText: _mode == 'TEXT' ? 'Your Vibe mood / update' : 'Caption (optional)',
                hintText: 'E.g. Free for cozy late-night movie talks!',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
              ),
            ),
            const SizedBox(height: 8),

            // Tone Picker
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const Text('Card Vibe:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                for (final t in tones)
                  GestureDetector(
                    onTap: () => setState(() => _tone = t.id),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: t.color,
                        borderRadius: BorderRadius.circular(999),
                        border: _tone == t.id ? Border.all(color: AppColors.primaryPlum, width: 2.5) : null,
                      ),
                      child: Text(t.label, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
                    ),
                  ),
              ],
            ),

            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: AppColors.danger, fontSize: 12, fontWeight: FontWeight.w700)),
            ],
            const SizedBox(height: 16),

            SizedBox(
              height: 48,
              child: ElevatedButton.icon(
                onPressed: _submitting ? null : _publish,
                icon: const Icon(Icons.lock_open_rounded, size: 18),
                label: Text(_submitting ? 'Posting Vibe...' : 'Post Private Vibe'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
