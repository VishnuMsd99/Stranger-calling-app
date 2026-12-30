import 'package:flutter/material.dart';

import '../data/models/call_models.dart';
import '../data/models/profile_social_models.dart';
import '../data/models/user_profile.dart';
import '../data/models/wallet_models.dart';
import 'app_state.dart';

/// Desktop-browser phone simulator shell (`kIsWeb` only) so the user can see
/// the exact Android 390x844 mobile UI and click through every screen flow
/// interactively before installing an APK.
class MobilePhoneFrameShell extends StatefulWidget {
  const MobilePhoneFrameShell({
    super.key,
    required this.appState,
    required this.child,
  });

  final AppState appState;
  final Widget child;

  @override
  State<MobilePhoneFrameShell> createState() => _MobilePhoneFrameShellState();
}

class _MobilePhoneFrameShellState extends State<MobilePhoneFrameShell> {
  String _mode = 'live';
  bool _phoneBezel = true;

  SelfProfile _demoBoy() => const SelfProfile(
        id: 'demo-boy-1',
        publicHandle: 'KD-7741',
        nickname: 'Arjun_99',
        gender: 'MALE',
        role: 'CALLER',
        languages: ['ml', 'en'],
        moods: ['Chill Talk', 'Films'],
        avatarId: 'av-1',
        bio: 'Malayalam movies & late night chai talks',
        isVerifiedHost: false,
        trustScore: 98,
        isOnline: true,
        isBusy: false,
        kycStatus: 'NONE',
        coinBalance: 640,
        hostEarningsPaise: 0,
        is18PlusConfirmed: true,
      );

  SelfProfile _demoGirl() => const SelfProfile(
        id: 'demo-girl-1',
        publicHandle: 'KD-2048',
        nickname: 'Nila_M',
        gender: 'FEMALE',
        role: 'HOST',
        languages: ['ml', 'ta', 'en'],
        moods: ['Chill Talk', 'Music'],
        avatarId: 'av-2',
        bio: 'Verified Malayalam & Tamil host · Voice & consent video',
        availabilityHours: '8 PM – 11:30 PM IST',
        isVerifiedHost: true,
        trustScore: 100,
        isOnline: true,
        isBusy: false,
        kycStatus: 'APPROVED',
        coinBalance: 0,
        hostEarningsPaise: 43200,
        is18PlusConfirmed: true,
      );

  List<PublicProfile> _demoHosts() => const [
        PublicProfile(
          id: 'h-1',
          publicHandle: 'KD-2048',
          nickname: 'Nila_M',
          gender: 'FEMALE',
          role: 'HOST',
          languages: ['ml', 'en'],
          moods: ['Chill Talk', 'Films'],
          avatarId: 'av-2',
          bio: 'Friendly listener · Malayalam & English film talks',
          availabilityHours: '8 PM – 11:30 PM IST',
          isVerifiedHost: true,
          trustScore: 100,
          isOnline: true,
          isBusy: false,
          ratingAvg: 4.9,
          ratingCount: 48,
        ),
        PublicProfile(
          id: 'h-2',
          publicHandle: 'KD-3194',
          nickname: 'Diya_Kochi',
          gender: 'FEMALE',
          role: 'HOST',
          languages: ['ml'],
          moods: ['Music', 'Late Night Talk'],
          avatarId: 'av-4',
          bio: 'Chaya & Malayalam songs · Voice-first sessions',
          availabilityHours: '7 PM – 10 PM IST',
          isVerifiedHost: true,
          trustScore: 97,
          isOnline: true,
          isBusy: true,
          ratingAvg: 4.8,
          ratingCount: 31,
        ),
      ];

  void _applyPreviewMode(String mode) {
    final s = widget.appState;
    setState(() => _mode = mode);

    if (mode == 'live') {
      s.logout();
      return;
    }

    s.initialized = true;
    s.needsLanguageOnboarding = false;
    s.token = 'preview-demo-token';
    s.packs = const [
      CoinPack(id: 'pack-welcome', title: 'Welcome Offer', coins: 150, bonusCoins: 150, totalCoins: 300, priceInrPaise: 1900, priceInr: 19, playSku: 'stranger_coins_welcome'),
      CoinPack(id: 'pack-starter', title: 'Starter Pack', coins: 450, bonusCoins: 0, totalCoins: 450, priceInrPaise: 4900, priceInr: 49, playSku: 'stranger_coins_450'),
      CoinPack(id: 'pack-popular', title: 'Popular Pack', coins: 900, bonusCoins: 0, totalCoins: 900, priceInrPaise: 9900, priceInr: 99, playSku: 'stranger_coins_900'),
      CoinPack(id: 'pack-value', title: 'Super Talker', coins: 2250, bonusCoins: 150, totalCoins: 2400, priceInrPaise: 24900, priceInr: 249, playSku: 'stranger_coins_2400'),
      CoinPack(id: 'pack-vip', title: 'Royal Club', coins: 4500, bonusCoins: 500, totalCoins: 5000, priceInrPaise: 49900, priceInr: 499, playSku: 'stranger_coins_5000'),
    ];
    s.hosts = _demoHosts();
    s.favorites = const [
      FavoriteProfile(
        id: 'fav-1',
        publicHandle: 'KD-7741',
        nickname: 'Arjun_99',
        gender: 'MALE',
        role: 'CALLER',
        languages: ['ml'],
        moods: ['Films'],
        avatarId: 'av-1',
        bio: 'Polite caller',
        isVerifiedHost: false,
        trustScore: 99,
        isOnline: true,
        isBusy: false,
        favoritedAt: '2026-12-16T10:00:00Z',
        note: 'Polite Malayalam caller, likes Premam quiz',
      ),
    ];

    if (mode == 'boy_home') {
      s.me = _demoBoy();
      s.incomingCall = null;
      s.activeCall = null;
      s.callReceipt = null;
      final hosts = _demoHosts();
      s.sparksFeed = [
        SparkFeedEntry(
          host: hosts[0],
          followStatus: 'NONE',
          isUnlocked: false,
          activeCount: 2,
          hasUnseen: true,
        ),
        SparkFeedEntry(
          host: hosts[1],
          followStatus: 'PENDING',
          isUnlocked: false,
          activeCount: 1,
          hasUnseen: true,
        ),
      ];
    } else if (mode == 'girl_home') {
      s.me = _demoGirl();
      s.incomingCall = null;
      s.activeCall = null;
      s.callReceipt = null;
      s.pendingFollowRequestsCount = 2;
      s.sparksFeed = [
        SparkFeedEntry(
          host: _demoHosts().first,
          followStatus: 'SELF',
          isUnlocked: true,
          activeCount: 1,
          hasUnseen: false,
        ),
      ];
      s.leaderboardPeriod = 'daily';
      s.walletSummary = const WalletSummary(
        coinBalance: 0,
        hostEarningsPaise: 43200,
        minPayoutPaise: 50000,
        isFirstRechargeAvailable: false,
        dailyStreak: HostStreakState(
          todayMinutes: 22,
          targetMinutes: 30,
          bonusPaise: 5000,
          claimedToday: false,
          canClaim: false,
        ),
        hostStats: HostEarningsStats(
          todayEarningsPaise: 18500,
          weeklyEarningsPaise: 94200,
          todayMinutes: 22,
          weeklyMinutes: 148,
        ),
        transactions: [
          WalletTransactionItem(
            id: 'tx-g1',
            ledgerType: 'HOST_EARNING',
            txType: 'HOST_CALL_CREDIT',
            amount: 11200,
            description: 'Audio call reward · Arjun_99 (22m)',
            createdAt: '2026-12-22T16:20:00Z',
          ),
          WalletTransactionItem(
            id: 'tx-g2',
            ledgerType: 'HOST_EARNING',
            txType: 'HOST_GIFT_CREDIT',
            amount: 5940,
            description: 'Gift reward: Crown ×1',
            createdAt: '2026-12-22T15:10:00Z',
          ),
          WalletTransactionItem(
            id: 'tx-g3',
            ledgerType: 'HOST_EARNING',
            txType: 'STREAK_BONUS',
            amount: 5000,
            description: 'Daily 30-min talk streak bonus',
            createdAt: '2026-12-21T18:00:00Z',
          ),
        ],
        payouts: [
          PayoutRequestItem(
            id: 'pay-g1',
            upiId: 'nila@okaxis',
            grossPaise: 60000,
            tdsPaise: 6000,
            netPaise: 54000,
            status: 'PAID',
            createdAt: '2026-12-19T12:00:00Z',
          ),
        ],
      );
      s.dailyLeaderboard = const [
        LeaderboardHostEntry(
          id: 'h-top-1',
          publicHandle: 'KD-1092',
          nickname: 'Meera_TVM',
          avatarId: 'av-3',
          languages: ['ml', 'en'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 38,
          ratingAvg: 4.9,
          ratingCount: 64,
          rank: 1,
          badge: 'Top Voice',
        ),
        LeaderboardHostEntry(
          id: 'demo-girl-1',
          publicHandle: 'KD-2048',
          nickname: 'Nila_M',
          avatarId: 'av-2',
          languages: ['ml', 'ta', 'en'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 22,
          ratingAvg: 4.9,
          ratingCount: 48,
          rank: 2,
          badge: 'Star Host',
        ),
        LeaderboardHostEntry(
          id: 'h-2',
          publicHandle: 'KD-3194',
          nickname: 'Diya_Kochi',
          avatarId: 'av-4',
          languages: ['ml'],
          isOnline: true,
          isBusy: true,
          periodMinutes: 16,
          ratingAvg: 4.8,
          ratingCount: 31,
          rank: 3,
          badge: 'Rising Host',
        ),
      ];
      s.myDailyRank = const HostRankInfo(rank: 2, periodMinutes: 22, totalHosts: 14, nextRankGapMinutes: 16);
      s.weeklyLeaderboard = const [
        LeaderboardHostEntry(
          id: 'h-top-1',
          publicHandle: 'KD-1092',
          nickname: 'Meera_TVM',
          avatarId: 'av-3',
          languages: ['ml', 'en'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 215,
          ratingAvg: 4.9,
          ratingCount: 64,
          rank: 1,
          badge: 'Top Voice',
        ),
        LeaderboardHostEntry(
          id: 'h-2',
          publicHandle: 'KD-3194',
          nickname: 'Diya_Kochi',
          avatarId: 'av-4',
          languages: ['ml'],
          isOnline: true,
          isBusy: true,
          periodMinutes: 174,
          ratingAvg: 4.8,
          ratingCount: 31,
          rank: 2,
          badge: 'Top Voice',
        ),
        LeaderboardHostEntry(
          id: 'demo-girl-1',
          publicHandle: 'KD-2048',
          nickname: 'Nila_M',
          avatarId: 'av-2',
          languages: ['ml', 'ta', 'en'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 148,
          ratingAvg: 4.9,
          ratingCount: 48,
          rank: 3,
          badge: 'Star Host',
        ),
      ];
      s.myWeeklyRank = const HostRankInfo(rank: 3, periodMinutes: 148, totalHosts: 14, nextRankGapMinutes: 26);
    } else if (mode == 'lang_onboarding') {
      s.me = _demoBoy();
      s.needsLanguageOnboarding = true;
      s.incomingCall = null;
      s.activeCall = null;
      s.callReceipt = null;
    } else if (mode == 'girl_incoming') {
      s.me = _demoGirl();
      s.activeCall = null;
      s.callReceipt = null;
      s.incomingCall = const ActiveCallSession(
        callId: 'preview-call-1',
        roomName: 'preview-room-1',
        callType: 'AUDIO',
        topic: 'Films',
        peer: PublicProfile(
          id: 'demo-boy-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml'],
          moods: ['Films'],
          avatarId: 'av-1',
          bio: '',
          isVerifiedHost: false,
          trustScore: 98,
          isOnline: true,
          isBusy: false,
        ),
        media: MediaSessionInfo(mode: 'livekit', roomName: 'preview-room-1'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 120,
        callStatus: 'RINGING',
        isInitiator: false,
      );
    } else if (mode == 'boy_call') {
      s.me = _demoBoy();
      s.incomingCall = null;
      s.callReceipt = null;
      s.activeCall = ActiveCallSession(
        callId: 'preview-call-2',
        roomName: 'preview-room-2',
        callType: 'AUDIO',
        topic: 'Chill Talk',
        peer: _demoHosts().first,
        media: const MediaSessionInfo(mode: 'livekit', roomName: 'preview-room-2'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 120,
        callStatus: 'ACTIVE',
        durationSeconds: 42,
        isInitiator: true,
      );
    } else if (mode == 'girl_call') {
      s.me = _demoGirl();
      s.incomingCall = null;
      s.callReceipt = null;
      s.activeCall = const ActiveCallSession(
        callId: 'preview-call-3',
        roomName: 'preview-room-3',
        callType: 'VIDEO',
        topic: 'Films',
        peer: PublicProfile(
          id: 'demo-boy-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml'],
          moods: ['Films'],
          avatarId: 'av-1',
          bio: '',
          isVerifiedHost: false,
          trustScore: 98,
          isOnline: true,
          isBusy: false,
        ),
        media: MediaSessionInfo(mode: 'livekit', roomName: 'preview-room-3'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 180,
        callStatus: 'ACTIVE',
        durationSeconds: 30,
        isInitiator: false,
      );
    } else if (mode == 'post_call' || mode == 'post_call_girl') {
      s.me = _demoGirl();
      s.incomingCall = null;
      s.activeCall = null;
      s.callReceipt = const CallEndSummary(
        callId: 'preview-call-4',
        callType: 'AUDIO',
        topic: 'Chill Talk',
        language: 'ml',
        peer: PublicProfile(
          id: 'demo-boy-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml'],
          moods: ['Films'],
          avatarId: 'av-1',
          bio: '',
          isVerifiedHost: false,
          trustScore: 98,
          isOnline: true,
          isBusy: false,
        ),
        durationSeconds: 135,
        coinsSpent: 240,
        hostEarnedPaise: 1440,
        freeVibeCheckSeconds: 15,
      );
    } else if (mode == 'post_call_boy') {
      s.me = _demoBoy();
      s.incomingCall = null;
      s.activeCall = null;
      s.callReceipt = CallEndSummary(
        callId: 'preview-call-5',
        callType: 'AUDIO',
        topic: 'Chill Talk',
        language: 'ml',
        peer: _demoHosts().first,
        durationSeconds: 135,
        coinsSpent: 240,
        hostEarnedPaise: 0,
        freeVibeCheckSeconds: 15,
      );
    }
    // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
    s.notifyListeners();
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: ThemeData(
        useMaterial3: true,
        fontFamily: 'DMSans',
        fontFamilyFallback: const ['NotoSansMalayalam', 'Roboto', 'sans-serif'],
      ),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: LayoutBuilder(
          builder: (context, constraints) {
            if (constraints.maxWidth <= 520 || !_phoneBezel) {
              return widget.child;
            }

          return Container(
            color: const Color(0xFF161324),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // Side Simulator Control Strip
                Flexible(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 270),
                    child: Material(
                      color: Colors.transparent,
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text(
                              'Android Mobile Preview',
                              style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'Pixel 7 Viewport (390×844)\nUse Live Sign-In or jump directly to any mobile screen:',
                              style: TextStyle(color: Color(0xFFC8C1DC), fontSize: 12),
                            ),
                            const SizedBox(height: 16),
                            _PreviewButton(
                              label: 'Live OTP Sign-In',
                              active: _mode == 'live',
                              onTap: () => _applyPreviewMode('live'),
                            ),
                            _PreviewButton(
                              label: 'Onboarding · Languages',
                              active: _mode == 'lang_onboarding',
                              onTap: () => _applyPreviewMode('lang_onboarding'),
                            ),
                            _PreviewButton(
                              label: 'Boy · Host Live (5 Tabs)',
                              active: _mode == 'boy_home',
                              onTap: () => _applyPreviewMode('boy_home'),
                            ),
                            _PreviewButton(
                              label: 'Girl · Home (Go Live / Earnings)',
                              active: _mode == 'girl_home',
                              onTap: () => _applyPreviewMode('girl_home'),
                            ),
                            _PreviewButton(
                              label: 'Girl · Incoming Call (No Cut)',
                              active: _mode == 'girl_incoming',
                              onTap: () => _applyPreviewMode('girl_incoming'),
                            ),
                            _PreviewButton(
                              label: 'Boy · Call + 1-Tap Gift',
                              active: _mode == 'boy_call',
                              onTap: () => _applyPreviewMode('boy_call'),
                            ),
                            _PreviewButton(
                              label: 'Girl · Video + Pin+Note',
                              active: _mode == 'girl_call',
                              onTap: () => _applyPreviewMode('girl_call'),
                            ),
                            _PreviewButton(
                              label: 'Girl · End Screen (Earnings)',
                              active: _mode == 'post_call' || _mode == 'post_call_girl',
                              onTap: () => _applyPreviewMode('post_call_girl'),
                            ),
                            _PreviewButton(
                              label: 'Boy · End Screen (Receipt)',
                              active: _mode == 'post_call_boy',
                              onTap: () => _applyPreviewMode('post_call_boy'),
                            ),
                            const SizedBox(height: 12),
                            OutlinedButton(
                              onPressed: () => setState(() => _phoneBezel = false),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: Colors.white70,
                                side: const BorderSide(color: Colors.white24),
                              ),
                              child: const Text('Expand Full Width'),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),

                // Realistic Android Phone Frame
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 12),
                  child: FittedBox(
                    fit: BoxFit.contain,
                    child: Container(
                      width: 406,
                      height: 874,
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0E0C16),
                        borderRadius: BorderRadius.circular(46),
                        border: Border.all(color: const Color(0xFF3E3858), width: 3),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.5),
                            blurRadius: 36,
                            offset: const Offset(0, 18),
                          ),
                        ],
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(38),
                        child: Column(
                          children: [
                            // Android Status Bar
                            Container(
                              height: 28,
                              color: const Color(0xFF242035),
                              padding: const EdgeInsets.symmetric(horizontal: 18),
                              child: const Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text('22:05', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                                  Row(
                                    children: [
                                      Icon(Icons.signal_cellular_alt, color: Colors.white, size: 13),
                                      SizedBox(width: 4),
                                      Icon(Icons.wifi, color: Colors.white, size: 13),
                                      SizedBox(width: 4),
                                      Icon(Icons.battery_full, color: Colors.white, size: 13),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            SizedBox(
                              width: 390,
                              height: 804,
                              child: widget.child,
                            ),
                            // Android Gesture Pill
                            Container(
                              height: 20,
                              color: const Color(0xFFFBFAF8),
                              alignment: Alignment.center,
                              child: Container(
                                width: 108,
                                height: 4,
                                decoration: BoxDecoration(
                                  color: Colors.black26,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    ),
  );
  }
}

class _PreviewButton extends StatelessWidget {
  const _PreviewButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: ElevatedButton(
        onPressed: onTap,
        style: ElevatedButton.styleFrom(
          backgroundColor: active ? const Color(0xFF6845D7) : const Color(0xFF26213B),
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 42),
          alignment: Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(horizontal: 14),
        ),
        child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
      ),
    );
  }
}
