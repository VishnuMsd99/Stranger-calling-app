import 'dart:async';

import 'package:flutter/material.dart';

import '../../app/app_state.dart';
import '../../app/theme.dart';

/// Fast, non-blocking branded launch splash overlay:
/// - First open after install (`isFirstLaunch = true`): smooth ~1.35s logo + glow + wordmark + tagline intro animation.
/// - Subsequent opens (`isFirstLaunch = false`): quick ~620ms animated logo + "CareNlove" wordmark before entering the app.
class CareNloveSplashGate extends StatefulWidget {
  const CareNloveSplashGate({
    super.key,
    required this.appState,
    required this.isFirstLaunch,
    required this.child,
  });

  final AppState appState;
  final bool isFirstLaunch;
  final Widget child;

  @override
  State<CareNloveSplashGate> createState() => _CareNloveSplashGateState();
}

class _CareNloveSplashGateState extends State<CareNloveSplashGate> with SingleTickerProviderStateMixin {
  late final AnimationController _introCtrl;
  late final Animation<double> _logoScale;
  late final Animation<double> _logoFade;
  late final Animation<double> _ringScale;
  late final Animation<double> _textFade;
  late final Animation<Offset> _textSlide;

  Timer? _minHoldTimer;
  Timer? _dismissTimer;
  bool _minHoldElapsed = false;
  bool _fadingOut = false;
  bool _dismissed = false;

  @override
  void initState() {
    super.initState();

    final animDuration = widget.isFirstLaunch
        ? const Duration(milliseconds: 1150)
        : const Duration(milliseconds: 480);
    final minHoldDuration = widget.isFirstLaunch
        ? const Duration(milliseconds: 1350)
        : const Duration(milliseconds: 620);

    _introCtrl = AnimationController(vsync: this, duration: animDuration);
    _logoScale = Tween<double>(
      begin: widget.isFirstLaunch ? 0.72 : 0.84,
      end: 1.0,
    ).animate(
      CurvedAnimation(
        parent: _introCtrl,
        curve: const Interval(0.0, 0.72, curve: Curves.easeOutBack),
      ),
    );
    _logoFade = CurvedAnimation(
      parent: _introCtrl,
      curve: Interval(0.0, widget.isFirstLaunch ? 0.45 : 0.42, curve: Curves.easeOut),
    );
    _ringScale = Tween<double>(begin: 0.75, end: 1.28).animate(
      CurvedAnimation(
        parent: _introCtrl,
        curve: const Interval(0.1, 0.95, curve: Curves.easeOutCubic),
      ),
    );
    _textFade = CurvedAnimation(
      parent: _introCtrl,
      curve: Interval(
        widget.isFirstLaunch ? 0.35 : 0.12,
        widget.isFirstLaunch ? 0.85 : 0.75,
        curve: Curves.easeOut,
      ),
    );
    _textSlide = Tween<Offset>(
      begin: Offset(0, widget.isFirstLaunch ? 0.22 : 0.16),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(
        parent: _introCtrl,
        curve: Interval(
          widget.isFirstLaunch ? 0.35 : 0.12,
          widget.isFirstLaunch ? 0.85 : 0.75,
          curve: Curves.easeOutCubic,
        ),
      ),
    );

    _introCtrl.forward();
    widget.appState.addListener(_tryDismiss);

    _minHoldTimer = Timer(minHoldDuration, () {
      _minHoldElapsed = true;
      _tryDismiss();
    });
  }

  void _tryDismiss() {
    if (!mounted || _dismissed || _fadingOut) return;
    if (_minHoldElapsed && widget.appState.initialized) {
      setState(() => _fadingOut = true);
      _dismissTimer = Timer(const Duration(milliseconds: 220), () {
        if (mounted) {
          setState(() => _dismissed = true);
        }
      });
    }
  }

  @override
  void dispose() {
    widget.appState.removeListener(_tryDismiss);
    _minHoldTimer?.cancel();
    _dismissTimer?.cancel();
    _introCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        widget.child,
        if (!_dismissed)
          Positioned.fill(
            child: IgnorePointer(
              ignoring: _fadingOut,
              child: AnimatedOpacity(
                opacity: _fadingOut ? 0.0 : 1.0,
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeOut,
                child: Material(
                  color: Colors.white,
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: widget.isFirstLaunch
                          ? const LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [Color(0xFFFFFFFF), Color(0xFFF6F2FF), Color(0xFFFFFFFF)],
                            )
                          : null,
                      color: widget.isFirstLaunch ? null : Colors.white,
                    ),
                    child: Center(
                      child: AnimatedBuilder(
                        animation: _introCtrl,
                        builder: (context, _) {
                          return Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Stack(
                                alignment: Alignment.center,
                                children: [
                                  if (widget.isFirstLaunch)
                                    Transform.scale(
                                      scale: _ringScale.value,
                                      child: Opacity(
                                        opacity: (1.0 - (_introCtrl.value * 0.55)).clamp(0.0, 0.5),
                                        child: Container(
                                          width: 126,
                                          height: 126,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            gradient: RadialGradient(
                                              colors: [
                                                AppColors.accentViolet.withValues(alpha: 0.28),
                                                AppColors.coral.withValues(alpha: 0.12),
                                                Colors.transparent,
                                              ],
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  Opacity(
                                    opacity: _logoFade.value.clamp(0.0, 1.0),
                                    child: Transform.scale(
                                      scale: _logoScale.value,
                                      child: Container(
                                        width: 96,
                                        height: 96,
                                        decoration: BoxDecoration(
                                          borderRadius: BorderRadius.circular(28),
                                          boxShadow: [
                                            BoxShadow(
                                              color: AppColors.accentViolet.withValues(alpha: 0.22),
                                              blurRadius: 24,
                                              offset: const Offset(0, 10),
                                            ),
                                          ],
                                        ),
                                        child: ClipRRect(
                                          borderRadius: BorderRadius.circular(28),
                                          child: Image.asset(
                                            'assets/images/carenlove_icon.png',
                                            width: 96,
                                            height: 96,
                                            fit: BoxFit.cover,
                                            errorBuilder: (_, _, _) => Container(
                                              decoration: const BoxDecoration(
                                                gradient: LinearGradient(
                                                  colors: [AppColors.accentViolet, AppColors.coral],
                                                  begin: Alignment.topLeft,
                                                  end: Alignment.bottomRight,
                                                ),
                                              ),
                                              child: const Icon(Icons.favorite_rounded, color: Colors.white, size: 48),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              SizedBox(height: widget.isFirstLaunch ? 18 : 14),
                              SlideTransition(
                                position: _textSlide,
                                child: FadeTransition(
                                  opacity: _textFade,
                                  child: Column(
                                    children: [
                                      Text.rich(
                                        TextSpan(
                                          style: TextStyle(
                                            fontFamily: 'BricolageGrotesque',
                                            fontSize: widget.isFirstLaunch ? 28 : 26,
                                            fontWeight: FontWeight.w800,
                                            letterSpacing: -0.6,
                                          ),
                                          children: const [
                                            TextSpan(
                                              text: 'Care',
                                              style: TextStyle(color: AppColors.primaryPlum),
                                            ),
                                            TextSpan(
                                              text: 'Nlove',
                                              style: TextStyle(color: AppColors.coral),
                                            ),
                                          ],
                                        ),
                                      ),
                                      if (widget.isFirstLaunch) ...[
                                        const SizedBox(height: 4),
                                        const Text(
                                          'Private voice & video talks',
                                          style: TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
