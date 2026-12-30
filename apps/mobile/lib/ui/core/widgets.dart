import 'package:flutter/material.dart';

import '../../app/theme.dart';

class ResponsiveCenterBox extends StatelessWidget {
  const ResponsiveCenterBox({
    super.key,
    required this.child,
    this.maxWidth = 680,
    this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
  });

  final Widget child;
  final double maxWidth;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

class StatusPill extends StatelessWidget {
  const StatusPill({
    super.key,
    required this.label,
    required this.backgroundColor,
    required this.textColor,
    this.dotColor,
  });

  final String label;
  final Color backgroundColor;
  final Color textColor;
  final Color? dotColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dotColor != null) ...[
            Container(
              width: 7,
              height: 7,
              decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
            ),
            const SizedBox(width: 6),
          ],
          Text(
            label,
            style: TextStyle(
              color: textColor,
              fontSize: 11,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class SectionHeader extends StatelessWidget {
  const SectionHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.primaryPlum,
                ),
              ),
              if (subtitle != null)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(
                    subtitle!,
                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                ),
            ],
          ),
        ),
        ?trailing,
      ],
    );
  }
}

/// Shared Pure-Round CareNlove icon + Bricolage Grotesque dual-tone wordmark.
class CareNloveBrandHeader extends StatelessWidget {
  const CareNloveBrandHeader({
    super.key,
    this.iconSize = 34,
    this.fontSize = 18,
  });

  final double iconSize;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        ClipOval(
          child: Image.asset(
            'assets/images/carenlove_icon.png',
            width: iconSize,
            height: iconSize,
            fit: BoxFit.cover,
            errorBuilder: (_, _, _) => Container(
              width: iconSize,
              height: iconSize,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [AppColors.accentViolet, AppColors.coral],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                shape: BoxShape.circle,
              ),
              child: Icon(Icons.favorite_rounded, color: Colors.white, size: iconSize * 0.56),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Flexible(
          child: Text.rich(
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            TextSpan(
              style: TextStyle(
                fontFamily: 'BricolageGrotesque',
                fontSize: fontSize,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.4,
              ),
              children: const [
                TextSpan(text: 'Care', style: TextStyle(color: AppColors.primaryPlum)),
                TextSpan(text: 'Nlove', style: TextStyle(color: AppColors.coral)),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Side-by-side aligned Audio & Video Call action buttons shared between Host Live cards and Profile view.
class CallModeActionRow extends StatelessWidget {
  const CallModeActionRow({
    super.key,
    required this.acceptsAudio,
    required this.acceptsVideo,
    required this.audioPerSec,
    required this.videoPerSec,
    this.onAudioTap,
    this.onVideoTap,
  });

  final bool acceptsAudio;
  final bool acceptsVideo;
  final int audioPerSec;
  final int videoPerSec;
  final VoidCallback? onAudioTap;
  final VoidCallback? onVideoTap;

  @override
  Widget build(BuildContext context) {
    final safeAudioSec = audioPerSec > 0 ? audioPerSec : 1;
    final safeVideoSec = videoPerSec > 0 ? videoPerSec : 5;
    final audioLabel = '$safeAudioSec ${safeAudioSec == 1 ? 'heart' : 'hearts'}/sec';
    final videoLabel = '$safeVideoSec ${safeVideoSec == 1 ? 'heart' : 'hearts'}/sec';

    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        if (acceptsAudio)
          Expanded(
            child: SizedBox(
              height: 50,
              child: ElevatedButton(
                onPressed: onAudioTap,
                style: ElevatedButton.styleFrom(
                  minimumSize: const Size(0, 50),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  side: BorderSide(
                    color: onAudioTap == null ? AppColors.border : AppColors.accentViolet,
                    width: 1,
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    const Icon(Icons.call_rounded, size: 17),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Audio',
                            maxLines: 1,
                            softWrap: false,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                          ),
                          Text(
                            audioLabel,
                            maxLines: 1,
                            softWrap: false,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w600,
                              color: onAudioTap == null ? AppColors.textMuted : const Color(0xFFE9D5FF),
                              height: 1.15,
                              fontFeatures: AppColors.tabularFigures,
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
        if (acceptsAudio && acceptsVideo) const SizedBox(width: 8),
        if (acceptsVideo)
          Expanded(
            child: SizedBox(
              height: 50,
              child: OutlinedButton(
                onPressed: onVideoTap,
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 50),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  backgroundColor: onVideoTap == null ? AppColors.background : AppColors.softViolet,
                  foregroundColor: onVideoTap == null ? AppColors.textMuted : AppColors.accentViolet,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  side: BorderSide(
                    color: onVideoTap == null ? AppColors.border : AppColors.accentViolet,
                    width: 1,
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    const Icon(Icons.videocam_rounded, size: 17),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Video Call',
                            maxLines: 1,
                            softWrap: false,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                          ),
                          Text(
                            videoLabel,
                            maxLines: 1,
                            softWrap: false,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w700,
                              color: onVideoTap == null ? AppColors.textMuted : AppColors.accentVioletDark,
                              height: 1.15,
                              fontFeatures: AppColors.tabularFigures,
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
      ],
    );
  }
}

/// Smooth horizontally scrolling in-call safety warning strip (no personal details, no screen recording, own risk).
class SafetyMarqueeTicker extends StatefulWidget {
  const SafetyMarqueeTicker({
    super.key,
    this.text =
        'Safety Notice: Never share personal details (phone, Instagram, UPI, address). Screen recording & screenshots are strictly prohibited. Calls are at your own risk — tap Report anytime.',
  });

  final String text;

  @override
  State<SafetyMarqueeTicker> createState() => _SafetyMarqueeTickerState();
}

class _SafetyMarqueeTickerState extends State<SafetyMarqueeTicker> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 20),
  )..repeat();

  static const TextStyle _textStyle = TextStyle(
    fontSize: 11,
    fontWeight: FontWeight.w700,
    color: Color(0xFFFDE68A),
    letterSpacing: 0.1,
  );

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final painter = TextPainter(
      text: TextSpan(text: widget.text, style: _textStyle),
      maxLines: 1,
      textDirection: TextDirection.ltr,
    )..layout();
    const gap = 48.0;
    final cycleWidth = painter.width + gap;

    return Container(
      height: 30,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: const Color(0xFF2B1C3D),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFF59E0B).withValues(alpha: 0.35)),
      ),
      child: Row(
        children: [
          const Icon(Icons.shield_outlined, size: 14, color: Color(0xFFFBBF24)),
          const SizedBox(width: 6),
          Expanded(
            child: ClipRect(
              child: AnimatedBuilder(
                animation: _ctrl,
                builder: (_, child) => Transform.translate(
                  offset: Offset(-(_ctrl.value * cycleWidth), 0),
                  child: child,
                ),
                child: OverflowBox(
                  maxWidth: double.infinity,
                  alignment: Alignment.centerLeft,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(widget.text, maxLines: 1, style: _textStyle),
                      const SizedBox(width: gap),
                      Text(widget.text, maxLines: 1, style: _textStyle),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
