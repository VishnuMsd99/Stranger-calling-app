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
import '../../core/avatar_art.dart';

class HostKycPage extends StatefulWidget {
  const HostKycPage({super.key, required this.appState});

  final AppState appState;

  @override
  State<HostKycPage> createState() => _HostKycPageState();
}

class _HostKycPageState extends State<HostKycPage> {
  final _upiCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  String? _voiceSampleUrl;
  String? _selfieUrl;
  AudioRecorder? _recorder;
  AudioPlayer? _player;
  Timer? _recordTimer;
  bool _recording = false;
  bool _playing = false;
  int _recordSec = 0;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final me = widget.appState.me;
    _voiceSampleUrl = me?.voiceIntroUrl;
    _selfieUrl = me?.avatarId;
  }

  @override
  void dispose() {
    _recordTimer?.cancel();
    _recorder?.dispose();
    _player?.dispose();
    _upiCtrl.dispose();
    _panCtrl.dispose();
    super.dispose();
  }

  Future<void> _toggleRecord() async {
    if (_recording) {
      await _stopRecord();
      return;
    }
    try {
      final recorder = _recorder ??= AudioRecorder();
      final allowed = await recorder.hasPermission();
      if (!allowed) {
        if (mounted) {
          setState(() => _error = 'Allow microphone permission to record your voice verification.');
        }
        return;
      }
      String pathArg = '';
      if (!kIsWeb) {
        final dir = await getTemporaryDirectory();
        pathArg = '${dir.path}/carenlove_kyc_voice_${DateTime.now().millisecondsSinceEpoch}.m4a';
      }
      await recorder.start(
        const RecordConfig(
          encoder: kIsWeb ? AudioEncoder.opus : AudioEncoder.aacLc,
          bitRate: 24000,
          sampleRate: 22050,
          numChannels: 1,
        ),
        path: pathArg,
      );
      _recordTimer?.cancel();
      if (mounted) {
        setState(() {
          _recording = true;
          _recordSec = 0;
          _error = null;
        });
      }
      _recordTimer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) {
          t.cancel();
          return;
        }
        setState(() => _recordSec += 1);
        if (_recordSec >= 15) {
          _stopRecord();
        }
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Unable to start voice recording: $e');
    }
  }

  Future<void> _stopRecord() async {
    _recordTimer?.cancel();
    _recordTimer = null;
    try {
      final path = await _recorder?.stop();
      if (mounted) setState(() => _recording = false);
      if (path == null || path.isEmpty) return;
      if (path.startsWith('data:')) {
        if (mounted) setState(() => _voiceSampleUrl = path);
        return;
      }
      final bytes = await XFile(path).readAsBytes();
      if (bytes.length > 240000) {
        if (mounted) {
          setState(() => _error = 'Voice sample exceeded 240 KB. Please record 5–15 seconds.');
        }
        return;
      }
      const mime = kIsWeb ? 'audio/webm' : 'audio/mp4';
      if (mounted) {
        setState(() {
          _voiceSampleUrl = 'data:$mime;base64,${base64Encode(bytes)}';
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _recording = false;
          _error = 'Failed to save voice clip: $e';
        });
      }
    }
  }

  Future<void> _togglePlay() async {
    final src = _voiceSampleUrl;
    if (src == null || src.isEmpty) return;
    try {
      final player = _player ??= AudioPlayer();
      if (_playing) {
        await player.stop();
        if (mounted) setState(() => _playing = false);
        return;
      }
      player.onPlayerComplete.listen((_) {
        if (mounted) setState(() => _playing = false);
      });
      if (src.startsWith('data:')) {
        final commaIdx = src.indexOf(',');
        if (commaIdx > 0) {
          final bytes = base64Decode(src.substring(commaIdx + 1));
          if (mounted) setState(() => _playing = true);
          await player.play(BytesSource(bytes));
          return;
        }
      } else if (src.startsWith('http')) {
        if (mounted) setState(() => _playing = true);
        await player.play(UrlSource(src));
        return;
      }
    } catch (e) {
      if (mounted) {
        setState(() => _playing = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Playback unavailable: $e')));
      }
    }
  }

  Future<({Uint8List bytes, String ext})?> _shrinkImage(Uint8List rawBytes, String name) async {
    final fallbackExt = name.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
    if (rawBytes.length <= 240000) {
      return (bytes: rawBytes, ext: fallbackExt);
    }
    for (final width in [256, 180, 128]) {
      try {
        final codec = await ui.instantiateImageCodec(rawBytes, targetWidth: width);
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

  Future<void> _pickSelfie() async {
    try {
      final file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 400,
        maxHeight: 400,
        imageQuality: 75,
      );
      if (file == null) return;
      final processed = await _shrinkImage(await file.readAsBytes(), file.name);
      if (processed == null) {
        if (mounted) setState(() => _error = 'Please choose an image under 240 KB.');
        return;
      }
      if (mounted) {
        setState(() {
          _selfieUrl = 'data:image/${processed.ext};base64,${base64Encode(processed.bytes)}';
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = 'Could not pick photo: $e');
    }
  }

  Future<void> _submit() async {
    final t = widget.appState.token;
    if (t == null) return;
    final upi = _upiCtrl.text.trim();
    final pan = _panCtrl.text.trim().toUpperCase();
    final hasVoice = _voiceSampleUrl != null &&
        (_voiceSampleUrl!.startsWith('data:') || _voiceSampleUrl!.startsWith('http'));

    if (!hasVoice && t != 'preview-demo-token') {
      setState(() => _error = 'Please record a 5–15 second voice sample first.');
      return;
    }
    if (upi.isNotEmpty && (upi.length < 4 || !upi.contains('@'))) {
      setState(() => _error = 'Enter a valid private UPI ID (e.g. name@okaxis) or leave it blank.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      if (t != 'preview-demo-token') {
        await widget.appState.authRepo.submitKyc(
          t,
          upiId: upi,
          panNumber: pan,
          selfieMediaUrl: _selfieUrl,
          voiceSampleUrl: _voiceSampleUrl,
        );
        await widget.appState.refreshAll();
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('KYC submitted! Waiting for Admin approval.')),
      );
      Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isMl = widget.appState.locale.languageCode == 'ml';
    final me = widget.appState.me;
    final hasVoice = _voiceSampleUrl != null &&
        (_voiceSampleUrl!.startsWith('data:') || _voiceSampleUrl!.startsWith('http'));

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: Text(
          isMl ? 'ഹോസ്റ്റ് KYC വെരിഫിക്കേഷൻ' : 'Host KYC & Voice Verification',
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF161224), Color(0xFF4C1D95)],
                ),
                borderRadius: BorderRadius.circular(22),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.auto_awesome_rounded, color: Color(0xFFFBBF24), size: 18),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          isMl ? 'സുരക്ഷിതമായി വീട്ടിലിരുന്ന് വരുമാനം നേടൂ' : 'Earn Safely from Home · Voice-First Host',
                          style: const TextStyle(color: Color(0xFFFBBF24), fontSize: 12, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    isMl
                        ? '₹4–₹5/മിനിറ്റ് ഓഡിയോ · ₹16/മിനിറ്റ് വീഡിയോ · +₹50 ഡെയ്‌ലി ബോണസ്'
                        : '₹4–₹5/min Audio · ₹16/min Video · +₹50 Daily Streak',
                    style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800, height: 1.3),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    isMl
                        ? 'ഹോസ്റ്റ് ലൈവിൽ വരുന്നതിനായി 5–15 സെക്കന്റ് വോയിസ് സാമ്പിൾ മാത്രം നിർബന്ധമാണ്. സെൽഫിയും UPI/PAN ഉം ഓപ്ഷണലാണ്.'
                        : 'Just record a quick 5–15s voice sample to unlock Host Live. Min ₹1,000 weekly UPI payout. Selfie & UPI/PAN are optional.',
                    style: const TextStyle(color: Color(0xFFE9E2FF), fontSize: 12.5, height: 1.45),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Step 1: Voice Sample (Mandatory)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.mic_rounded, color: AppColors.accentViolet, size: 20),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          isMl ? '1. വോയിസ് സാമ്പിൾ (നിർബന്ധം · 5–15s)' : '1. Voice Verification Sample (Required · 5–15s)',
                          style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                        ),
                      ),
                      if (hasVoice)
                        const Icon(Icons.check_circle_rounded, color: AppColors.mintDark, size: 18),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    isMl
                        ? 'നിങ്ങളുടെ ശബ്ദത്തിലുള്ള ഒരു ചെറിയ പരിചയപ്പെടുത്തൽ റെക്കോർഡ് ചെയ്യുക.'
                        : 'Say a friendly hello in your language so Admin and callers can hear your real voice.',
                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: _toggleRecord,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: _recording ? AppColors.danger : AppColors.accentViolet,
                            foregroundColor: Colors.white,
                          ),
                          icon: Icon(_recording ? Icons.stop_rounded : Icons.mic_rounded, size: 18),
                          label: Text(
                            _recording
                                ? 'Stop (${_recordSec}s / 15s)'
                                : hasVoice
                                    ? 'Re-record Voice'
                                    : 'Record Voice',
                          ),
                        ),
                      ),
                      if (hasVoice) ...[
                        const SizedBox(width: 8),
                        OutlinedButton.icon(
                          onPressed: _togglePlay,
                          icon: Icon(_playing ? Icons.stop_rounded : Icons.play_arrow_rounded, size: 18),
                          label: Text(_playing ? 'Stop' : 'Listen'),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Step 2: Optional Photo
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  AvatarArt(
                    avatarId: _selfieUrl ?? me?.avatarId ?? 'av-1',
                    nickname: me?.nickname ?? 'Host',
                    size: 48,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isMl ? '2. പ്രൊഫൈൽ / സെൽഫി ഫോട്ടോ (ഓപ്ഷണൽ)' : '2. Profile / Selfie Photo (Optional)',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                        ),
                        const Text(
                          'Optional photo for Admin verification',
                          style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                        ),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    onPressed: _pickSelfie,
                    child: const Text('Upload'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Step 3: Private UPI & PAN
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    isMl ? '3. സ്വകാര്യ UPI & PAN വിവരങ്ങൾ (ഓപ്ഷണൽ)' : '3. Private Payout KYC (UPI & PAN · Optional)',
                    style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Optional during KYC — you can add UPI before your first payout.',
                    style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _upiCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Private UPI ID (optional · e.g. name@okaxis)',
                      prefixIcon: Icon(Icons.alternate_email_rounded, size: 18),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _panCtrl,
                    textCapitalization: TextCapitalization.characters,
                    decoration: const InputDecoration(
                      labelText: 'PAN Number (optional · avoids 20% TDS)',
                      prefixIcon: Icon(Icons.badge_outlined, size: 18),
                    ),
                  ),
                ],
              ),
            ),

            if (_error != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.danger),
                ),
              ),
            ],

            const SizedBox(height: 18),
            SizedBox(
              height: 50,
              child: ElevatedButton.icon(
                onPressed: _submitting ? null : _submit,
                icon: const Icon(Icons.verified_user_rounded, size: 18),
                label: Text(
                  _submitting
                      ? 'Submitting...'
                      : (isMl ? 'അഡ്മിൻ അപ്രൂവലിനായി സമർപ്പിക്കുക' : 'Submit KYC for Admin Approval'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
