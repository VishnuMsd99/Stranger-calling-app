import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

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

class _AuthScreenState extends State<AuthScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();

  String? _selectedGender;
  bool _confirmed18Plus = false;
  bool _otpSent = false;
  String? _devOtpHint;
  bool _submitting = false;
  int _otpCooldown = 0;
  Timer? _cooldownTimer;
  String? _error;

  @override
  void dispose() {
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
        });
      }
    } catch (err) {
      if (mounted) setState(() => _error = err.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _openIdentityStep() async {
    final code = _otpController.text.trim();
    if (code.length < 4) {
      setState(() => _error = 'Enter the 6-digit OTP.');
      return;
    }
    setState(() => _error = null);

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
                await widget.appState.completeOtpLogin(
                  phone: _normalizedPhone(),
                  code: code,
                  gender: pickedGender,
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
                            accent: AppColors.mint,
                            softBg: AppColors.mintBg,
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
                          color: is18Plus ? AppColors.mintBg : AppColors.background,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: is18Plus ? AppColors.mint : AppColors.border,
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
                              color: is18Plus ? AppColors.mint : AppColors.textMuted,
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
                ? 'You must be 18+ to use Webtooliner. Zero tolerance for nudity, sexual solicitation, underage users, or sharing private phone/UPI numbers in public chat.'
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

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: SingleChildScrollView(
          child: ResponsiveCenterBox(
            maxWidth: 460,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Top Brand Header centered matching Web
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: const BoxDecoration(
                        color: AppColors.coral,
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: const Icon(Icons.graphic_eq_rounded, color: Colors.white, size: 20),
                    ),
                    const SizedBox(width: 10),
                    const Text(
                      'Webtooliner',
                      style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                    ),
                  ],
                ),
                const SizedBox(height: 10),

                // 18+ Private Voice & Consent Video Pill
                Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.softViolet,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.lock_outline_rounded, size: 14, color: AppColors.accentViolet),
                        SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            '18+ Private Voice & Consent Video',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),

                // Quick Login Card ON TOP (Matching Website Layout)
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(26),
                    border: Border.all(color: AppColors.border),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primaryPlum.withValues(alpha: 0.04),
                        blurRadius: 18,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Quick login',
                            style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.softViolet,
                              borderRadius: BorderRadius.circular(999),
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
                        'Your mobile number stays private for verification only.',
                        style: TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.4),
                      ),
                      const SizedBox(height: 16),

                      if (!_otpSent) ...[
                        const Text(
                          'Mobile number',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          decoration: BoxDecoration(
                            color: AppColors.background,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                                decoration: const BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.horizontal(left: Radius.circular(15)),
                                  border: Border(right: BorderSide(color: AppColors.border)),
                                ),
                                child: const Text(
                                  '+91',
                                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                ),
                              ),
                              Expanded(
                                child: TextField(
                                  controller: _phoneController,
                                  keyboardType: TextInputType.phone,
                                  maxLength: 10,
                                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, letterSpacing: 0.5),
                                  decoration: const InputDecoration(
                                    hintText: 'Enter your phone number',
                                    hintStyle: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w500,
                                      letterSpacing: 0,
                                      color: AppColors.textMuted,
                                    ),
                                    isDense: true,
                                    contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 14),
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

                        ElevatedButton(
                          onPressed: _submitting ? null : _sendOtp,
                          child: Text(_submitting ? 'Sending OTP...' : 'Get OTP'),
                        ),
                      ] else ...[
                        // OTP Verification View matching web
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: AppColors.background,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text('OTP SENT TO', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.textMuted)),
                                    Text(_normalizedPhone(), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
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
                            onTap: () => setState(() {
                              _otpController.text = _devOtpHint!;
                              _error = null;
                            }),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              decoration: BoxDecoration(
                                color: AppColors.mintBg,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Flexible(
                                    child: Text(
                                      'Test OTP ready: $_devOtpHint',
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.mint),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  const Text('Tap to fill', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.mint, decoration: TextDecoration.underline)),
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
                          decoration: const InputDecoration(hintText: '••••••', counterText: ''),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: _submitting ? null : _openIdentityStep,
                          child: const Text('Continue'),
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
                              onPressed: (_otpCooldown > 0 || _submitting) ? null : _sendOtp,
                              child: Text(_otpCooldown > 0 ? 'Resend in ${_otpCooldown}s' : 'Resend OTP'),
                            ),
                          ],
                        ),
                      ],

                      if (_error != null)
                        Container(
                          margin: const EdgeInsets.only(top: 10),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.dangerBg,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            _error!,
                            style: const TextStyle(fontSize: 12, color: AppColors.danger, fontWeight: FontWeight.w700),
                          ),
                        ),

                      // Quick Demo Accounts matching web card footer
                      const Divider(height: 28),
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
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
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
                                backgroundColor: AppColors.mintBg,
                                foregroundColor: AppColors.mint,
                                padding: const EdgeInsets.symmetric(vertical: 9),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              child: const Text('Nila_M (Girl)', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                            ),
                          ),
                        ],
                      ),

                      // Trust Badge + Terms of Use & Privacy Policy
                      const Divider(height: 20, color: AppColors.border),
                      Center(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                          decoration: BoxDecoration(
                            color: AppColors.mintBg,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.verified_user_outlined, size: 14, color: AppColors.mint),
                              SizedBox(width: 5),
                              Flexible(
                                child: Text(
                                  'All your details are 100% safe and secure',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.mint),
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
                            'By tapping, you confirm you are 18+ and agree to our ',
                            style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                          ),
                          InkWell(
                            onTap: () => _showLegalModal('terms'),
                            child: const Text(
                              'Terms of Use',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentViolet, decoration: TextDecoration.underline),
                            ),
                          ),
                          const Text(' and ', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                          InkWell(
                            onTap: () => _showLegalModal('privacy'),
                            child: const Text(
                              'Privacy Policy',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentViolet, decoration: TextDecoration.underline),
                            ),
                          ),
                          const Text('.', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                        ],
                      ),
                      const SizedBox(height: 6),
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
                    ],
                  ),
                ),
                const SizedBox(height: 14),

                // Feature Highlight Hero Card BELOW Quick Login (Matching Website!)
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppColors.primaryPlum, Color(0xFF472D94)],
                    ),
                    borderRadius: BorderRadius.circular(28),
                  ),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Flexible(
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: const BoxDecoration(color: AppColors.onlineGreen, shape: BoxShape.circle),
                                ),
                                const SizedBox(width: 6),
                                Flexible(
                                  child: Text(
                                    '${appState.rates.freeVibeCheckSeconds}s free intro · Paid after',
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(color: Color(0xFFEFEAFF), fontSize: 11, fontWeight: FontWeight.w700),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.16),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              'Malayalam + ${max(1, appState.languages.length - 1)}',
                              style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      const Text(
                        "Who's on your wave?",
                        style: TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 58,
                            height: 58,
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFC359),
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2.5),
                            ),
                            alignment: Alignment.center,
                            child: const Icon(Icons.headphones_rounded, color: AppColors.primaryPlum, size: 28),
                          ),
                          const Padding(
                            padding: EdgeInsets.symmetric(horizontal: 10),
                            child: Icon(Icons.graphic_eq_rounded, color: Color(0xFFA2F7DE), size: 30),
                          ),
                          Container(
                            width: 58,
                            height: 58,
                            decoration: BoxDecoration(
                              color: const Color(0xFFFF8DAA),
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2.5),
                            ),
                            alignment: Alignment.center,
                            child: const Icon(Icons.headphones_rounded, color: AppColors.primaryPlum, size: 28),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      // Main Feature Highlights stacked vertically (matching web design)
                      _HeroFeatureCard(
                        title: '${appState.rates.freeVibeCheckSeconds}s Free Check',
                        description:
                            '0 coins charged in first ${appState.rates.freeVibeCheckSeconds}s; ${appState.rates.audioCoinsPerMin}c/min after.',
                      ),
                      const SizedBox(height: 10),
                      const _HeroFeatureCard(
                        icon: Icons.visibility_off_outlined,
                        title: 'Consent Video',
                        description: 'Zero camera frames transmitted until both people agree.',
                      ),
                      const SizedBox(height: 10),
                      const _HeroFeatureCard(
                        title: 'Hosts Earn Safely',
                        titleColor: Color(0xFFFFF4B5),
                        description: 'Women join free & verified hosts earn INR rewards per paid call.',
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

class _HeroFeatureCard extends StatelessWidget {
  const _HeroFeatureCard({
    this.icon,
    required this.title,
    this.titleColor = Colors.white,
    required this.description,
  });

  final IconData? icon;
  final String title;
  final Color titleColor;
  final String description;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon != null) ...[
                Icon(icon, size: 14, color: titleColor),
                const SizedBox(width: 6),
              ],
              Text(
                title,
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: titleColor),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            description,
            style: const TextStyle(fontSize: 11, color: Color(0xFFEFEAFF), height: 1.35),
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
