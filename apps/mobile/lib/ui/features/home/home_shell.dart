import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../core/avatar_art.dart';
import '../call/incoming_call_screen.dart';
import 'again_tab.dart';
import 'host_home_tab.dart';
import 'meet_tab.dart';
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
  Widget build(BuildContext context) {
    final appState = widget.appState;
    return ListenableBuilder(
      listenable: appState,
      builder: (context, _) {
        final me = appState.me;
        if (me == null) return const SizedBox.shrink();

    final isFemale = me.isFemale;
    if (appState.incomingCall != null) {
      return IncomingCallScreen(
        appState: appState,
        call: appState.incomingCall!,
        isFemale: isFemale,
      );
    }

    final onlineFavCount = appState.favorites.where((f) => f.isOnline).length;
    final firstLabel = isFemale ? 'Go Live' : 'Host Live';
    final secondLabel = isFemale ? 'Calls' : 'Again';
    final thirdLabel = isFemale ? 'Pin' : 'Favs';
    final fourthLabel = isFemale ? 'Earnings' : 'Wallet';

    final navItems = [
      (icon: isFemale ? Icons.podcasts_rounded : Icons.graphic_eq_rounded, label: firstLabel, badge: 0),
      (icon: isFemale ? Icons.call_received_rounded : Icons.history_rounded, label: secondLabel, badge: 0),
      (icon: isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded, label: thirdLabel, badge: onlineFavCount),
      (icon: isFemale ? Icons.payments_rounded : Icons.account_balance_wallet_rounded, label: fourthLabel, badge: 0),
      (icon: Icons.person_rounded, label: 'Me', badge: 0),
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
          appBar: AppBar(
            backgroundColor: Colors.white,
            surfaceTintColor: Colors.transparent,
            titleSpacing: 14,
            bottom: const PreferredSize(
              preferredSize: Size.fromHeight(1),
              child: Divider(height: 1, color: AppColors.border),
            ),
            title: Row(
              children: [
                // Modern Coral-to-Violet brand soundwave mark
                Container(
                  width: 34,
                  height: 34,
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppColors.coral, AppColors.accentViolet],
                    ),
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: const Icon(Icons.graphic_eq_rounded, color: Colors.white, size: 19),
                ),
                const SizedBox(width: 9),
                const Flexible(
                  child: Text(
                    'Webtooliner',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 16.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.2,
                      color: AppColors.primaryPlum,
                    ),
                  ),
                ),
              ],
            ),
            actions: [
              if (isFemale)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () => appState.toggleOnlinePresence(),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: me.isOnline ? AppColors.mintBg : AppColors.background,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: me.isOnline ? AppColors.mint.withValues(alpha: 0.4) : AppColors.border,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 7,
                            height: 7,
                            decoration: BoxDecoration(
                              color: me.isOnline ? AppColors.mint : AppColors.textMuted,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 5),
                          Text(
                            me.isOnline ? 'Live' : 'Offline',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: me.isOnline ? AppColors.mintDark : AppColors.textMuted,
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
                        color: AppColors.mintBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.mint.withValues(alpha: 0.35)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.currency_rupee_rounded, size: 14, color: AppColors.mintDark),
                          const SizedBox(width: 3),
                          Text(
                            '${me.coinBalance}c',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: AppColors.mintDark,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(right: 12),
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () => setState(() => _tabIndex = 4),
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.35), width: 1.5),
                    ),
                    child: AvatarArt(avatarId: me.avatarId, nickname: me.nickname, size: 30),
                  ),
                ),
              ),
            ],
          ),
          body: SafeArea(
            top: false,
            child: Column(
              children: [
                if (appState.bannerNotice != null)
                  Container(
                    width: double.infinity,
                    color: AppColors.mintBg,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    child: Row(
                      children: [
                        const Icon(Icons.notifications_active_rounded, size: 16, color: AppColors.mintDark),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            appState.bannerNotice!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.mintDark,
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
                                const NavigationRailDestination(icon: Icon(Icons.person_rounded), label: Text('Me')),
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
