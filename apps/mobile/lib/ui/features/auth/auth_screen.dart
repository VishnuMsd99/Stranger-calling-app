import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/user_profile.dart';
import '../../core/widgets.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.appState});

  final AppState appState;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> with TickerProviderStateMixin {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();

  late final AnimationController _ambientCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3400),
  )..repeat();

  late final AnimationController _entranceCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 650),
  )..forward();

  String? _selectedGender;
  bool _confirmed18Plus = false;
  bool _otpSent = false;
  String? _devOtpHint;
  bool _submitting = false;
  int _otpCooldown = 0;
  int _resendsRemaining = 2;
  Timer? _cooldownTimer;
  String? _error;

  @override
  void dispose() {
    _ambientCtrl.dispose();
    _entranceCtrl.dispose();
    _cooldownTimer?.cancel();
    _phoneController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  void _startCooldown() {
    _otpCooldown = 30;
    _cooldownTimer?.cancel();
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted || _otpCooldown <= 1) {
        t.cancel();
        if (mounted) setState(() => _otpCooldown = 0);
      } else {
        setState(() => _otpCooldown -= 1);
      }
    });
  }

  String _normalizedPhone() {
    final digits = _phoneController.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length == 10) return '+91$digits';
    if (digits.startsWith('91') && digits.length == 12) return '+$digits';
    return _phoneController.text.trim();
  }

  Future<void> _sendOtp() async {
    final phone = _normalizedPhone();
    if (phone.replaceAll(RegExp(r'\D'), '').length < 10) {
      setState(() => _error = 'Enter a valid 10-digit mobile number.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await widget.appState.authRepo.sendOtp(phone);
      _startCooldown();
      if (mounted) {
        setState(() {
          _otpSent = true;
          _devOtpHint = res['devOtp'] as String?;
          _resendsRemaining = (res['resendsRemaining'] as num?)?.toInt() ?? 2;
        });
      }
    } catch (err) {
      if (mounted) setState(() => _error = err.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  static const String _googleServerClientId = String.fromEnvironment(
    'GOOGLE_SERVER_CLIENT_ID',
    defaultValue: '882201417228-or9mlh9fsidg0e5aff2inio16pk16pop.apps.googleusercontent.com',
  );

  Future<void> _signInWithGoogle() async {
    if (kIsWeb && _googleServerClientId.isEmpty) {
      setState(() => _error = 'Google Sign-In requires a configured Google Client ID.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final googleSignIn = GoogleSignIn(
        scopes: const ['email', 'profile'],
        serverClientId: _googleServerClientId.isEmpty ? null : _googleServerClientId,
      );
      final account = await googleSignIn.signIn();
      if (account == null) {
        if (mounted) setState(() => _submitting = false);
        return;
      }
      final auth = await account.authentication;
      final idToken = auth.idToken;
      if (idToken == null || idToken.isEmpty) {
        throw Exception('Google ID token unavailable. Configure Google OAuth Web Client ID.');
      }
      final registrationToken = await widget.appState.completeGoogleLogin(
        idToken: idToken,
        nickname: account.displayName,
      );
      if (registrationToken == null || !mounted) return;
      setState(() => _submitting = false);
      await _openNewUserIdentityStep(registrationToken, presetNickname: account.displayName);
    } catch (err) {
      final msg = err.toString().toLowerCase();
      if (msg.contains('popup_closed') ||
          msg.contains('sign_in_canceled') ||
          msg.contains('canceled') ||
          msg.contains('cancelled')) {
        return;
      }
      if (mounted) setState(() => _error = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _verifyOtpFirst() async {
    final code = _otpController.text.trim();
    if (code.length < 4) {
      setState(() => _error = 'Enter the 6-digit OTP.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final registrationToken = await widget.appState.completeOtpLogin(
        phone: _normalizedPhone(),
        code: code,
      );
      if (registrationToken == null || !mounted) return;
      setState(() => _submitting = false);
      await _openNewUserIdentityStep(registrationToken);
    } catch (err) {
      if (mounted) setState(() => _error = err.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _openNewUserIdentityStep(String registrationToken, {String? presetNickname}) async {
    await showModalBottomSheet<void>(
      context: context,
      useRootNavigator: false,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetCtx) {
        String? pickedGender = _selectedGender;
        bool is18Plus = _confirmed18Plus;
        bool verifying = false;

        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final canSubmit = !verifying && pickedGender != null && is18Plus;

            Future<void> confirmAndVerify() async {
              if (!canSubmit) return;
              setSheetState(() {
                verifying = true;
              });
              _selectedGender = pickedGender;
              _confirmed18Plus = is18Plus;

              try {
                await widget.appState.completeRegistrationWithToken(
                  registrationToken: registrationToken,
                  nickname: presetNickname,
                  gender: pickedGender!,
                  confirm18Plus: is18Plus,
                );
                if (sheetCtx.mounted) {
                  Navigator.of(sheetCtx).pop();
                }
              } catch (err) {
                if (sheetCtx.mounted) {
                  Navigator.of(sheetCtx).pop();
                }
                if (mounted) {
                  setState(() => _error = err.toString());
                }
              }
            }

            return Container(
              padding: EdgeInsets.fromLTRB(
                20,
                12,
                20,
                20 + MediaQuery.of(ctx).viewInsets.bottom,
              ),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        decoration: BoxDecoration(
                          color: AppColors.border,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: AppColors.softViolet,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'One last step',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.accentViolet,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: verifying ? null : () => Navigator.of(sheetCtx).pop(),
                          icon: const Icon(Icons.close_rounded, size: 20),
                          visualDensity: VisualDensity.compact,
                          tooltip: 'Back to OTP',
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Are you 18+? Choose your profile',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Pick carefully — new accounts cannot change Boy/Girl later. Existing numbers keep their saved role.',
                      style: TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.4),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: _GenderChoiceCard(
                            title: 'Boy / Male',
                            subtitle: 'Caller · 1-tap voice & video',
                            icon: Icons.headphones_rounded,
                            selected: pickedGender == 'MALE',
                            accent: AppColors.accentViolet,
                            softBg: AppColors.softViolet,
                            onTap: verifying
                                ? null
                                : () => setSheetState(() => pickedGender = 'MALE'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _GenderChoiceCard(
                            title: 'Girl / Free',
                            subtitle: 'Host · Earn per minute',
                            icon: Icons.mic_rounded,
                            selected: pickedGender == 'FEMALE',
                            accent: AppColors.coral,
                            softBg: AppColors.coralBg,
                            onTap: verifying
                                ? null
                                : () => setSheetState(() => pickedGender = 'FEMALE'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: verifying
                          ? null
                          : () => setSheetState(() => is18Plus = !is18Plus),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 160),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: is18Plus ? AppColors.softViolet : AppColors.background,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: is18Plus ? AppColors.accentViolet : AppColors.border,
                            width: is18Plus ? 1.4 : 1,
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              is18Plus
                                  ? Icons.check_circle_rounded
                                  : Icons.radio_button_unchecked_rounded,
                              size: 20,
                              color: is18Plus ? AppColors.accentViolet : AppColors.textMuted,
                            ),
                            const SizedBox(width: 10),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'I confirm I am 18+ years old',
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.primaryPlum,
                                    ),
                                  ),
                                  Text(
                                    'Adults-only community · Hosts complete KYC before earning',
                                    style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    ElevatedButton(
                      onPressed: canSubmit ? confirmAndVerify : null,
                      child: Text(
                        verifying
                            ? 'Verifying OTP...'
                            : (pickedGender == null
                                ? 'Select Boy or Girl to continue'
                                : (!is18Plus
                                    ? 'Confirm you are 18+ to continue'
                                    : 'Confirm & Enter')),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _tryDemoLogin(String userId) async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await widget.appState.apiClient.postJson(
        '/api/auth/demo-login',
        body: {'userId': userId},
      );
      final token = res['token'] as String?;
      final userJson = res['user'] as Map<String, dynamic>?;
      if (token != null && token.isNotEmpty && userJson != null) {
        await widget.appState.completeTokenSession(token, SelfProfile.fromJson(userJson));
      }
    } catch (err) {
      if (mounted) {
        setState(() => _error = err.toString());
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showLegalModal(String tab) {
    final isTerms = tab == 'terms';
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(isTerms ? 'Terms of Use' : 'Privacy Policy'),
        content: SingleChildScrollView(
          child: Text(
            isTerms
                ? 'You must be 18+ to use CareNlove. Zero tolerance for nudity, sexual solicitation, underage users, or sharing private phone/UPI numbers in public chat.'
                : 'Your mobile number is stored strictly for OTP verification and never shared with other callers. Calls start with Voice and require two-party mutual reveal for Video.',
            style: const TextStyle(fontSize: 13, height: 1.45),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
        ],
      ),
    );
  }

  Future<void> _openAppealDialog() async {
    final idCtrl = TextEditingController();
    final msgCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Account Suspension Appeal'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: idCtrl,
              decoration: const InputDecoration(labelText: 'Phone number or Handle'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: msgCtrl,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Describe what happened (min 10 chars)'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                final reply = await widget.appState.authRepo.submitAppeal(
                  phoneOrUserId: idCtrl.text.trim(),
                  message: msgCtrl.text.trim(),
                );
                if (!ctx.mounted) return;
                Navigator.pop(ctx);
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(reply)));
              } catch (e) {
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
              }
            },
            child: const Text('Submit appeal'),
          ),
        ],
      ),
    );
    idCtrl.dispose();
    msgCtrl.dispose();
  }

  Widget _buildAnimatedHeroHeader() {
    return SizedBox(
      height: 186,
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Soft ambient glow behind hero emblem
          Container(
            width: 220,
            height: 150,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: RadialGradient(
                colors: [
                  AppColors.accentViolet.withValues(alpha: 0.14),
                  AppColors.coral.withValues(alpha: 0.06),
                  Colors.transparent,
                ],
              ),
            ),
          ),

          // Floating animated audio buddy & chat bubbles inside fixed box
          AnimatedBuilder(
            animation: _ambientCtrl,
            builder: (_, _) {
              final t = _ambientCtrl.value * 2 * pi;
              final dy1 = sin(t) * 5.0;
              final dy2 = cos(t + 1.1) * 5.5;
              final dy3 = sin(t + 2.2) * 4.5;
              final pulse = (sin(t) + 1) / 2;

              return SizedBox(
                width: 310,
                height: 118,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    // Subtle expanding pulse ring around center mark
                    Container(
                      width: 72 + (pulse * 18),
                      height: 72 + (pulse * 18),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: AppColors.coral.withValues(alpha: 0.24 * (1 - pulse * 0.6)),
                          width: 1.5,
                        ),
                      ),
                    ),

                    // Left floating coral buddy badge
                    Positioned(
                      left: 26,
                      top: 32 + dy1,
                      child: _FloatingBuddyChip(
                        color: AppColors.coralBg,
                        borderColor: AppColors.coral.withValues(alpha: 0.35),
                        icon: Icons.headphones_rounded,
                        iconColor: AppColors.coral,
                      ),
                    ),

                    // Left top chat micro bubble
                    Positioned(
                      left: 72,
                      top: 6 + dy3,
                      child: const _MiniSparkBadge(
                        icon: Icons.chat_bubble_rounded,
                        color: AppColors.softViolet,
                        iconColor: AppColors.accentViolet,
                      ),
                    ),

                    // Right top violet buddy badge
                    Positioned(
                      right: 34,
                      top: 8 + dy2,
                      child: _FloatingBuddyChip(
                        color: AppColors.softViolet,
                        borderColor: AppColors.accentViolet.withValues(alpha: 0.28),
                        icon: Icons.mic_rounded,
                        iconColor: AppColors.accentViolet,
                      ),
                    ),

                    // Right bottom soft rose voicewave badge
                    Positioned(
                      right: 18,
                      bottom: 10 + dy1,
                      child: _FloatingBuddyChip(
                        color: AppColors.coralBg,
                        borderColor: AppColors.coral.withValues(alpha: 0.28),
                        icon: Icons.graphic_eq_rounded,
                        iconColor: AppColors.coral,
                        size: 36,
                      ),
                    ),

                    // Center Brand Mark
                    Container(
                      width: 62,
                      height: 62,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [AppColors.accentViolet, AppColors.coral],
                        ),
                        shape: BoxShape.circle,
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.accentViolet.withValues(alpha: 0.24),
                            blurRadius: 18,
                            offset: const Offset(0, 7),
                          ),
                        ],
                      ),
                      alignment: Alignment.center,
                      child: ClipOval(
                        child: Image.asset(
                          'assets/images/carenlove_icon.png',
                          width: 64,
                          height: 64,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const Icon(Icons.favorite_rounded, color: Colors.white, size: 30),
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),

          // Title & Tagline anchored cleanly at the bottom of the fixed hero frame
          const Positioned(
            bottom: 4,
            left: 0,
            right: 0,
            child: Column(
              children: [
                Text.rich(
                  TextSpan(
                    style: TextStyle(
                      fontFamily: 'BricolageGrotesque',
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.6,
                    ),
                    children: [
                      TextSpan(text: 'Care', style: TextStyle(color: AppColors.primaryPlum)),
                      TextSpan(text: 'Nlove', style: TextStyle(color: AppColors.coral)),
                    ],
                  ),
                  textAlign: TextAlign.center,
                ),
                SizedBox(height: 3),
                Text(
                  'Private voice & video talks in your language',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textMuted,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Color(0xFFF6F2FF),
              AppColors.background,
              Colors.white,
            ],
            stops: [0.0, 0.42, 1.0],
          ),
        ),
        child: SafeArea(
          child: SingleChildScrollView(
            child: ResponsiveCenterBox(
              maxWidth: 460,
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              child: FadeTransition(
                opacity: CurvedAnimation(parent: _entranceCtrl, curve: Curves.easeOutCubic),
                child: SlideTransition(
                  position: Tween<Offset>(
                    begin: const Offset(0, 0.04),
                    end: Offset.zero,
                  ).animate(CurvedAnimation(parent: _entranceCtrl, curve: Curves.easeOutCubic)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _buildAnimatedHeroHeader(),
                      const SizedBox(height: 12),

                      // Sleek Log in or Sign up Card (tighter modern border radius)
                      Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.border),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.primaryPlum.withValues(alpha: 0.06),
                              blurRadius: 22,
                              offset: const Offset(0, 8),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                const Expanded(
                                  child: Text(
                                    'Log in or Sign up',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 21,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: -0.3,
                                      color: AppColors.primaryPlum,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: AppColors.softViolet,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: const Text(
                                    '18+ Safe',
                                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            const Text(
                              'Enter your phone number to get started',
                              style: TextStyle(fontSize: 12.5, color: AppColors.textMuted, height: 1.4),
                            ),
                            const SizedBox(height: 16),

                            AnimatedSwitcher(
                              duration: const Duration(milliseconds: 160),
                              child: !_otpSent
                                  ? Column(
                                      key: const ValueKey('phone-step'),
                                      crossAxisAlignment: CrossAxisAlignment.stretch,
                                      children: [
                                        Container(
                                          decoration: BoxDecoration(
                                            color: AppColors.background,
                                            borderRadius: BorderRadius.circular(12),
                                            border: Border.all(color: AppColors.border),
                                          ),
                                          child: Row(
                                            children: [
                                              Container(
                                                padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 14),
                                                decoration: const BoxDecoration(
                                                  color: Colors.white,
                                                  borderRadius: BorderRadius.horizontal(left: Radius.circular(11)),
                                                  border: Border(right: BorderSide(color: AppColors.border)),
                                                ),
                                                child: const Row(
                                                  mainAxisSize: MainAxisSize.min,
                                                  children: [
                                                    Text('🇮🇳', style: TextStyle(fontSize: 14)),
                                                    SizedBox(width: 5),
                                                    Text(
                                                      '+91',
                                                      style: TextStyle(
                                                        fontSize: 13.5,
                                                        fontWeight: FontWeight.w800,
                                                        color: AppColors.primaryPlum,
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                              const Padding(
                                                padding: EdgeInsets.only(left: 11),
                                                child: Icon(Icons.phone_outlined, size: 17, color: AppColors.textMuted),
                                              ),
                                              Expanded(
                                                child: TextField(
                                                  controller: _phoneController,
                                                  keyboardType: TextInputType.phone,
                                                  maxLength: 10,
                                                  style: const TextStyle(
                                                    fontSize: 14.5,
                                                    fontWeight: FontWeight.w700,
                                                    letterSpacing: 0.4,
                                                  ),
                                                  decoration: const InputDecoration(
                                                    hintText: 'Enter your phone number',
                                                    hintStyle: TextStyle(
                                                      fontSize: 13,
                                                      fontWeight: FontWeight.w500,
                                                      letterSpacing: 0,
                                                      color: AppColors.textMuted,
                                                    ),
                                                    isDense: true,
                                                    contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 14),
                                                    counterText: '',
                                                    border: InputBorder.none,
                                                    enabledBorder: InputBorder.none,
                                                    focusedBorder: InputBorder.none,
                                                    fillColor: Colors.transparent,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(height: 14),
                                        SizedBox(
                                          height: 48,
                                          child: ElevatedButton(
                                            onPressed: _submitting ? null : _sendOtp,
                                            style: ElevatedButton.styleFrom(
                                              shape: RoundedRectangleBorder(
                                                borderRadius: BorderRadius.circular(12),
                                              ),
                                            ),
                                            child: Row(
                                              mainAxisAlignment: MainAxisAlignment.center,
                                              children: [
                                                Text(_submitting ? 'Sending OTP...' : 'Get OTP'),
                                                if (!_submitting) ...[
                                                  const SizedBox(width: 6),
                                                  const Icon(Icons.arrow_forward_rounded, size: 17),
                                                ],
                                              ],
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 10),
                                        Row(
                                          children: [
                                            const Expanded(child: Divider(color: AppColors.border)),
                                            Padding(
                                              padding: const EdgeInsets.symmetric(horizontal: 10),
                                              child: Text(
                                                'OR',
                                                style: TextStyle(
                                                  fontSize: 10.5,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.textMuted.withValues(alpha: 0.8),
                                                ),
                                              ),
                                            ),
                                            const Expanded(child: Divider(color: AppColors.border)),
                                          ],
                                        ),
                                        const SizedBox(height: 10),
                                        SizedBox(
                                          height: 48,
                                          child: OutlinedButton(
                                            onPressed: _submitting ? null : _signInWithGoogle,
                                            style: OutlinedButton.styleFrom(
                                              backgroundColor: Colors.white,
                                              foregroundColor: AppColors.primaryPlum,
                                              side: const BorderSide(color: AppColors.border, width: 1.2),
                                              elevation: 0,
                                              shape: RoundedRectangleBorder(
                                                borderRadius: BorderRadius.circular(12),
                                              ),
                                            ),
                                            child: const Row(
                                              mainAxisAlignment: MainAxisAlignment.center,
                                              children: [
                                                _GoogleLogoMark(size: 19),
                                                SizedBox(width: 10),
                                                Text(
                                                  'Continue with Google',
                                                  style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ),
                                      ],
                                    )
                                  : Column(
                                      key: const ValueKey('otp-step'),
                                      crossAxisAlignment: CrossAxisAlignment.stretch,
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                                          decoration: BoxDecoration(
                                            color: AppColors.background,
                                            borderRadius: BorderRadius.circular(12),
                                            border: Border.all(color: AppColors.border),
                                          ),
                                          child: Row(
                                            children: [
                                              Expanded(
                                                child: Column(
                                                  crossAxisAlignment: CrossAxisAlignment.start,
                                                  children: [
                                                    const Text(
                                                      'OTP SENT TO',
                                                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.textMuted),
                                                    ),
                                                    Text(
                                                      _normalizedPhone(),
                                                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                              TextButton(
                                                onPressed: () => setState(() {
                                                  _otpSent = false;
                                                  _error = null;
                                                }),
                                                child: const Text('Edit'),
                                              ),
                                            ],
                                          ),
                                        ),
                                        if (_devOtpHint != null) ...[
                                          const SizedBox(height: 8),
                                          InkWell(
                                            borderRadius: BorderRadius.circular(10),
                                            onTap: () => setState(() {
                                              _otpController.text = _devOtpHint!;
                                              _error = null;
                                            }),
                                            child: Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                              decoration: BoxDecoration(
                                                color: AppColors.mintBg,
                                                borderRadius: BorderRadius.circular(10),
                                              ),
                                              child: Row(
                                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                children: [
                                                  Flexible(
                                                    child: Text(
                                                      'Test OTP ready: $_devOtpHint',
                                                      overflow: TextOverflow.ellipsis,
                                                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.mintDark),
                                                    ),
                                                  ),
                                                  const SizedBox(width: 8),
                                                  const Text(
                                                    'Tap to fill',
                                                    style: TextStyle(
                                                      fontSize: 12,
                                                      fontWeight: FontWeight.w800,
                                                      color: AppColors.mintDark,
                                                      decoration: TextDecoration.underline,
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ),
                                        ],
                                        const SizedBox(height: 12),
                                        const Text('Enter 6-digit OTP', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                                        const SizedBox(height: 8),
                                        TextField(
                                          controller: _otpController,
                                          keyboardType: TextInputType.number,
                                          maxLength: 6,
                                          autofocus: true,
                                          textAlign: TextAlign.center,
                                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: 10),
                                          decoration: InputDecoration(
                                            hintText: '••••••',
                                            counterText: '',
                                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                            enabledBorder: OutlineInputBorder(
                                              borderRadius: BorderRadius.circular(12),
                                              borderSide: const BorderSide(color: AppColors.border),
                                            ),
                                            focusedBorder: OutlineInputBorder(
                                              borderRadius: BorderRadius.circular(12),
                                              borderSide: const BorderSide(color: AppColors.accentViolet, width: 1.6),
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 12),
                                        SizedBox(
                                          height: 48,
                                          child: ElevatedButton(
                                            onPressed: _submitting ? null : _verifyOtpFirst,
                                            style: ElevatedButton.styleFrom(
                                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                            ),
                                            child: Text(_submitting ? 'Verifying...' : 'Verify & Continue'),
                                          ),
                                        ),
                                        Row(
                                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                          children: [
                                            const Flexible(
                                              child: Text(
                                                'Didn’t receive code?',
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                                              ),
                                            ),
                                            TextButton(
                                              onPressed: (_otpCooldown > 0 || _submitting || _resendsRemaining <= 0)
                                                  ? null
                                                  : _sendOtp,
                                              child: Text(
                                                _otpCooldown > 0
                                                    ? 'Resend in ${_otpCooldown}s'
                                                    : _resendsRemaining <= 0
                                                        ? 'Limit reached (15m)'
                                                        : 'Resend OTP ($_resendsRemaining left)',
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                            ),

                            if (_error != null)
                              Container(
                                margin: const EdgeInsets.only(top: 10),
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: AppColors.dangerBg,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Text(
                                  _error!,
                                  style: const TextStyle(fontSize: 12, color: AppColors.danger, fontWeight: FontWeight.w700),
                                ),
                              ),

                            if (appState.allowDemoLogin) ...[
                              // Quick Demo Accounts
                              const Divider(height: 24, color: AppColors.border),
                              const Text(
                                'QUICK DEMO LOGIN (INSTANT TEST)',
                                style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.textMuted, letterSpacing: 0.5),
                              ),
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  Expanded(
                                    child: OutlinedButton(
                                      onPressed: _submitting ? null : () => _tryDemoLogin('user-caller-1'),
                                      style: OutlinedButton.styleFrom(
                                        minimumSize: const Size(0, 38),
                                        padding: const EdgeInsets.symmetric(vertical: 9),
                                        side: const BorderSide(color: AppColors.border),
                                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                      ),
                                      child: const Text('Arjun_99 (Boy)', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: FilledButton.tonal(
                                      onPressed: _submitting ? null : () => _tryDemoLogin('user-host-ml-1'),
                                      style: FilledButton.styleFrom(
                                        minimumSize: const Size(0, 38),
                                        backgroundColor: AppColors.coralBg,
                                        foregroundColor: AppColors.coral,
                                        padding: const EdgeInsets.symmetric(vertical: 9),
                                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                      ),
                                      child: const Text('Nila_M (Girl)', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Clean Trust Pill & Legal Links
                      Center(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.verified_user_outlined, size: 14, color: AppColors.onlineGreen),
                              SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  '100% Private · Verified Hosts · Trust Protected',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          const Text(
                            'By continuing, you confirm 18+ and agree to our ',
                            style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                          ),
                          InkWell(
                            onTap: () => _showLegalModal('terms'),
                            child: const Text(
                              'Terms of Use',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: AppColors.accentViolet,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                          const Text(' & ', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                          InkWell(
                            onTap: () => _showLegalModal('privacy'),
                            child: const Text(
                              'Privacy Policy',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: AppColors.accentViolet,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Center(
                        child: TextButton(
                          onPressed: _openAppealDialog,
                          style: TextButton.styleFrom(
                            minimumSize: Size.zero,
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: const Text(
                            'Account suspended? Submit moderation appeal',
                            style: TextStyle(fontSize: 11, color: AppColors.textMuted, decoration: TextDecoration.underline),
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // Modern Redesigned Bottom Feature Showcase Card (sharper 14px radius, sleek light + plum accent)
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.border),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.primaryPlum.withValues(alpha: 0.03),
                              blurRadius: 14,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Row(
                                    children: [
                                      Container(
                                        width: 8,
                                        height: 8,
                                        decoration: const BoxDecoration(color: AppColors.onlineGreen, shape: BoxShape.circle),
                                      ),
                                      const SizedBox(width: 6),
                                      const Flexible(
                                        child: Text(
                                          "Who's on your wave?",
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: AppColors.softViolet,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    'Malayalam + ${max(1, appState.languages.length - 1)}',
                                    style: const TextStyle(color: AppColors.accentVioletDark, fontSize: 10.5, fontWeight: FontWeight.w800),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            _ModernFeatureTile(
                              icon: Icons.timer_outlined,
                              iconBg: AppColors.softViolet,
                              iconColor: AppColors.accentViolet,
                              title: '${appState.rates.freeVibeCheckSeconds}s Free Vibe Check',
                              description: '0 hearts charged in first ${appState.rates.freeVibeCheckSeconds}s; ${appState.rates.audioCoinsPerMin} hearts/min after.',
                            ),
                            const SizedBox(height: 8),
                            const _ModernFeatureTile(
                              icon: Icons.visibility_off_outlined,
                              iconBg: AppColors.softViolet,
                              iconColor: AppColors.accentViolet,
                              title: 'Two-Party Consent Video',
                              description: 'Zero camera frames sent until both agree to reveal.',
                            ),
                            const SizedBox(height: 8),
                            const _ModernFeatureTile(
                              icon: Icons.verified_outlined,
                              iconBg: AppColors.coralBg,
                              iconColor: AppColors.coral,
                              title: 'Hosts Earn Safely',
                              description: 'Women join free & verified hosts earn INR rewards per call.',
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _FloatingBuddyChip extends StatelessWidget {
  const _FloatingBuddyChip({
    required this.color,
    required this.borderColor,
    required this.icon,
    required this.iconColor,
    this.size = 40,
  });

  final Color color;
  final Color borderColor;
  final IconData icon;
  final Color iconColor;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: borderColor, width: 1.5),
        boxShadow: [
          BoxShadow(
            color: iconColor.withValues(alpha: 0.12),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      alignment: Alignment.center,
      child: Icon(icon, size: size * 0.48, color: iconColor),
    );
  }
}

class _MiniSparkBadge extends StatelessWidget {
  const _MiniSparkBadge({
    required this.icon,
    required this.color,
    required this.iconColor,
  });

  final IconData icon;
  final Color color;
  final Color iconColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 26,
      height: 26,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      alignment: Alignment.center,
      child: Icon(icon, size: 13, color: iconColor),
    );
  }
}

class _ModernFeatureTile extends StatelessWidget {
  const _ModernFeatureTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.description,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String description;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border.withValues(alpha: 0.7)),
      ),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: iconBg,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 17, color: iconColor),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                const SizedBox(height: 1),
                Text(
                  description,
                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted, height: 1.3),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _GenderChoiceCard extends StatelessWidget {
  const _GenderChoiceCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.selected,
    required this.accent,
    required this.softBg,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final bool selected;
  final Color accent;
  final Color softBg;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? softBg : AppColors.background,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? accent : AppColors.border,
            width: selected ? 1.8 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: selected ? accent : Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  alignment: Alignment.center,
                  child: Icon(
                    icon,
                    size: 18,
                    color: selected ? Colors.white : accent,
                  ),
                ),
                Icon(
                  selected ? Icons.check_circle_rounded : Icons.circle_outlined,
                  size: 18,
                  color: selected ? accent : AppColors.border,
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: selected ? accent : AppColors.primaryPlum,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              subtitle,
              style: const TextStyle(
                fontSize: 11,
                color: AppColors.textMuted,
                height: 1.3,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GoogleLogoMark extends StatelessWidget {
  const _GoogleLogoMark({this.size = 18});

  final double size;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _GoogleLogoPainter(),
    );
  }
}

class _GoogleLogoPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    final stroke = s * 0.20;
    final rect = Rect.fromLTWH(stroke / 2, stroke / 2, s - stroke, s - stroke);
    Paint arcPaint(Color color) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.butt;

    canvas.drawArc(rect, -0.35, 1.55, false, arcPaint(const Color(0xFF4285F4)));
    canvas.drawArc(rect, 1.20, 1.25, false, arcPaint(const Color(0xFF34A853)));
    canvas.drawArc(rect, 2.45, 1.15, false, arcPaint(const Color(0xFFFBBC05)));
    canvas.drawArc(rect, 3.60, 1.95, false, arcPaint(const Color(0xFFEA4335)));

    final barPaint = Paint()
      ..color = const Color(0xFF4285F4)
      ..style = PaintingStyle.fill;
    canvas.drawRect(
      Rect.fromLTWH(s * 0.50, s * 0.41, s * 0.46, stroke * 0.92),
      barPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
