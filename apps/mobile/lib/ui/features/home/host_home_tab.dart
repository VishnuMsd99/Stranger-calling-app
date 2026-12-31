import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../../data/models/profile_social_models.dart';
import '../../../data/models/user_profile.dart';
import '../../../l10n/app_localizations.dart';
import '../../core/avatar_art.dart';
import '../profile/follow_requests_page.dart';
import '../profile/sparks_composer_sheet.dart';
import '../profile/sparks_viewer_page.dart';
import '../profile/user_profile_page.dart';
import 'host_kyc_page.dart';

/// Dedicated Home ("Go Live") screen for Female Hosts.
/// Hosts do not browse other female hosts; instead they toggle availability,
/// monitor live earnings & streak progress, check pinned callers, and preview their host card.
class HostHomeTab extends StatelessWidget {
  const HostHomeTab({
    super.key,
    required this.appState,
    required this.onOpenCallsTab,
    required this.onOpenPinTab,
    required this.onOpenEarningsTab,
    required this.onOpenProfileTab,
  });

  final AppState appState;
  final VoidCallback onOpenCallsTab;
  final VoidCallback onOpenPinTab;
  final VoidCallback onOpenEarningsTab;
  final VoidCallback onOpenProfileTab;

  @override
  Widget build(BuildContext context) {
    final me = appState.me!;
    final l10n = AppLocalizations.of(context);
    final summary = appState.walletSummary;
    final onlineFavs = appState.favorites.where((f) => f.isOnline).toList();
    final isVerified = me.isVerifiedHost;
    final isLive = isVerified && me.isOnline && !me.isBusy;
    final todayMins = summary?.dailyStreak?.todayMinutes ?? 0;
    final targetMins = summary?.dailyStreak?.targetMinutes ?? 240;
    final streakRatio = (todayMins / (targetMins > 0 ? targetMins : 240)).clamp(0.0, 1.0);

    return RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 98),
        children: [
          // Header
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Welcome, ${me.nickname}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      isVerified
                          ? '${me.publicHandle} · Verified Host Desk'
                          : '${me.publicHandle} · ${l10n?.verificationPending ?? 'Verification Pending'}',
                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: isVerified || me.kycStatus == 'APPROVED' ? AppColors.mintBg : AppColors.softViolet,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  isVerified || me.kycStatus == 'APPROVED'
                      ? 'KYC Verified'
                      : me.kycStatus == 'PENDING'
                          ? 'Pending Approval'
                          : 'KYC: ${me.kycStatus}',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: isVerified || me.kycStatus == 'APPROVED' ? AppColors.mintDark : AppColors.accentViolet,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          // Primary Go Live Card OR Verification Pending Gate
          if (!isVerified)
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [AppColors.darkCallBg, Color(0xFF331B66), Color(0xFF5B21B6)],
                ),
                borderRadius: BorderRadius.circular(24),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.accentViolet.withValues(alpha: 0.25),
                    blurRadius: 20,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(
                                  color: me.kycStatus == 'PENDING' ? const Color(0xFFFBBF24) : const Color(0xFF34D399),
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  l10n?.verificationPending ?? 'Welcome Host · Quick Setup',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w800),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text(
                        '100% Private',
                        style: TextStyle(color: Color(0xFF6EE7B7), fontSize: 11.5, fontWeight: FontWeight.w800),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Text(
                    me.kycStatus == 'PENDING'
                        ? (l10n?.pendingApprovalTitle ?? 'Verification Pending · Admin Approval')
                        : (l10n?.completeKycTitle ?? 'Start Earning from Home in 1 Minute'),
                    style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w800, height: 1.2),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    me.kycStatus == 'PENDING'
                        ? (l10n?.pendingApprovalSubtitle ??
                            'Your voice sample is under quick Admin review. Once approved, Go Online to start earning immediately.')
                        : (l10n?.completeKycSubtitle ??
                            'Record just a 5–15s voice sample to unlock Host Live. Your phone number & real identity stay 100% private.'),
                    style: const TextStyle(color: Color(0xFFE9E2FF), fontSize: 13, height: 1.45),
                  ),
                  const SizedBox(height: 14),
                  // 3-Step Fast Voice Verification Strip
                  const Row(
                    children: [
                      Expanded(
                        child: _KycStepChip(numLabel: '1', text: 'Voice'),
                      ),
                      SizedBox(width: 6),
                      Expanded(
                        child: _KycStepChip(numLabel: '2', text: 'Review'),
                      ),
                      SizedBox(width: 6),
                      Expanded(
                        child: _KycStepChip(numLabel: '3', text: 'Go Live'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
                    ),
                    child: const Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('Audio Rate', style: TextStyle(color: Color(0xFFD6CEEB), fontSize: 11, fontWeight: FontWeight.w600)),
                                  SizedBox(height: 2),
                                  Text('₹4 – ₹5/min', style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800)),
                                  Text('12–6 AM Night ₹5', style: TextStyle(color: Color(0xFF6EE7B7), fontSize: 10.5, fontWeight: FontWeight.w700)),
                                ],
                              ),
                            ),
                            SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('Video Rate', style: TextStyle(color: Color(0xFFD6CEEB), fontSize: 11, fontWeight: FontWeight.w600)),
                                  SizedBox(height: 2),
                                  Text('₹16 / min', style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800)),
                                  Text('Opt-in anytime', style: TextStyle(color: Color(0xFFD6CEEB), fontSize: 10.5, fontWeight: FontWeight.w600)),
                                ],
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 10),
                        Divider(height: 1, color: Colors.white24),
                        SizedBox(height: 8),
                        Row(
                          children: [
                            Icon(Icons.trending_up_rounded, size: 15, color: Color(0xFF6EE7B7)),
                            SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                'Talk 1 hr/day · Earn ₹7,200 – ₹18,000+/month straight to UPI',
                                style: TextStyle(color: Color(0xFFECFDF5), fontSize: 11.5, fontWeight: FontWeight.w700),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: SizedBox(
                          height: 48,
                          child: ElevatedButton.icon(
                            onPressed: () {
                              if (me.kycStatus == 'PENDING') {
                                appState.refreshAll();
                              } else {
                                Navigator.of(context).push<void>(
                                  MaterialPageRoute<void>(
                                    builder: (_) => HostKycPage(appState: appState),
                                  ),
                                );
                              }
                            },
                            style: ElevatedButton.styleFrom(
                              backgroundColor: Colors.white,
                              foregroundColor: AppColors.primaryPlum,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                            ),
                            icon: Icon(
                              me.kycStatus == 'PENDING' ? Icons.refresh_rounded : Icons.mic_rounded,
                              size: 19,
                            ),
                            label: Text(
                              me.kycStatus == 'PENDING'
                                  ? (l10n?.refreshStatus ?? 'Refresh Approval Status')
                                  : (l10n?.completeKycBtn ?? 'Record Voice & Unlock Earnings'),
                              style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (me.kycStatus == 'PENDING') ...[
                    const SizedBox(height: 8),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        onPressed: () {
                          Navigator.of(context).push<void>(
                            MaterialPageRoute<void>(
                              builder: (_) => HostKycPage(appState: appState),
                            ),
                          );
                        },
                        style: TextButton.styleFrom(foregroundColor: const Color(0xFFE9E2FF)),
                        child: const Text('Update voice or KYC details', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  ],
                ],
              ),
            )
          else
            Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: isLive
                    ? const [Color(0xFF064E3B), Color(0xFF059669)]
                    : const [Color(0xFF4C0519), Color(0xFFBE123C)],
              ),
              borderRadius: BorderRadius.circular(22),
              boxShadow: [
                BoxShadow(
                  color: (isLive ? AppColors.onlineGreen : AppColors.danger).withValues(alpha: 0.22),
                  blurRadius: 18,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Flexible(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: (isLive ? AppColors.onlineGreen : AppColors.danger).withValues(alpha: 0.26),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: isLive ? const Color(0xFF34D399) : const Color(0xFFFDA4AF),
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: BoxDecoration(
                                color: isLive ? const Color(0xFF34D399) : const Color(0xFFFB7185),
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                isLive ? 'Online · Receiving Calls' : 'Offline Mode',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Icon(
                      isLive ? Icons.podcasts_rounded : Icons.bedtime_rounded,
                      color: Colors.white70,
                      size: 22,
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(
                  isLive
                      ? 'You are live on CareNlove'
                      : 'Go live to start receiving calls',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  isLive
                      ? 'Callers in ${me.languages.join(", ").toUpperCase()} can ring you now. First ${appState.rates.freeVibeCheckSeconds}s are free intro.'
                      : 'Toggle online whenever you are free to chat. Decline or report any call anytime.',
                  style: const TextStyle(color: Color(0xFFE2E8F0), fontSize: 12, height: 1.4),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton.icon(
                    onPressed: () => appState.toggleOnlinePresence(),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: isLive ? const Color(0xFF047857) : const Color(0xFFBE123C),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    icon: Icon(isLive ? Icons.pause_circle_outline_rounded : Icons.podcasts_rounded, size: 20),
                    label: Text(
                      isLive ? 'Go Offline' : 'Go Online Now',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Call Mode Controls (Audio / Video ON-OFF — initially both ON)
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
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Incoming Call Modes',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
                      decoration: BoxDecoration(
                        color: (!me.acceptsAudio || !me.acceptsVideo) ? AppColors.coralBg : AppColors.softViolet,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        me.acceptsAudio && me.acceptsVideo
                            ? 'Audio & Video'
                            : me.acceptsVideo
                                ? 'Video Only'
                                : 'Audio Only',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: (!me.acceptsAudio || !me.acceptsVideo) ? AppColors.coral : AppColors.accentVioletDark,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  isVerified
                      ? 'Choose which calls boys see & can ring right now.'
                      : 'Pre-set Audio/Video modes; calls unlock after Admin verification.',
                  style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                ),
                const SizedBox(height: 10),
                _CallModeToggleTile(
                  icon: Icons.call_rounded,
                  iconColor: AppColors.accentViolet,
                  iconBg: AppColors.softViolet,
                  title: 'Audio Calls',
                  subtitle: me.acceptsAudio ? 'Visible & open for voice calls' : 'Hidden from callers right now',
                  value: me.acceptsAudio,
                  activeColor: AppColors.accentViolet,
                  onChanged: (val) async {
                    final ok = await appState.setHostCallModes(acceptsAudio: val);
                    if (!ok && context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Keep at least Audio or Video enabled, or tap Go Offline.')),
                      );
                    }
                  },
                ),
                const SizedBox(height: 8),
                _CallModeToggleTile(
                  icon: Icons.videocam_rounded,
                  iconColor: AppColors.coral,
                  iconBg: AppColors.coralBg,
                  title: 'Video Calls',
                  subtitle: me.acceptsVideo ? 'Visible · Mutual reveal video' : 'Hidden from callers right now',
                  value: me.acceptsVideo,
                  activeColor: AppColors.coral,
                  onChanged: (val) async {
                    final ok = await appState.setHostCallModes(acceptsVideo: val);
                    if (!ok && context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Keep at least Audio or Video enabled, or tap Go Offline.')),
                      );
                    }
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Quick Earnings & Streak Summary Row
          Row(
            children: [
              Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: onOpenEarningsTab,
                  child: Container(
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.currency_rupee_rounded, size: 16, color: AppColors.accentViolet),
                            SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                'Payout Balance',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '₹${(me.hostEarningsPaise / 100).toStringAsFixed(2)}',
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryPlum,
                            fontFeatures: AppColors.tabularFigures,
                          ),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Tap to withdraw UPI →',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.accentViolet),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: onOpenEarningsTab,
                  child: Container(
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.local_fire_department_rounded, size: 16, color: AppColors.coral),
                            SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                'Daily Bonus',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '$todayMins / ${targetMins}m',
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryPlum,
                            fontFeatures: AppColors.tabularFigures,
                          ),
                        ),
                        const SizedBox(height: 6),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: LinearProgressIndicator(
                            value: streakRatio,
                            minHeight: 6,
                            backgroundColor: AppColors.mintBg,
                            valueColor: const AlwaysStoppedAnimation<Color>(AppColors.mint),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Girls-Only Private Vibes & Incoming Follow Requests Section
          _HostVibesSection(appState: appState, me: me),
          const SizedBox(height: 14),

          // Host Public Card Preview + Edit Shortcut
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
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Your Caller Card Preview',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: onOpenProfileTab,
                      style: TextButton.styleFrom(
                        minimumSize: Size.zero,
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Edit Profile', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    AvatarArt(avatarId: me.avatarId, nickname: me.nickname, size: 52),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            me.nickname,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            me.bio.trim().isNotEmpty ? me.bio : 'Add a friendly bio in Edit Profile to attract more calls.',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      decoration: BoxDecoration(color: AppColors.softViolet, borderRadius: BorderRadius.circular(8)),
                      child: Text(
                        'Languages: ${me.languages.map((c) => c.toUpperCase()).join(", ")}',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.accentVioletDark),
                      ),
                    ),
                    if (me.availabilityHours.trim().isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(8)),
                        child: Text(
                          'Hours: ${me.availabilityHours}',
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    const Text(
                      'Boys see:',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                    ),
                    if (me.acceptsAudio)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.accentViolet,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.call_rounded, size: 11, color: Colors.white),
                            SizedBox(width: 4),
                            Text('Audio', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: Colors.white)),
                          ],
                        ),
                      ),
                    if (me.acceptsVideo)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.softViolet,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.45)),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.videocam_rounded, size: 12, color: AppColors.accentViolet),
                            SizedBox(width: 4),
                            Text('Video Call', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark)),
                          ],
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Pinned Callers Online Right Now + Recent Calls Quick Links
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
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          const Icon(Icons.push_pin_rounded, size: 17, color: AppColors.accentViolet),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              'Pinned Callers Online (${onlineFavs.length})',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: onOpenPinTab,
                      style: TextButton.styleFrom(
                        minimumSize: Size.zero,
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Open Pin', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (onlineFavs.isEmpty)
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'No pinned callers online yet. Check Calls to reconnect or pin past callers.',
                          style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: onOpenCallsTab,
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(74, 38),
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                        ),
                        child: const Text('Calls', style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  )
                else
                  SizedBox(
                    height: 76,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: onlineFavs.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                      itemBuilder: (_, idx) {
                        final caller = onlineFavs[idx];
                        return InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () {
                            Navigator.of(context).push<void>(
                              MaterialPageRoute<void>(
                                builder: (_) => UserProfilePage(appState: appState, userId: caller.id),
                              ),
                            );
                          },
                          child: Container(
                            width: 82,
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: AppColors.background,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AppColors.onlineGreen.withValues(alpha: 0.4)),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                AvatarArt(avatarId: caller.avatarId, nickname: caller.nickname, size: 34),
                                const SizedBox(height: 4),
                                Text(
                                  caller.nickname,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Daily & Weekly Personal Earnings Breakdown
          _HostPeriodEarningsCard(
            todayEarningsPaise: summary?.hostStats?.todayEarningsPaise ?? 0,
            weeklyEarningsPaise: summary?.hostStats?.weeklyEarningsPaise ?? 0,
            todayMinutes: summary?.hostStats?.todayMinutes ?? todayMins,
            weeklyMinutes: summary?.hostStats?.weeklyMinutes ?? todayMins,
            onOpenEarningsTab: onOpenEarningsTab,
          ),
          const SizedBox(height: 14),

          // App Top Earners & Voices (Daily / Weekly Switcher)
          _HostToppersCard(
            appState: appState,
            myUserId: me.id,
            myNickname: me.nickname,
            isLive: isLive,
          ),
          const SizedBox(height: 14),

          // Host Safety & Privacy Reminder
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.softViolet.withValues(alpha: 0.65),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.18)),
            ),
            child: const Row(
              children: [
                Icon(Icons.shield_outlined, size: 20, color: AppColors.accentViolet),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Your phone number & UPI ID stay strictly private. Video stays off until Mutual Reveal.',
                    style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.primaryPlum, height: 1.35),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HostPeriodEarningsCard extends StatelessWidget {
  const _HostPeriodEarningsCard({
    required this.todayEarningsPaise,
    required this.weeklyEarningsPaise,
    required this.todayMinutes,
    required this.weeklyMinutes,
    required this.onOpenEarningsTab,
  });

  final int todayEarningsPaise;
  final int weeklyEarningsPaise;
  final int todayMinutes;
  final int weeklyMinutes;
  final VoidCallback onOpenEarningsTab;

  @override
  Widget build(BuildContext context) {
    return Container(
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
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Row(
                  children: [
                    Icon(Icons.trending_up_rounded, size: 18, color: AppColors.onlineGreen),
                    SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        'Your Earnings Progress',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              TextButton(
                onPressed: onOpenEarningsTab,
                style: TextButton.styleFrom(
                  minimumSize: Size.zero,
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: const Text('Statement', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.mintBg,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.onlineGreen.withValues(alpha: 0.2)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Today',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.onlineGreen),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '₹${(todayEarningsPaise / 100).toStringAsFixed(2)}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryPlum,
                          fontFeatures: AppColors.tabularFigures,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${todayMinutes}m talked today',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.softViolet,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.2)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'This Week',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '₹${(weeklyEarningsPaise / 100).toStringAsFixed(2)}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryPlum,
                          fontFeatures: AppColors.tabularFigures,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${weeklyMinutes}m talked (7d)',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HostToppersCard extends StatelessWidget {
  const _HostToppersCard({
    required this.appState,
    required this.myUserId,
    required this.myNickname,
    required this.isLive,
  });

  final AppState appState;
  final String myUserId;
  final String myNickname;
  final bool isLive;

  @override
  Widget build(BuildContext context) {
    final isDaily = appState.leaderboardPeriod == 'daily';
    final entries = isDaily ? appState.dailyLeaderboard : appState.weeklyLeaderboard;
    final myRank = isDaily ? appState.myDailyRank : appState.myWeeklyRank;

    return Container(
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
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Row(
                  children: [
                    Icon(Icons.emoji_events_rounded, size: 18, color: AppColors.coral),
                    SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        'App Top Performers',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _PeriodChip(
                      label: 'Daily',
                      selected: isDaily,
                      onTap: () => appState.setLeaderboardPeriod('daily'),
                    ),
                    _PeriodChip(
                      label: 'Weekly',
                      selected: !isDaily,
                      onTap: () => appState.setLeaderboardPeriod('weekly'),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            isDaily
                ? 'Top hosts across CareNlove today · Ranked by talk mins'
                : 'Top hosts across CareNlove over the last 7 days',
            style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
          ),
          if (myRank != null) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFF5F3FF), Color(0xFFEDE9FE)],
                  begin: Alignment.centerLeft,
                  end: Alignment.centerRight,
                ),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.22)),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.accentViolet,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      '#${myRank.rank}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      myRank.rank == 1
                          ? 'You are #1 ${isDaily ? "today" : "this week"} (${myRank.periodMinutes}m)! Stay live to hold the crown.'
                          : myRank.nextRankGapMinutes > 0
                              ? 'You are #${myRank.rank} · Talk ${myRank.nextRankGapMinutes}m more to reach #${myRank.rank - 1}!'
                              : 'You are #${myRank.rank} ${isDaily ? "today" : "this week"} · ${myRank.periodMinutes}m talked',
                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          if (entries.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.background,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.border),
              ),
              child: Text(
                isLive
                    ? 'You are live! Complete paid calls to climb into Today\'s Top 5 hosts.'
                    : 'Go Online now to climb into Today\'s Top 5 hosts & unlock daily bonus!',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textMuted),
              ),
            )
          else
            Column(
              children: [
                for (final entry in entries.take(5))
                  _LeaderboardHostTile(
                    entry: entry,
                    isMe: entry.id == myUserId || entry.nickname == myNickname,
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

class _PeriodChip extends StatelessWidget {
  const _PeriodChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? AppColors.accentViolet : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : AppColors.textMuted,
          ),
        ),
      ),
    );
  }
}

class _LeaderboardHostTile extends StatelessWidget {
  const _LeaderboardHostTile({
    required this.entry,
    required this.isMe,
  });

  final LeaderboardHostEntry entry;
  final bool isMe;

  @override
  Widget build(BuildContext context) {
    final rankColors = switch (entry.rank) {
      1 => (AppColors.coralBg, AppColors.coral),
      2 => (AppColors.softViolet, AppColors.accentVioletDark),
      3 => (AppColors.background, AppColors.primaryPlum),
      _ => (AppColors.background, AppColors.textMuted),
    };

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      decoration: BoxDecoration(
        color: isMe ? AppColors.softViolet.withValues(alpha: 0.55) : AppColors.background,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isMe ? AppColors.accentViolet.withValues(alpha: 0.45) : AppColors.border,
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 28,
            height: 28,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: rankColors.$1,
              borderRadius: BorderRadius.circular(9),
            ),
            child: Text(
              '#${entry.rank}',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: rankColors.$2,
                fontFeatures: AppColors.tabularFigures,
              ),
            ),
          ),
          const SizedBox(width: 9),
          Stack(
            children: [
              AvatarArt(avatarId: entry.avatarId, nickname: entry.nickname, size: 34),
              if (entry.isOnline)
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 9,
                    height: 9,
                    decoration: BoxDecoration(
                      color: AppColors.onlineGreen,
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 1.5),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        entry.nickname,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryPlum,
                        ),
                      ),
                    ),
                    if (isMe) ...[
                      const SizedBox(width: 5),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(
                          color: AppColors.accentViolet,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Text(
                          'You',
                          style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 1),
                Text(
                  entry.ratingAvg != null
                      ? '${entry.badge} · ★ ${entry.ratingAvg!.toStringAsFixed(1)}'
                      : entry.badge,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                '${entry.periodMinutes}m',
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: AppColors.primaryPlum,
                  fontFeatures: AppColors.tabularFigures,
                ),
              ),
              Text(
                entry.isOnline ? 'Online' : 'Talked',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  color: entry.isOnline ? AppColors.onlineGreen : AppColors.textMuted,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CallModeToggleTile extends StatelessWidget {
  const _CallModeToggleTile({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.activeColor,
    required this.onChanged,
  });

  final IconData icon;
  final Color iconColor;
  final Color iconBg;
  final String title;
  final String subtitle;
  final bool value;
  final Color activeColor;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: value ? activeColor.withValues(alpha: 0.25) : AppColors.border),
      ),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: value ? iconBg : Colors.white,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 17, color: value ? iconColor : AppColors.textMuted),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                Text(
                  subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Switch.adaptive(
            value: value,
            activeTrackColor: activeColor,
            activeThumbColor: Colors.white,
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}

class _KycStepChip extends StatelessWidget {
  const _KycStepChip({required this.numLabel, required this.text});

  final String numLabel;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.11),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 17,
            height: 17,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: Color(0xFF34D399),
              shape: BoxShape.circle,
            ),
            child: Text(
              numLabel,
              style: const TextStyle(color: Color(0xFF064E3B), fontSize: 10.5, fontWeight: FontWeight.w900),
            ),
          ),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}

class _HostVibesSection extends StatefulWidget {
  const _HostVibesSection({required this.appState, required this.me});

  final AppState appState;
  final SelfProfile me;

  @override
  State<_HostVibesSection> createState() => _HostVibesSectionState();
}

class _HostVibesSectionState extends State<_HostVibesSection> {
  List<SparkItem> _mySparks = const [];
  bool _loading = true;
  String? _deletingId;

  @override
  void initState() {
    super.initState();
    unawaited(_loadMySparks());
  }

  Future<void> _loadMySparks() async {
    try {
      final profile = await widget.appState.fetchUserProfile(widget.me.id);
      if (mounted) {
        setState(() {
          _mySparks = profile.sparks;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Uint8List? _tryDecodeDataUri(String uri) {
    try {
      final idx = uri.indexOf(',');
      if (idx <= 0) return null;
      return base64Decode(uri.substring(idx + 1));
    } catch (_) {
      return null;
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

  Future<void> _deleteVibe(SparkItem sp) async {
    setState(() => _deletingId = sp.id);
    try {
      await widget.appState.deleteSpark(sp.id);
      if (mounted) {
        setState(() {
          _mySparks = _mySparks.where((s) => s.id != sp.id).toList();
          _deletingId = null;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Vibe deleted')),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _deletingId = null);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _openViewer(int initialIndex) async {
    final selfHost = PublicProfile(
      id: widget.me.id,
      publicHandle: widget.me.publicHandle,
      nickname: widget.me.nickname,
      gender: widget.me.gender,
      role: widget.me.role,
      languages: widget.me.languages,
      moods: widget.me.moods,
      avatarId: widget.me.avatarId,
      bio: widget.me.bio,
      isVerifiedHost: widget.me.isVerifiedHost,
      trustScore: widget.me.trustScore,
      isOnline: widget.me.isOnline,
      isBusy: widget.me.isBusy,
    );
    await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => SparksViewerPage(
          appState: widget.appState,
          host: selfHost,
          sparks: _mySparks,
          initialIndex: initialIndex,
        ),
      ),
    );
    await _loadMySparks();
  }

  @override
  Widget build(BuildContext context) {
    final mySparkEntry = widget.appState.sparksFeed.where((e) => e.host.id == widget.me.id).toList();
    final activeSparksCount = _mySparks.isNotEmpty
        ? _mySparks.length
        : (mySparkEntry.isNotEmpty ? mySparkEntry.first.activeCount : 0);
    final pendingReqs = widget.appState.pendingFollowRequestsCount;

    return Container(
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
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Row(
                  children: [
                    Icon(Icons.auto_awesome_rounded, size: 18, color: AppColors.accentViolet),
                    SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        'My Vibes & Requests',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryPlum,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
                decoration: BoxDecoration(
                  color: pendingReqs > 0 ? AppColors.coralBg : AppColors.softViolet,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  pendingReqs > 0 ? '$pendingReqs Requests' : '$activeSparksCount Active',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w800,
                    color: pendingReqs > 0 ? AppColors.coral : AppColors.accentVioletDark,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          const Text(
            'Post 24h private Vibes (mood, voice, photo or 60s video). Tap a Vibe to view or delete it anytime.',
            style: TextStyle(fontSize: 11.5, color: AppColors.textMuted, height: 1.35),
          ),
          const SizedBox(height: 12),

          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: LinearProgressIndicator(minHeight: 3),
            )
          else if (_mySparks.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              decoration: BoxDecoration(
                color: AppColors.background,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.border),
              ),
              child: const Row(
                children: [
                  Icon(Icons.auto_awesome_outlined, size: 18, color: AppColors.accentViolet),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'No active Vibes yet — tap Add Vibe to share one with approved followers.',
                      style: TextStyle(fontSize: 11.5, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            )
          else
            SizedBox(
              height: 124,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _mySparks.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (_, idx) {
                  final sp = _mySparks[idx];
                  final imgBytes = (sp.mediaType == 'IMAGE' && sp.mediaUrl != null)
                      ? _tryDecodeDataUri(sp.mediaUrl!)
                      : null;
                  final deleting = _deletingId == sp.id;
                  return InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => _openViewer(idx),
                    child: Container(
                      width: 124,
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: _bgGradient(sp.bgTone),
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (imgBytes != null)
                            Opacity(
                              opacity: 0.48,
                              child: Image.memory(imgBytes, fit: BoxFit.cover),
                            ),
                          Padding(
                            padding: const EdgeInsets.all(10),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Icon(
                                      sp.mediaType == 'AUDIO'
                                          ? Icons.mic_rounded
                                          : sp.mediaType == 'VIDEO'
                                              ? Icons.videocam_rounded
                                              : sp.mediaType == 'IMAGE'
                                                  ? Icons.photo_rounded
                                                  : Icons.auto_awesome_rounded,
                                      size: 16,
                                      color: Colors.white,
                                    ),
                                    InkWell(
                                      onTap: deleting ? null : () => _deleteVibe(sp),
                                      borderRadius: BorderRadius.circular(999),
                                      child: Container(
                                        padding: const EdgeInsets.all(4),
                                        decoration: BoxDecoration(
                                          color: Colors.black.withValues(alpha: 0.35),
                                          shape: BoxShape.circle,
                                        ),
                                        child: deleting
                                            ? const SizedBox(
                                                width: 13,
                                                height: 13,
                                                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                              )
                                            : const Icon(Icons.delete_outline_rounded, size: 14, color: Colors.white),
                                      ),
                                    ),
                                  ],
                                ),
                                const Spacer(),
                                Text(
                                  sp.caption.isNotEmpty
                                      ? sp.caption
                                      : (sp.mediaType == 'AUDIO'
                                          ? 'Voice Vibe'
                                          : sp.mediaType == 'VIDEO'
                                              ? '60s Video'
                                              : sp.mediaType == 'IMAGE'
                                                  ? 'Photo Vibe'
                                                  : 'Mood Vibe'),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  '👁 ${sp.viewCount ?? 0} · ❤️ ${sp.reactionCount}',
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.9),
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),

          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: () async {
                    final posted = await showSparksComposerSheet(context, widget.appState);
                    if (posted == true) await _loadMySparks();
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.accentViolet,
                    minimumSize: const Size(0, 42),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: const Icon(Icons.add_circle_outline_rounded, size: 17),
                  label: const Text('Add Vibe', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () async {
                    await Navigator.of(context).push<void>(
                      MaterialPageRoute<void>(
                        builder: (_) => FollowRequestsPage(appState: widget.appState),
                      ),
                    );
                    await _loadMySparks();
                  },
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(0, 42),
                    side: BorderSide(
                      color: pendingReqs > 0 ? AppColors.coral : AppColors.border,
                    ),
                    foregroundColor: pendingReqs > 0 ? AppColors.coral : AppColors.primaryPlum,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: const Icon(Icons.person_add_alt_1_rounded, size: 17),
                  label: Text(
                    pendingReqs > 0 ? 'Requests ($pendingReqs)' : 'Followers',
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filledTonal(
                onPressed: () async {
                  await Navigator.of(context).push<void>(
                    MaterialPageRoute<void>(
                      builder: (_) => UserProfilePage(appState: widget.appState, userId: widget.me.id),
                    ),
                  );
                  await _loadMySparks();
                },
                tooltip: 'My Public Profile',
                icon: const Icon(Icons.account_circle_outlined, size: 20),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
