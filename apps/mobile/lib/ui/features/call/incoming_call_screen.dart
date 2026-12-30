import 'dart:async';

import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../core/avatar_art.dart';

/// Full-screen Incoming Call screen shown before either party answers.
/// Preserves the requirement that Girls do not see a Decline button while Boys see Decline + Answer.
class IncomingCallScreen extends StatefulWidget {
  const IncomingCallScreen({
    super.key,
    required this.appState,
    required this.call,
    required this.isFemale,
  });

  final AppState appState;
  final ActiveCallSession call;
  final bool isFemale;

  @override
  State<IncomingCallScreen> createState() => _IncomingCallScreenState();
}

class _IncomingCallScreenState extends State<IncomingCallScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _pulseCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  )..repeat();

  Timer? _dotTimer;
  int _dots = 1;

  @override
  void initState() {
    super.initState();
    _dotTimer = Timer.periodic(const Duration(milliseconds: 500), (_) {
      if (mounted) setState(() => _dots = (_dots % 3) + 1);
    });
  }

  @override
  void dispose() {
    _dotTimer?.cancel();
    _pulseCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final call = widget.call;
    final isVideo = call.callType == 'VIDEO';
    final dotSuffix = '.' * _dots;

    return Scaffold(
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
            padding: const EdgeInsets.fromLTRB(24, 18, 24, 30),
            child: Column(
              children: [
                // Top Incoming Call Pill
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.darkCallBorder),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        isVideo ? Icons.videocam_rounded : Icons.call_received_rounded,
                        size: 15,
                        color: isVideo ? AppColors.coral : AppColors.onlineGreen,
                      ),
                      const SizedBox(width: 7),
                      Flexible(
                        child: Text(
                          'Incoming ${isVideo ? "Video" : "Voice"} Call$dotSuffix',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                const Spacer(),

                // Pulsing Caller Avatar (fixed-size box prevents layout bounce)
                SizedBox(
                  width: 184,
                  height: 184,
                  child: AnimatedBuilder(
                    animation: _pulseCtrl,
                    builder: (_, child) {
                      final v = _pulseCtrl.value;
                      return Stack(
                        alignment: Alignment.center,
                        children: [
                          Container(
                            width: 148 + (v * 34),
                            height: 148 + (v * 34),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: AppColors.accentViolet.withValues(alpha: (1 - v) * 0.22),
                            ),
                          ),
                          Container(
                            width: 124 + (v * 18),
                            height: 124 + (v * 18),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: AppColors.coral.withValues(alpha: (1 - v) * 0.45),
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
                        border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.75), width: 2.5),
                      ),
                      child: AvatarArt(
                        avatarId: call.peer.avatarId,
                        nickname: call.peer.nickname,
                        size: 108,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 22),

                Text(
                  call.peer.nickname,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '${call.peer.publicHandle} · ${call.topic ?? "Chill Talk"}',
                  style: const TextStyle(
                    color: Color(0xFFC4B5FD),
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 16),

                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.darkCallBorder),
                  ),
                  child: Text(
                    'First ${widget.appState.rates.freeVibeCheckSeconds}s free · Identity stays private',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Color(0xFFE7E2F4),
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),

                const Spacer(),

                // Bottom Answer / Decline Action Row
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    if (!widget.isFemale)
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          SizedBox(
                            width: 68,
                            height: 68,
                            child: ElevatedButton(
                              onPressed: widget.appState.rejectIncomingCall,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.danger,
                                foregroundColor: Colors.white,
                                shape: const CircleBorder(),
                                padding: EdgeInsets.zero,
                              ),
                              child: const Icon(Icons.call_end_rounded, size: 30),
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Decline',
                            style: TextStyle(
                              color: Color(0xFFFDA4AF),
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox(
                          width: 74,
                          height: 74,
                          child: ElevatedButton(
                            onPressed: widget.appState.acceptIncomingCall,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.mint,
                              foregroundColor: Colors.white,
                              shape: const CircleBorder(),
                              padding: EdgeInsets.zero,
                            ),
                            child: Icon(
                              isVideo ? Icons.videocam_rounded : Icons.call_rounded,
                              size: 32,
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Answer',
                          style: TextStyle(
                            color: Color(0xFFD1FAE5),
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class CareNloveIncomingOverlayScope extends InheritedWidget {
  const CareNloveIncomingOverlayScope({super.key, required super.child});

  static bool isProvidedAbove(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<CareNloveIncomingOverlayScope>() != null;
  }

  @override
  bool updateShouldNotify(CareNloveIncomingOverlayScope oldWidget) => false;
}
