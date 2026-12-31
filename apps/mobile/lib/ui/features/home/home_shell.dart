import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../../data/models/user_profile.dart';
import '../../../l10n/app_localizations.dart';
import '../../core/avatar_art.dart';
import '../../core/widgets.dart';
import '../call/incoming_call_screen.dart';
import '../call/pre_call_screen.dart';
import '../profile/follow_requests_page.dart';
import '../profile/sparks_composer_sheet.dart';
import '../profile/sparks_viewer_page.dart';
import '../profile/user_profile_page.dart';
import 'again_tab.dart';
import 'host_home_tab.dart';
import 'host_kyc_page.dart';
import 'legal_safety_page.dart';
import 'meet_tab.dart';
import 'notifications_page.dart';
import 'pin_favorites_tab.dart';
import 'profile_tab.dart';
import 'wallet_studio_tab.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.appState});

  final AppState appState;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    widget.appState.addListener(_handlePendingTab);
    final initialTab = widget.appState.consumePendingTab();
    if (initialTab != null) {
      _tabIndex = initialTab;
    }
    final initialAction = widget.appState.consumePendingPreviewAction();
    if (initialAction != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _runPreviewAction(initialAction);
      });
    }
  }

  @override
  void dispose() {
    widget.appState.removeListener(_handlePendingTab);
    super.dispose();
  }

  void _handlePendingTab() {
    if (!mounted) return;
    final next = widget.appState.consumePendingTab();
    if (next != null && next != _tabIndex) {
      setState(() => _tabIndex = next);
    }
    final action = widget.appState.consumePendingPreviewAction();
    if (action != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _runPreviewAction(action);
      });
    }
  }

  Future<void> _runPreviewAction(String action) async {
    if (!mounted) return;
    Navigator.of(context).popUntil((route) => route.isFirst);
    final appState = widget.appState;
    final me = appState.me;
    if (me == null) return;

    switch (action) {
      case 'pop_to_root':
        return;
      case 'girl_kyc_form':
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(builder: (_) => HostKycPage(appState: appState)),
        );
        return;
      case 'boy_precall':
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => PreCallMatchingScreen(appState: appState, callType: 'AUDIO'),
          ),
        );
        return;
      case 'boy_host_profile':
        final targetId = appState.hosts.isNotEmpty ? appState.hosts.first.id : 'h-1';
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(builder: (_) => UserProfilePage(appState: appState, userId: targetId)),
        );
        return;
      case 'boy_vibe_viewer':
        final host = appState.hosts.isNotEmpty
            ? appState.hosts.first
            : const PublicProfile(
                id: 'h-1',
                publicHandle: 'KD-2048',
                nickname: 'Nila_M',
                gender: 'FEMALE',
                role: 'HOST',
                languages: ['ml', 'en'],
                moods: ['Chill Talk', 'Films'],
                avatarId: 'av-2',
                bio: 'Friendly listener · Malayalam & English film talks',
                isVerifiedHost: true,
                trustScore: 100,
                isOnline: true,
                isBusy: false,
              );
        final sampleSparks = [
          SparkItem(
            id: 'preview-vibe-1',
            mediaType: 'TEXT',
            caption: 'Evening chaya & Malayalam classic hits! Call me for chill talks ☕🎶',
            bgTone: 'plum',
            expiresAt: DateTime.now().add(const Duration(hours: 20)).toIso8601String(),
            createdAt: DateTime.now().subtract(const Duration(minutes: 25)).toIso8601String(),
            viewedByMe: false,
            reactionCount: 5,
            reactions: const [
              SparkReactionCount(emoji: '❤️', count: 3),
              SparkReactionCount(emoji: '🔥', count: 2),
            ],
          ),
          SparkItem(
            id: 'preview-vibe-2',
            mediaType: 'TEXT',
            caption: 'Free tonight till 11 PM IST — let’s talk cinema!',
            bgTone: 'rose',
            expiresAt: DateTime.now().add(const Duration(hours: 18)).toIso8601String(),
            createdAt: DateTime.now().subtract(const Duration(hours: 2)).toIso8601String(),
            viewedByMe: false,
            reactionCount: 2,
            reactions: const [
              SparkReactionCount(emoji: '😍', count: 2),
            ],
          ),
        ];
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => SparksViewerPage(
              appState: appState,
              host: host,
              sparks: sampleSparks,
            ),
          ),
        );
        return;
      case 'girl_follow_reqs':
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(builder: (_) => FollowRequestsPage(appState: appState)),
        );
        return;
      case 'girl_vibe_composer':
        await showSparksComposerSheet(context, appState);
        return;
      case 'girl_vibe_viewer':
        final selfHost = PublicProfile(
          id: me.id,
          publicHandle: me.publicHandle,
          nickname: me.nickname,
          gender: me.gender,
          role: me.role,
          languages: me.languages,
          moods: me.moods,
          avatarId: me.avatarId,
          bio: me.bio,
          isVerifiedHost: me.isVerifiedHost,
          trustScore: me.trustScore,
          isOnline: me.isOnline,
          isBusy: me.isBusy,
        );
        final mySparks = [
          SparkItem(
            id: 'preview-self-vibe-1',
            mediaType: 'TEXT',
            caption: 'Chaya & Malayalam film music vibes tonight!',
            bgTone: 'plum',
            expiresAt: DateTime.now().add(const Duration(hours: 20)).toIso8601String(),
            createdAt: DateTime.now().subtract(const Duration(hours: 1)).toIso8601String(),
            viewedByMe: true,
            viewCount: 14,
            reactionCount: 6,
            reactions: const [
              SparkReactionCount(emoji: '❤️', count: 4),
              SparkReactionCount(emoji: '🔥', count: 2),
            ],
          ),
        ];
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => SparksViewerPage(
              appState: appState,
              host: selfHost,
              sparks: mySparks,
            ),
          ),
        );
        return;
      case 'notifications':
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => NotificationsPage(
              appState: appState,
              onOpenTab: (idx) {
                if (mounted) setState(() => _tabIndex = idx);
              },
            ),
          ),
        );
        return;
      case 'legal_safety':
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(builder: (_) => const LegalSafetyPage()),
        );
        return;
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    return ListenableBuilder(
      listenable: appState,
      builder: (context, _) {
        final me = appState.me;
        if (me == null) return const SizedBox.shrink();

    final isFemale = me.isFemale;
    if (appState.incomingCall != null && !CareNloveIncomingOverlayScope.isProvidedAbove(context)) {
      return IncomingCallScreen(
        appState: appState,
        call: appState.incomingCall!,
        isFemale: isFemale,
      );
    }

    final l10n = AppLocalizations.of(context);
    final onlineFavCount = appState.favorites.where((f) => f.isOnline).length;
    final firstLabel = isFemale ? (l10n?.tabGoLive ?? 'Go Live') : (l10n?.tabHostLive ?? 'Host Live');
    final secondLabel = l10n?.tabCalls ?? 'Calls';
    final thirdLabel = isFemale ? (l10n?.tabPin ?? 'Pin') : (l10n?.tabFavs ?? 'Favs');
    final fourthLabel = isFemale ? (l10n?.tabEarnings ?? 'Earnings') : (l10n?.tabWallet ?? 'Wallet');
    final fifthLabel = l10n?.tabMe ?? 'Me';

    final navItems = [
      (icon: isFemale ? Icons.podcasts_rounded : Icons.graphic_eq_rounded, label: firstLabel, badge: 0),
      (icon: isFemale ? Icons.call_received_rounded : Icons.history_rounded, label: secondLabel, badge: 0),
      (icon: isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded, label: thirdLabel, badge: onlineFavCount),
      (icon: isFemale ? Icons.payments_rounded : Icons.account_balance_wallet_rounded, label: fourthLabel, badge: 0),
      (icon: Icons.person_rounded, label: fifthLabel, badge: 0),
    ];

    final pages = [
      isFemale
          ? HostHomeTab(
              appState: appState,
              onOpenCallsTab: () => setState(() => _tabIndex = 1),
              onOpenPinTab: () => setState(() => _tabIndex = 2),
              onOpenEarningsTab: () => setState(() => _tabIndex = 3),
              onOpenProfileTab: () => setState(() => _tabIndex = 4),
            )
          : MeetTab(appState: appState, onOpenWalletTab: () => setState(() => _tabIndex = 3)),
      AgainTab(appState: appState),
      PinFavoritesTab(appState: appState, onOpenAgainTab: () => setState(() => _tabIndex = 1)),
      WalletStudioTab(appState: appState),
      ProfileTab(
        appState: appState,
        onOpenMeetTab: () => setState(() => _tabIndex = 0),
        onOpenAgainTab: () => setState(() => _tabIndex = 1),
        onOpenFavsTab: () => setState(() => _tabIndex = 2),
        onOpenWalletTab: () => setState(() => _tabIndex = 3),
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 720;

        return Scaffold(
          backgroundColor: AppColors.background,
          floatingActionButton: isFemale && me.isVerifiedHost && _tabIndex == 0
              ? FloatingActionButton.extended(
                  onPressed: () => showSparksComposerSheet(context, appState),
                  backgroundColor: AppColors.accentViolet,
                  foregroundColor: Colors.white,
                  elevation: 4,
                  icon: const Icon(Icons.auto_awesome_rounded, size: 19),
                  label: const Text(
                    'Post Vibe',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
                  ),
                )
              : null,
          floatingActionButtonLocation: FloatingActionButtonLocation.endFloat,
          appBar: AppBar(
            backgroundColor: Colors.white,
            surfaceTintColor: Colors.transparent,
            titleSpacing: 10,
            bottom: const PreferredSize(
              preferredSize: Size.fromHeight(1),
              child: Divider(height: 1, color: AppColors.border),
            ),
            title: const CareNloveBrandHeader(iconSize: 28, fontSize: 15.5),
            actions: [
              if (isFemale)
                Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () {
                      if (!me.isVerifiedHost) {
                        Navigator.of(context).push<void>(
                          MaterialPageRoute<void>(
                            builder: (_) => HostKycPage(appState: appState),
                          ),
                        );
                        return;
                      }
                      appState.toggleOnlinePresence();
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                      decoration: BoxDecoration(
                        color: !me.isVerifiedHost
                            ? Colors.white
                            : me.isOnline
                                ? AppColors.mintBg
                                : AppColors.dangerBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: !me.isVerifiedHost
                              ? AppColors.accentViolet.withValues(alpha: 0.35)
                              : me.isOnline
                                  ? AppColors.onlineGreen.withValues(alpha: 0.55)
                                  : AppColors.danger.withValues(alpha: 0.55),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 7,
                            height: 7,
                            decoration: BoxDecoration(
                              color: !me.isVerifiedHost
                                  ? AppColors.accentViolet
                                  : me.isOnline
                                      ? AppColors.onlineGreen
                                      : AppColors.danger,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            !me.isVerifiedHost
                                ? 'KYC Pending'
                                : me.isOnline
                                    ? 'Online'
                                    : 'Offline',
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: !me.isVerifiedHost
                                  ? AppColors.accentVioletDark
                                  : me.isOnline
                                      ? AppColors.mintDark
                                      : AppColors.danger,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                )
              else
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () => setState(() => _tabIndex = 3),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: AppColors.coralBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.coral.withValues(alpha: 0.35)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.favorite_rounded, size: 14, color: AppColors.coral),
                          const SizedBox(width: 4),
                          Text(
                            '${me.coinBalance} ♥',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryPlum,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(right: 4),
                child: InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: () => appState.setAppLocale(appState.locale.languageCode == 'ml' ? 'en' : 'ml'),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      appState.locale.languageCode == 'ml' ? 'മല' : 'EN',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                      ),
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.only(right: 2),
                child: IconButton(
                  tooltip: 'Alerts & Activity',
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                  onPressed: () {
                    Navigator.of(context).push<void>(
                      MaterialPageRoute<void>(
                        builder: (_) => NotificationsPage(
                          appState: appState,
                          onOpenTab: (i) => setState(() => _tabIndex = i),
                        ),
                      ),
                    );
                  },
                  icon: Badge(
                    isLabelVisible: appState.actionableAlertCount > 0,
                    backgroundColor: AppColors.coral,
                    label: Text('${appState.actionableAlertCount}'),
                    child: const Icon(
                      Icons.notifications_none_rounded,
                      color: AppColors.primaryPlum,
                      size: 21,
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.only(right: 10),
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () => setState(() => _tabIndex = 4),
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.35), width: 1.5),
                    ),
                    child: AvatarArt(avatarId: me.avatarId, nickname: me.nickname, size: 28),
                  ),
                ),
              ),
            ],
          ),
          body: SafeArea(
            top: false,
            child: Column(
              children: [
                if (appState.activeCall != null && appState.callMinimized)
                  Material(
                    color: AppColors.mint,
                    child: InkWell(
                      onTap: appState.expandActiveCall,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
                        child: Row(
                          children: [
                            const Icon(Icons.graphic_eq_rounded, size: 17, color: Colors.white),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'In call with ${appState.activeCall!.peer.nickname} · ${(appState.activeCallElapsedSeconds ~/ 60).toString().padLeft(2, '0')}:${(appState.activeCallElapsedSeconds % 60).toString().padLeft(2, '0')} · Tap to return',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            InkWell(
                              borderRadius: BorderRadius.circular(999),
                              onTap: appState.hangupActiveCall,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.danger,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Text(
                                  'End',
                                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                if (appState.bannerNotice != null)
                  Container(
                    width: double.infinity,
                    color: AppColors.softViolet,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    child: Row(
                      children: [
                        const Icon(Icons.notifications_active_rounded, size: 16, color: AppColors.accentViolet),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            appState.bannerNotice!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.accentVioletDark,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                Expanded(
                  child: wide
                      ? Row(
                          children: [
                            NavigationRail(
                              selectedIndex: _tabIndex,
                              onDestinationSelected: (i) => setState(() => _tabIndex = i),
                              labelType: NavigationRailLabelType.all,
                              destinations: [
                                NavigationRailDestination(
                                  icon: Icon(isFemale ? Icons.podcasts_rounded : Icons.graphic_eq_rounded),
                                  label: Text(firstLabel),
                                ),
                                NavigationRailDestination(
                                  icon: Icon(isFemale ? Icons.call_received_rounded : Icons.history_rounded),
                                  label: Text(secondLabel),
                                ),
                                NavigationRailDestination(
                                  icon: Icon(isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded),
                                  label: Text(thirdLabel),
                                ),
                                NavigationRailDestination(
                                  icon: Icon(isFemale ? Icons.payments_rounded : Icons.account_balance_wallet_rounded),
                                  label: Text(fourthLabel),
                                ),
                                NavigationRailDestination(icon: const Icon(Icons.person_rounded), label: Text(fifthLabel)),
                              ],
                            ),
                            const VerticalDivider(width: 1),
                            Expanded(child: pages[_tabIndex]),
                          ],
                        )
                      : pages[_tabIndex],
                ),
              ],
            ),
          ),
          bottomNavigationBar: wide
              ? null
              : SafeArea(
                  top: false,
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(12, 4, 12, 10),
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: AppColors.border),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primaryPlum.withValues(alpha: 0.08),
                          blurRadius: 20,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      children: List.generate(navItems.length, (i) {
                        final item = navItems[i];
                        final active = _tabIndex == i;
                        return Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(18),
                            onTap: () => setState(() => _tabIndex = i),
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 160),
                              padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 2),
                              decoration: BoxDecoration(
                                color: active ? AppColors.softViolet : Colors.transparent,
                                borderRadius: BorderRadius.circular(18),
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Badge(
                                    isLabelVisible: item.badge > 0,
                                    backgroundColor: AppColors.coral,
                                    label: Text('${item.badge}'),
                                    child: Icon(
                                      item.icon,
                                      size: 21,
                                      color: active ? AppColors.accentViolet : AppColors.textMuted,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    item.label,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                                      color: active ? AppColors.accentViolet : AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      }),
                    ),
                  ),
                ),
        );
      },
    );
      },
    );
  }
}
