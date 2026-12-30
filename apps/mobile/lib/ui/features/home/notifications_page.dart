import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../profile/follow_requests_page.dart';

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({
    super.key,
    required this.appState,
    required this.onOpenTab,
  });

  final AppState appState;
  final void Function(int tabIndex) onOpenTab;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: appState,
      builder: (context, _) {
        final me = appState.me;
        final isFemale = me?.isFemale ?? false;
        final onlineFavs = appState.favorites.where((f) => f.isOnline).toList();
        final missedCalls = appState.recentCalls
            .where((c) => c.status == 'MISSED' || c.status == 'NO_ANSWER' || c.durationSeconds == 0)
            .take(5)
            .toList();
        final pendingReconnects = appState.reconnects.toList();
        final pushNotices = appState.pushNotices;
        final hasAnnouncement = appState.announcementActive && appState.announcementText.trim().isNotEmpty;
        final needsKyc =
            isFemale && me != null && me.kycStatus != 'APPROVED' && me.kycStatus != 'VERIFIED';
        final pendingFollowReqs = appState.pendingFollowRequestsCount;

        final isEmpty = pushNotices.isEmpty &&
            !hasAnnouncement &&
            pendingFollowReqs == 0 &&
            pendingReconnects.isEmpty &&
            missedCalls.isEmpty &&
            onlineFavs.isEmpty &&
            !needsKyc;

        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            backgroundColor: Colors.white,
            surfaceTintColor: Colors.transparent,
            title: const Text(
              'Alerts & Activity',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
            ),
            actions: [
              if (pushNotices.any((n) => !n.read))
                TextButton(
                  onPressed: appState.markAllNoticesRead,
                  child: const Text(
                    'Mark read',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                  ),
                ),
            ],
            bottom: const PreferredSize(
              preferredSize: Size.fromHeight(1),
              child: Divider(height: 1, color: AppColors.border),
            ),
          ),
          body: SafeArea(
            child: isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 60,
                            height: 60,
                            decoration: const BoxDecoration(
                              color: AppColors.softViolet,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.notifications_none_rounded,
                              size: 30,
                              color: AppColors.accentViolet,
                            ),
                          ),
                          const SizedBox(height: 14),
                          const Text(
                            "You're all caught up",
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            'Missed calls, reconnect invites, online favorites, and payout updates appear here.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (pendingFollowReqs > 0) ...[
                        _NoticeTile(
                          icon: Icons.person_add_alt_1_rounded,
                          iconColor: AppColors.coral,
                          iconBg: AppColors.coralBg,
                          title: '$pendingFollowReqs Pending Follow Request(s)',
                          subtitle: 'View their profile & decide who can see your private Vibes.',
                          badge: 'Follow',
                          onTap: () {
                            Navigator.of(context).push<void>(
                              MaterialPageRoute<void>(
                                builder: (_) => FollowRequestsPage(appState: appState),
                              ),
                            );
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                      if (hasAnnouncement) ...[
                        _NoticeTile(
                          icon: Icons.campaign_rounded,
                          iconColor: AppColors.accentVioletDark,
                          iconBg: AppColors.softViolet,
                          title: 'CareNlove Update',
                          subtitle: appState.announcementText,
                          badge: 'Notice',
                        ),
                        const SizedBox(height: 10),
                      ],
                      if (needsKyc) ...[
                        _NoticeTile(
                          icon: Icons.verified_user_outlined,
                          iconColor: AppColors.mintDark,
                          iconBg: AppColors.mintBg,
                          title: me.kycStatus == 'PENDING' ? 'Host KYC Under Review' : 'Complete Host KYC for Payouts',
                          subtitle: me.kycStatus == 'PENDING'
                              ? 'Your Host verification is being reviewed by the team.'
                              : 'Add your private UPI ID in Earnings to enable weekly payouts (PAN optional).',
                          badge: 'Action',
                          onTap: () {
                            Navigator.of(context).pop();
                            onOpenTab(3);
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                      for (final notice in pushNotices) ...[
                        _NoticeTile(
                          icon: Icons.notifications_active_rounded,
                          iconColor: notice.read ? AppColors.textMuted : AppColors.accentViolet,
                          iconBg: notice.read ? AppColors.background : AppColors.softViolet,
                          title: notice.title,
                          subtitle: notice.body,
                          badge: notice.read ? null : 'New',
                          onTap: () {
                            appState.markAllNoticesRead();
                            if (notice.targetTab != null) {
                              Navigator.of(context).pop();
                              onOpenTab(notice.targetTab!);
                            }
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                      for (final invite in pendingReconnects) ...[
                        _NoticeTile(
                          icon: Icons.sync_rounded,
                          iconColor: AppColors.accentVioletDark,
                          iconBg: AppColors.softViolet,
                          title: 'Reconnect Invite · ${invite.peer.nickname}',
                          subtitle: '${invite.status == 'MUTUAL' ? 'Mutual match ready' : 'Pending invite'} · ${invite.topic}',
                          badge: 'Calls',
                          onTap: () {
                            Navigator.of(context).pop();
                            onOpenTab(1);
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                      for (final host in onlineFavs.take(5)) ...[
                        _NoticeTile(
                          icon: Icons.favorite_rounded,
                          iconColor: AppColors.coral,
                          iconBg: AppColors.coralBg,
                          title: '${host.nickname} is online now',
                          subtitle: host.bio.isNotEmpty ? host.bio : 'Available for a private call',
                          badge: 'Online',
                          onTap: () {
                            Navigator.of(context).pop();
                            onOpenTab(2);
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                      for (final call in missedCalls) ...[
                        _NoticeTile(
                          icon: Icons.call_missed_rounded,
                          iconColor: AppColors.danger,
                          iconBg: AppColors.coralBg,
                          title: isFemale ? 'Missed call · ${call.peer.nickname}' : 'Recent call · ${call.peer.nickname}',
                          subtitle: '${call.callType} · ${call.status == 'MISSED' ? 'Missed call' : 'Unanswered'}',
                          badge: 'Calls',
                          onTap: () {
                            Navigator.of(context).pop();
                            onOpenTab(1);
                          },
                        ),
                        const SizedBox(height: 10),
                      ],
                    ],
                  ),
          ),
        );
      },
    );
  }
}

class _NoticeTile extends StatelessWidget {
  const _NoticeTile({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.title,
    required this.subtitle,
    this.badge,
    this.onTap,
  });

  final IconData icon;
  final Color iconColor;
  final Color iconBg;
  final String title;
  final String subtitle;
  final String? badge;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.border),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(color: iconBg, borderRadius: BorderRadius.circular(12)),
                child: Icon(icon, color: iconColor, size: 20),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                    ),
                  ],
                ),
              ),
              if (badge != null) ...[
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.softViolet,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    badge!,
                    style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
