import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/models/call_models.dart';
import '../data/models/profile_social_models.dart';
import '../data/models/user_profile.dart';
import '../data/models/wallet_models.dart';
import '../data/repositories/auth_repository.dart';
import '../data/repositories/call_repository.dart';
import '../data/repositories/profile_repository.dart';
import '../data/repositories/wallet_repository.dart';
import '../data/services/api_client.dart';
import '../data/services/push_service.dart';
import '../data/services/security_bridge.dart';
import '../data/services/socket_service.dart';

class AppNoticeItem {
  const AppNoticeItem({
    required this.id,
    required this.title,
    required this.body,
    required this.createdAt,
    this.read = false,
    this.targetTab,
  });

  final String id;
  final String title;
  final String body;
  final DateTime createdAt;
  final bool read;
  final int? targetTab;

  AppNoticeItem copyWith({bool? read}) {
    return AppNoticeItem(
      id: id,
      title: title,
      body: body,
      createdAt: createdAt,
      read: read ?? this.read,
      targetTab: targetTab,
    );
  }
}

class AppState extends ChangeNotifier {
  AppState({
    ApiClient? apiClient,
    AuthRepository? authRepo,
    CallRepository? callRepo,
    ProfileRepository? profileRepo,
    WalletRepository? walletRepo,
    SocketService? socketService,
  })  : apiClient = apiClient ?? ApiClient(),
        authRepo = authRepo ?? AuthRepository(apiClient: apiClient ?? ApiClient()),
        callRepo = callRepo ?? CallRepository(apiClient: apiClient ?? ApiClient()),
        profileRepo = profileRepo ?? ProfileRepository(apiClient: apiClient ?? ApiClient()),
        walletRepo = walletRepo ?? WalletRepository(apiClient: apiClient ?? ApiClient()),
        socketService = socketService ?? SocketService(baseUrl: (apiClient ?? ApiClient()).baseUrl);

  final ApiClient apiClient;
  final AuthRepository authRepo;
  final CallRepository callRepo;
  final ProfileRepository profileRepo;
  final WalletRepository walletRepo;
  final SocketService socketService;

  bool initialized = false;
  bool loading = false;
  String? token;
  SelfProfile? me;
  bool needsLanguageOnboarding = false;
  Locale locale = const Locale('en');

  List<LanguageOption> languages = const [
    LanguageOption(code: 'ml', label: 'Malayalam', nativeName: 'മലയാളം'),
    LanguageOption(code: 'en', label: 'English', nativeName: 'English'),
    LanguageOption(code: 'hi', label: 'Hindi', nativeName: 'हिन्दी'),
    LanguageOption(code: 'ta', label: 'Tamil', nativeName: 'தமிழ்'),
  ];
  List<String> moods = const ['Chill Talk', 'Films', 'Music', 'English practice', 'Late Night Talk'];
  RateConfig rates = const RateConfig();
  String announcementText = '';
  bool announcementActive = false;
  bool allowDemoLogin = false;
  bool paymentSandboxEnabled = false;

  String selectedLanguage = 'ml';
  String selectedMood = 'Chill Talk';

  List<PublicProfile> hosts = const [];
  List<RecentCallItem> recentCalls = const [];
  List<ReconnectInvite> reconnects = const [];
  List<FavoriteProfile> favorites = const [];
  List<CoinPack> packs = const [];
  WalletSummary? walletSummary;
  String leaderboardPeriod = 'daily';
  List<LeaderboardHostEntry> dailyLeaderboard = const [];
  List<LeaderboardHostEntry> weeklyLeaderboard = const [];
  HostRankInfo? myDailyRank;
  HostRankInfo? myWeeklyRank;
  List<SupportTicketItem> supportTickets = const [];
  List<Map<String, dynamic>> safetyReports = const [];
  List<Map<String, dynamic>> safetyBlocks = const [];
  List<SparkFeedEntry> sparksFeed = const [];
  int pendingFollowRequestsCount = 0;

  final Map<String, String> _previewFollowMap = {'demo-girl-1': 'ACCEPTED', 'h-2': 'PENDING'};
  final Map<String, String> _previewIncomingReqMap = {'demo-boy-1': 'PENDING', 'm-prev-2': 'PENDING'};
  final List<SparkItem> _previewSelfSparks = [
    SparkItem(
      id: 'preview-spark-1',
      mediaType: 'TEXT',
      caption: 'Chaya & Malayalam film music vibes tonight!',
      bgTone: 'plum',
      expiresAt: DateTime.now().add(const Duration(hours: 20)).toIso8601String(),
      createdAt: DateTime.now().subtract(const Duration(hours: 1)).toIso8601String(),
      viewedByMe: true,
      viewCount: 14,
    ),
  ];

  ActiveCallSession? incomingCall;
  ActiveCallSession? activeCall;
  CallEndSummary? callReceipt;
  bool callMinimized = false;
  int activeCallElapsedSeconds = 0;
  int? pendingTabIndex;
  VoidCallback? _activeCallHangupHandler;

  String? bannerNotice;
  List<AppNoticeItem> pushNotices = const [];
  final Set<String> _recentlyEndedCallIds = <String>{};
  Timer? _incomingPoller;
  Timer? _previewRingTimer;

  void _markCallHandled(String? callId) {
    if (callId == null || callId.isEmpty) return;
    _recentlyEndedCallIds.add(callId);
    if (_recentlyEndedCallIds.length > 30) {
      _recentlyEndedCallIds.remove(_recentlyEndedCallIds.first);
    }
  }

  bool _shouldIgnoreIncomingSession(ActiveCallSession session) {
    if (session.callId.isEmpty) return true;
    if (activeCall != null) return true;
    if (session.isInitiator) return true;
    if (session.peer.id == me?.id) return true;
    if (_recentlyEndedCallIds.contains(session.callId)) return true;
    if (session.matchMode != 'ROULETTE' && session.callStatus != 'RINGING') return true;
    return false;
  }

  String? pendingPreviewAction;

  void requestHomeTab(int index) {
    pendingTabIndex = index;
    notifyListeners();
  }

  int? consumePendingTab() {
    final idx = pendingTabIndex;
    pendingTabIndex = null;
    return idx;
  }

  void requestPreviewAction(String action) {
    pendingPreviewAction = action;
    notifyListeners();
  }

  String? consumePendingPreviewAction() {
    final act = pendingPreviewAction;
    pendingPreviewAction = null;
    return act;
  }

  bool hasSufficientCoinsForCall(String callType) {
    final user = me;
    if (user == null || user.isFemale) return true;
    final perSec = callType == 'VIDEO' ? rates.videoCoinsPerSec : rates.audioCoinsPerSec;
    final minNeeded = perSec > 0 ? perSec : (callType == 'VIDEO' ? 5 : 1);
    return user.coinBalance >= minNeeded;
  }

  void redirectToWalletForRecharge([String callType = 'AUDIO']) {
    final perSec = callType == 'VIDEO' ? rates.videoCoinsPerSec : rates.audioCoinsPerSec;
    final needed = perSec > 0 ? perSec : (callType == 'VIDEO' ? 5 : 1);
    showNotice('Need at least $needed ❤️ to start a ${callType == 'VIDEO' ? 'video' : 'voice'} call — add Hearts in Wallet.');
    requestHomeTab(3);
  }

  void minimizeActiveCall() {
    if (activeCall == null || callMinimized) return;
    callMinimized = true;
    notifyListeners();
  }

  void expandActiveCall() {
    if (activeCall == null || !callMinimized) return;
    callMinimized = false;
    notifyListeners();
  }

  void updateActiveCallElapsed(int seconds) {
    if (activeCallElapsedSeconds == seconds) return;
    activeCallElapsedSeconds = seconds;
    if (callMinimized) notifyListeners();
  }

  void registerActiveCallHangup(VoidCallback? handler) {
    _activeCallHangupHandler = handler;
  }

  void hangupActiveCall() {
    final handler = _activeCallHangupHandler;
    if (handler != null) {
      handler();
      return;
    }
    finishActiveCall(
      CallEndSummary(
        callId: activeCall?.callId ?? '',
        callType: activeCall?.callType ?? 'AUDIO',
        topic: activeCall?.topic ?? 'Chill Talk',
        language: activeCall?.language ?? 'ml',
        peer: activeCall?.peer ?? _resolvePeer(''),
        durationSeconds: activeCallElapsedSeconds,
        coinsSpent: 0,
        hostEarnedPaise: 0,
        freeVibeCheckSeconds: rates.freeVibeCheckSeconds,
      ),
      showReceipt: false,
    );
  }

  int get actionableAlertCount {
    final unreadPush = pushNotices.where((n) => !n.read).length;
    final reconnectCount = reconnects.length;
    final kycPendingCount =
        (me?.isFemale == true && me?.kycStatus != 'APPROVED' && me?.kycStatus != 'VERIFIED') ? 1 : 0;
    return unreadPush + reconnectCount + kycPendingCount + pendingFollowRequestsCount;
  }

  void recordPushNotice({
    required String title,
    required String body,
    int? targetTab,
  }) {
    final cleanTitle = title.trim();
    final cleanBody = body.trim();
    if (cleanTitle.isEmpty && cleanBody.isEmpty) return;
    final item = AppNoticeItem(
      id: 'notice-${DateTime.now().microsecondsSinceEpoch}',
      title: cleanTitle.isNotEmpty ? cleanTitle : 'CareNlove Alert',
      body: cleanBody.isNotEmpty ? cleanBody : cleanTitle,
      createdAt: DateTime.now(),
      targetTab: targetTab,
    );
    pushNotices = [item, ...pushNotices.take(19)];
    notifyListeners();
  }

  void markAllNoticesRead() {
    if (pushNotices.every((n) => n.read)) return;
    pushNotices = pushNotices.map((n) => n.copyWith(read: true)).toList();
    notifyListeners();
  }

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final savedLocale = prefs.getString('wt_locale');
    if (savedLocale == 'ml' || savedLocale == 'en') {
      locale = Locale(savedLocale!);
    }
    final savedToken = prefs.getString('wt_token');

    await Future.wait([
      _loadMeta(),
      _loadPacks(),
    ]);

    if (savedToken != null && savedToken.isNotEmpty) {
      try {
        final profile = await authRepo.fetchMe(savedToken);
        token = savedToken;
        me = profile;
        selectedLanguage = profile.languages.isNotEmpty ? profile.languages.first : 'ml';
        _connectSocketAndPollers();
        await refreshAll();
      } catch (_) {
        await prefs.remove('wt_token');
        token = null;
        me = null;
      }
    }

    initialized = true;
    notifyListeners();
  }

  Future<void> _loadMeta() async {
    try {
      final meta = await callRepo.fetchMeta();
      if (meta.languages.isNotEmpty) languages = meta.languages;
      if (meta.moods.isNotEmpty) moods = meta.moods;
      rates = meta.rates;
      announcementText = meta.announcementText;
      announcementActive = meta.announcementActive;
      allowDemoLogin = meta.allowDemoLogin;
      paymentSandboxEnabled = meta.paymentSandboxEnabled;
    } catch (_) {
      // Keep safe defaults
    }
  }

  Future<void> _loadPacks() async {
    try {
      packs = await walletRepo.fetchPacks();
    } catch (_) {
      // Keep empty until refreshed
    }
  }

  Future<void> setAppLocale(String code) async {
    if (code != 'en' && code != 'ml') return;
    locale = Locale(code);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('wt_locale', code);
    notifyListeners();
  }

  void showNotice(String message) {
    bannerNotice = message;
    notifyListeners();
    Future<void>.delayed(const Duration(seconds: 4), () {
      if (bannerNotice == message) {
        bannerNotice = null;
        notifyListeners();
      }
    });
  }

  Future<String?> completeOtpLogin({
    required String phone,
    required String code,
    String? nickname,
    String? gender,
    bool confirm18Plus = true,
  }) async {
    final res = await authRepo.verifyOtp(
      phone: phone,
      code: code,
      nickname: nickname,
      gender: gender,
      languages: [selectedLanguage],
      acceptTerms: true,
      confirm18Plus: confirm18Plus,
    );
    if (res.requiresProfileSetup && res.registrationToken != null) {
      return res.registrationToken;
    }
    await _finishAuthSession(res.token, res.user, isNewUser: res.isNewUser);
    return null;
  }

  Future<String?> completeGoogleLogin({
    String? idToken,
    String? accessToken,
    String? nickname,
    String? gender,
    bool confirm18Plus = true,
  }) async {
    final res = await authRepo.loginWithGoogle(
      idToken: idToken,
      accessToken: accessToken,
      nickname: nickname,
      gender: gender,
      languages: [selectedLanguage],
      acceptTerms: true,
      confirm18Plus: confirm18Plus,
    );
    if (res.requiresProfileSetup && res.registrationToken != null) {
      return res.registrationToken;
    }
    await _finishAuthSession(res.token, res.user, isNewUser: res.isNewUser);
    return null;
  }

  Future<void> completeRegistrationWithToken({
    required String registrationToken,
    String? nickname,
    required String gender,
    bool confirm18Plus = true,
  }) async {
    final res = await authRepo.completeRegistration(
      registrationToken: registrationToken,
      nickname: nickname,
      gender: gender,
      languages: [selectedLanguage],
      acceptTerms: true,
      confirm18Plus: confirm18Plus,
    );
    await _finishAuthSession(res.token, res.user, isNewUser: res.isNewUser);
  }

  Future<void> _finishAuthSession(
    String newToken,
    SelfProfile user, {
    required bool isNewUser,
  }) async {
    token = newToken;
    me = user;
    needsLanguageOnboarding = isNewUser;
    selectedLanguage = user.languages.isNotEmpty ? user.languages.first : 'ml';
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('wt_token', newToken);
    _connectSocketAndPollers();
    await refreshAll();
    notifyListeners();
  }

  Future<void> completeTokenSession(String newToken, SelfProfile profile) async {
    token = newToken;
    me = profile;
    needsLanguageOnboarding = false;
    selectedLanguage = profile.languages.isNotEmpty ? profile.languages.first : 'ml';
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('wt_token', newToken);
    _connectSocketAndPollers();
    await refreshAll();
    notifyListeners();
  }

  Future<void> saveProfileDetails({
    String? nickname,
    String? bio,
    String? avatarId,
    String? voiceIntroUrl,
  }) async {
    if (token == null || me == null) return;
    if (token == 'preview-demo-token') {
      me = me!.copyWith(
        nickname: nickname ?? me!.nickname,
        bio: bio ?? me!.bio,
        avatarId: avatarId ?? me!.avatarId,
        voiceIntroUrl: voiceIntroUrl ?? me!.voiceIntroUrl,
      );
      if (me!.isFemale) {
        hosts = hosts.map((h) {
          if (h.id == me!.id || h.publicHandle == me!.publicHandle) {
            return PublicProfile(
              id: h.id,
              publicHandle: h.publicHandle,
              nickname: me!.nickname,
              gender: h.gender,
              role: h.role,
              languages: h.languages,
              moods: h.moods,
              avatarId: me!.avatarId,
              bio: me!.bio,
              availabilityHours: h.availabilityHours,
              voiceIntroUrl: me!.voiceIntroUrl,
              isVerifiedHost: h.isVerifiedHost,
              trustScore: h.trustScore,
              isOnline: h.isOnline,
              isBusy: h.isBusy,
              ratingAvg: h.ratingAvg,
              ratingCount: h.ratingCount,
            );
          }
          return h;
        }).toList();
      }
      favorites = favorites.map((f) {
        if (f.id == me!.id || f.publicHandle == me!.publicHandle) {
          return FavoriteProfile(
            id: f.id,
            publicHandle: f.publicHandle,
            nickname: me!.nickname,
            gender: f.gender,
            role: f.role,
            languages: f.languages,
            moods: f.moods,
            avatarId: me!.avatarId,
            bio: me!.bio,
            availabilityHours: f.availabilityHours,
            isVerifiedHost: f.isVerifiedHost,
            trustScore: f.trustScore,
            isOnline: f.isOnline,
            isBusy: f.isBusy,
            ratingAvg: f.ratingAvg,
            ratingCount: f.ratingCount,
            note: f.note,
            favoritedAt: f.favoritedAt,
          );
        }
        return f;
      }).toList();
      notifyListeners();
      return;
    }

    me = await authRepo.updateProfile(
      token!,
      nickname: nickname,
      bio: bio,
      avatarId: avatarId,
      voiceIntroUrl: voiceIntroUrl,
    );
    notifyListeners();
    await refreshAll();
  }

  Future<void> saveOnboardingLanguages(List<String> langs) async {
    if (token == null || langs.isEmpty) return;
    if (token == 'preview-demo-token') {
      me = me?.copyWith(languages: langs);
      selectedLanguage = langs.first;
      needsLanguageOnboarding = false;
      notifyListeners();
      return;
    }
    me = await authRepo.updateProfile(token!, languages: langs);
    selectedLanguage = langs.first;
    needsLanguageOnboarding = false;
    notifyListeners();
    await refreshAll();
  }

  Future<void> logout() async {
    _incomingPoller?.cancel();
    _incomingPoller = null;
    _previewRingTimer?.cancel();
    _previewRingTimer = null;
    socketService.disconnect();
    await SecurityBridge.stopRingtone();
    await SecurityBridge.stopOngoingCallService();
    await SecurityBridge.setSecureScreen(false);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('wt_token');
    try {
      await GoogleSignIn().signOut();
    } catch (_) {}
    token = null;
    me = null;
    incomingCall = null;
    activeCall = null;
    callMinimized = false;
    activeCallElapsedSeconds = 0;
    _activeCallHangupHandler = null;
    callReceipt = null;
    dailyLeaderboard = const [];
    weeklyLeaderboard = const [];
    myDailyRank = null;
    myWeeklyRank = null;
    sparksFeed = const [];
    pendingFollowRequestsCount = 0;
    needsLanguageOnboarding = false;
    notifyListeners();
  }

  void _connectSocketAndPollers() {
    final t = token;
    if (t == null) return;

    PushService.registerForUser(
      authToken: t,
      authRepo: authRepo,
      onForegroundData: (data) async {
        final type = (data['type'] as String?) ?? '';
        final title = (data['title'] as String?) ?? '';
        final body = (data['body'] as String?) ?? '';
        if (title.isNotEmpty || body.isNotEmpty) {
          recordPushNotice(
            title: title,
            body: body,
            targetTab: (type == 'INCOMING_CALL' || type == 'MISSED_CALL') ? 1 : null,
          );
        }
        if (type == 'MISSED_CALL') {
          refreshAll();
        }
        if (type == 'INCOMING_CALL' && incomingCall == null && activeCall == null) {
          try {
            final pending = await callRepo.fetchIncomingCall(t);
            if (pending != null && !_shouldIgnoreIncomingSession(pending)) {
              incomingCall = pending;
              await SecurityBridge.startRingtone();
              notifyListeners();
            }
          } catch (_) {}
        }
      },
    );

    socketService.connect(
      token: t,
      onIncomingCall: (data) {
        if (activeCall != null) return;
        final session = ActiveCallSession.fromJson(data);
        if (_shouldIgnoreIncomingSession(session)) return;
        incomingCall = session;
        SecurityBridge.startRingtone();
        notifyListeners();
      },
      onCallAccepted: (data) {
        final callId = data['callId'] as String?;
        if (activeCall != null && activeCall!.callId == callId) {
          activeCall = activeCall!.copyWith(callStatus: 'ACTIVE');
          notifyListeners();
        }
      },
      onCallEnded: (data) {
        final callId = data['callId'] as String?;
        _markCallHandled(callId);
        if (incomingCall?.callId == callId) {
          incomingCall = null;
          SecurityBridge.stopRingtone();
          notifyListeners();
        }
      },
      onCallForceEnded: (data) {
        final callId = data['callId'] as String?;
        _markCallHandled(callId);
        if (incomingCall?.callId == callId) {
          incomingCall = null;
          SecurityBridge.stopRingtone();
          notifyListeners();
        }
      },
      onCallRejected: (data) {
        final callId = data['callId'] as String?;
        _markCallHandled(callId);
        if (incomingCall?.callId == callId) {
          incomingCall = null;
          SecurityBridge.stopRingtone();
          notifyListeners();
        }
      },
      onFavoriteOnline: (data) {
        final userJson = data['user'];
        if (userJson is Map<String, dynamic>) {
          final u = PublicProfile.fromJson(userJson);
          final label = (me?.isFemale ?? false) ? 'Pinned caller' : 'Favorite host';
          showNotice('$label ${u.nickname} is online now!');
        }
        refreshHostsAndFavorites();
      },
      onFollowRequest: (data) {
        final fromJson = data['fromUser'];
        final fromNick = fromJson is Map<String, dynamic> ? (fromJson['nickname'] as String? ?? 'Someone') : 'Someone';
        showNotice('$fromNick requested to follow you');
        recordPushNotice(
          title: 'New Follow Request',
          body: '$fromNick wants to view your private Vibes.',
          targetTab: 0,
        );
        refreshSparksFeed();
      },
      onFollowAccepted: (data) {
        final hostJson = data['host'];
        final hostNick = hostJson is Map<String, dynamic> ? (hostJson['nickname'] as String? ?? 'Host') : 'Host';
        showNotice('$hostNick accepted your follow request! Private Vibes unlocked.');
        recordPushNotice(
          title: 'Follow Request Accepted',
          body: '$hostNick accepted your request. Tap Vibes to view.',
          targetTab: 0,
        );
        refreshSparksFeed();
      },
      onPushNotice: (data) {
        final title = (data['title'] as String?) ?? 'CareNlove Alert';
        final body = (data['body'] as String?) ?? '';
        final type = (data['type'] as String?) ?? '';
        final targetTab = (data['targetTab'] as num?)?.toInt() ?? (type == 'MISSED_CALL' ? 1 : null);
        recordPushNotice(title: title, body: body, targetTab: targetTab);
        if (body.isNotEmpty) {
          showNotice('$title: $body');
        }
        if (type == 'MISSED_CALL') {
          refreshAll();
        }
      },
      onHostsChanged: () => refreshHostsAndFavorites(),
      onSparksChanged: () => refreshSparksFeed(),
    );

    _incomingPoller?.cancel();
    _incomingPoller = Timer.periodic(const Duration(seconds: 4), (_) async {
      if (token == null || token == 'preview-demo-token' || activeCall != null) return;
      try {
        if (incomingCall != null) {
          final st = await callRepo.getCallStatus(token!, incomingCall!.callId);
          final status = st['status'] as String?;
          if (status != null && status != 'RINGING' && incomingCall != null && activeCall == null) {
            incomingCall = null;
            await SecurityBridge.stopRingtone();
            notifyListeners();
          }
          return;
        }
        final found = await callRepo.fetchIncomingCall(token!);
        if (found != null && incomingCall == null && !_shouldIgnoreIncomingSession(found)) {
          incomingCall = found;
          await SecurityBridge.startRingtone();
          notifyListeners();
        }
      } catch (_) {
        // Ignore transient blip
      }
    });
  }

  Future<void> refreshAll() async {
    final t = token;
    if (t == null || t == 'preview-demo-token') return;
    try {
      final results = await Future.wait([
        authRepo.fetchMe(t),
        callRepo.fetchHosts(t),
        callRepo.fetchRecentCalls(t),
        callRepo.fetchReconnects(t),
        callRepo.fetchFavorites(t),
        walletRepo.fetchSummary(t),
        callRepo.fetchSafetyOverview(t),
        authRepo.fetchSupportTickets(t),
        walletRepo.fetchPacks(),
      ]);
      me = results[0] as SelfProfile;
      hosts = results[1] as List<PublicProfile>;
      recentCalls = results[2] as List<RecentCallItem>;
      reconnects = results[3] as List<ReconnectInvite>;
      favorites = results[4] as List<FavoriteProfile>;
      walletSummary = results[5] as WalletSummary;
      final safety = results[6] as Map<String, dynamic>;
      safetyReports = (safety['reports'] as List<dynamic>? ?? []).whereType<Map<String, dynamic>>().toList();
      safetyBlocks = (safety['blocks'] as List<dynamic>? ?? []).whereType<Map<String, dynamic>>().toList();
      final ticketRows = results[7] as List<Map<String, dynamic>>;
      supportTickets = ticketRows.map(SupportTicketItem.fromJson).toList();
      final fetchedPacks = results[8] as List<CoinPack>;
      if (fetchedPacks.isNotEmpty) {
        packs = fetchedPacks;
      }
      if (me?.isFemale ?? false) {
        await refreshHostLeaderboard(notify: false);
      }
      await refreshSparksFeed(notify: false);
      notifyListeners();
    } catch (_) {
      // Keep existing cached state
    }
  }

  Future<void> refreshSparksFeed({bool notify = true}) async {
    final t = token;
    if (t == null || t == 'preview-demo-token') return;
    try {
      final result = await profileRepo.fetchSparksFeed(t);
      sparksFeed = result.feed;
      pendingFollowRequestsCount = result.pendingFollowRequestsCount;
      if (notify) notifyListeners();
    } catch (_) {
      // Keep existing feed cache on transient network blip
    }
  }

  Future<UserFullProfile> fetchUserProfile(String userId) async {
    final t = token;
    if (t == null) {
      throw const ApiException('Sign in required to view profile', 401);
    }
    if (t == 'preview-demo-token') {
      return _buildPreviewUserProfile(userId);
    }
    return profileRepo.fetchUserProfile(t, userId);
  }

  UserFullProfile _buildPreviewUserProfile(String userId) {
    final self = me;
    if (self != null && self.id == userId) {
      final selfPub = PublicProfile(
        id: self.id,
        publicHandle: self.publicHandle,
        nickname: self.nickname,
        gender: self.gender,
        role: self.role,
        languages: self.languages,
        moods: self.moods,
        avatarId: self.avatarId,
        bio: self.bio,
        availabilityHours: self.availabilityHours,
        voiceIntroUrl: self.voiceIntroUrl,
        isVerifiedHost: self.isVerifiedHost,
        trustScore: self.trustScore,
        isOnline: self.isOnline,
        isBusy: self.isBusy,
        acceptsAudio: self.acceptsAudio,
        acceptsVideo: self.acceptsVideo,
      );
      final isFem = self.isFemale;
      return UserFullProfile(
        profile: selfPub,
        followStatus: 'SELF',
        incomingFollowStatus: 'NONE',
        stats: ProfileStats(
          followersCount: isFem ? 18 : 3,
          followingCount: isFem ? 2 : 5,
          audioSeconds: isFem ? 1480 : 620,
          videoSeconds: isFem ? 430 : 145,
          totalCalls: isFem ? 24 : 9,
          ratingAvg: 4.9,
          ratingCount: isFem ? 16 : 4,
        ),
        followers: const [
          ProfileFollowerEntry(
            id: 'demo-boy-1',
            publicHandle: 'KD-7741',
            nickname: 'Arjun_99',
            avatarId: 'av-1',
            gender: 'MALE',
            isOnline: true,
          ),
        ],
        reviews: const [
          ProfileReviewEntry(
            id: 'prev-rev-self-1',
            stars: 5,
            vibeTag: 'Great Listener',
            createdAt: '2026-12-30T10:00:00.000Z',
            rater: ProfileFollowerEntry(
              id: 'h-1',
              publicHandle: 'KD-2048',
              nickname: 'Nila_M',
              avatarId: 'av-2',
              gender: 'FEMALE',
              isOnline: true,
            ),
          ),
        ],
        hasSparksSection: isFem,
        sparksUnlocked: isFem,
        sparksCount: isFem ? _previewSelfSparks.length : 0,
        sparks: isFem ? List<SparkItem>.from(_previewSelfSparks) : const [],
      );
    }

    final matchedHost = hosts.where((h) => h.id == userId).toList();
    final target = matchedHost.isNotEmpty
        ? matchedHost.first
        : const PublicProfile(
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
            ratingAvg: 4.8,
            ratingCount: 6,
          );

    final isFemTarget = target.gender == 'FEMALE';
    final feedMatch = sparksFeed.cast<SparkFeedEntry?>().firstWhere(
          (e) => e?.host.id == target.id,
          orElse: () => null,
        );
    final fStatus = _previewFollowMap[target.id] ?? feedMatch?.followStatus ?? 'NONE';
    final unlocked = fStatus == 'ACCEPTED' || (feedMatch?.isUnlocked ?? false);
    return UserFullProfile(
      profile: target,
      followStatus: fStatus,
      incomingFollowStatus: _previewIncomingReqMap[target.id] ?? 'NONE',
      stats: ProfileStats(
        followersCount: isFemTarget ? 28 : 4,
        followingCount: 3,
        audioSeconds: isFemTarget ? 2140 : 890,
        videoSeconds: isFemTarget ? 640 : 210,
        totalCalls: isFemTarget ? 32 : 12,
        ratingAvg: target.ratingAvg > 0 ? target.ratingAvg : 4.8,
        ratingCount: target.ratingCount > 0 ? target.ratingCount : 11,
      ),
      followers: const [
        ProfileFollowerEntry(
          id: 'demo-boy-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          avatarId: 'av-1',
          gender: 'MALE',
          isOnline: true,
        ),
        ProfileFollowerEntry(
          id: 'm-prev-2',
          publicHandle: 'KD-5512',
          nickname: 'Kiran_V',
          avatarId: 'av-3',
          gender: 'MALE',
          isOnline: false,
        ),
      ],
      reviews: const [
        ProfileReviewEntry(
          id: 'prev-rev-1',
          stars: 5,
          vibeTag: 'Warm Voice',
          createdAt: '2026-12-30T09:00:00.000Z',
          rater: ProfileFollowerEntry(
            id: 'demo-boy-1',
            publicHandle: 'KD-7741',
            nickname: 'Arjun_99',
            avatarId: 'av-1',
            gender: 'MALE',
            isOnline: true,
          ),
        ),
        ProfileReviewEntry(
          id: 'prev-rev-2',
          stars: 5,
          vibeTag: 'Movie Buff',
          createdAt: '2026-12-29T18:00:00.000Z',
          rater: ProfileFollowerEntry(
            id: 'm-prev-2',
            publicHandle: 'KD-5512',
            nickname: 'Kiran_V',
            avatarId: 'av-3',
            gender: 'MALE',
            isOnline: false,
          ),
        ),
      ],
      hasSparksSection: isFemTarget,
      sparksUnlocked: unlocked,
      sparksCount: isFemTarget ? 2 : 0,
      sparks: (isFemTarget && unlocked) ? List<SparkItem>.from(_previewSelfSparks) : const [],
    );
  }

  void _syncPreviewSparksFeed() {
    sparksFeed = sparksFeed
        .map(
          (e) => SparkFeedEntry(
            host: e.host,
            followStatus: e.host.id == me?.id ? 'SELF' : (_previewFollowMap[e.host.id] ?? 'NONE'),
            isUnlocked: e.host.id == me?.id || _previewFollowMap[e.host.id] == 'ACCEPTED',
            activeCount: e.activeCount,
            hasUnseen: e.hasUnseen,
            latestCreatedAt: e.latestCreatedAt,
          ),
        )
        .toList();
    pendingFollowRequestsCount = (me?.isFemale ?? false)
        ? _previewIncomingReqMap.values.where((v) => v == 'PENDING').length
        : 0;
    notifyListeners();
  }

  Future<String> sendFollowRequest(String userId) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      _previewFollowMap[userId] = 'PENDING';
      _syncPreviewSparksFeed();
      return 'PENDING';
    }
    final status = await profileRepo.sendFollowRequest(t, userId);
    await refreshSparksFeed();
    return status;
  }

  Future<void> unfollowOrCancel(String userId) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      _previewFollowMap.remove(userId);
      _syncPreviewSparksFeed();
      return;
    }
    await profileRepo.unfollowOrCancel(t, userId);
    await refreshSparksFeed();
  }

  Future<FollowRequestsSnapshot> fetchFollowRequests() async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      const candidates = [
        PublicProfile(
          id: 'demo-boy-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml', 'en'],
          moods: ['Films'],
          avatarId: 'av-1',
          bio: 'Malayalam movies & late night chai talks',
          isVerifiedHost: false,
          trustScore: 98,
          isOnline: true,
          isBusy: false,
          ratingAvg: 4.8,
          ratingCount: 6,
        ),
        PublicProfile(
          id: 'm-prev-2',
          publicHandle: 'KD-5512',
          nickname: 'Kiran_V',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml'],
          moods: ['Chill Talk'],
          avatarId: 'av-3',
          bio: 'Everyday chill conversations',
          isVerifiedHost: false,
          trustScore: 96,
          isOnline: false,
          isBusy: false,
          ratingAvg: 4.7,
          ratingCount: 4,
        ),
      ];
      final reqs = candidates
          .where((p) => _previewIncomingReqMap[p.id] == 'PENDING')
          .map(
            (p) => FollowRequestEntry(
              profile: p,
              status: 'PENDING',
              requestedAt: DateTime.now().toIso8601String(),
              audioSeconds: 620,
              videoSeconds: 145,
              ratingAvg: p.ratingAvg,
              ratingCount: p.ratingCount,
            ),
          )
          .toList();
      final fols = candidates
          .where((p) => _previewIncomingReqMap[p.id] == 'ACCEPTED')
          .map(
            (p) => FollowRequestEntry(
              profile: p,
              status: 'ACCEPTED',
              requestedAt: DateTime.now().toIso8601String(),
              audioSeconds: 620,
              videoSeconds: 145,
              ratingAvg: p.ratingAvg,
              ratingCount: p.ratingCount,
            ),
          )
          .toList();
      final followingList = sparksFeed
          .where((e) => _previewFollowMap[e.host.id] == 'PENDING' || _previewFollowMap[e.host.id] == 'ACCEPTED')
          .map(
            (e) => FollowRequestEntry(
              profile: e.host,
              status: _previewFollowMap[e.host.id] ?? 'PENDING',
              requestedAt: DateTime.now().toIso8601String(),
            ),
          )
          .toList();
      return FollowRequestsSnapshot(
        requests: reqs,
        followers: fols,
        following: followingList,
      );
    }
    return profileRepo.fetchFollowRequests(t);
  }

  Future<bool> respondFollowRequest(String followerId, {required bool accept}) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      if (accept) {
        _previewIncomingReqMap[followerId] = 'ACCEPTED';
      } else {
        _previewIncomingReqMap.remove(followerId);
      }
      _syncPreviewSparksFeed();
      return accept;
    }
    final accepted = await profileRepo.respondFollowRequest(t, followerId, accept: accept);
    await refreshSparksFeed();
    return accepted;
  }

  Future<void> removeFollower(String followerId) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      _previewIncomingReqMap.remove(followerId);
      _syncPreviewSparksFeed();
      return;
    }
    await profileRepo.removeFollower(t, followerId);
    await refreshSparksFeed();
  }

  Future<SparkItem> postSpark({
    required String mediaType,
    String? caption,
    String? mediaUrl,
    String bgTone = 'plum',
  }) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      final item = SparkItem(
        id: 'preview-spark-${DateTime.now().millisecondsSinceEpoch}',
        mediaType: mediaType,
        caption: (caption ?? '').trim(),
        mediaUrl: mediaUrl,
        bgTone: bgTone,
        expiresAt: DateTime.now().add(const Duration(hours: 24)).toIso8601String(),
        createdAt: DateTime.now().toIso8601String(),
        viewedByMe: true,
        viewCount: 0,
      );
      _previewSelfSparks.insert(0, item);
      _syncPreviewSparksFeed();
      return item;
    }
    final spark = await profileRepo.postSpark(
      t,
      mediaType: mediaType,
      caption: caption,
      mediaUrl: mediaUrl,
      bgTone: bgTone,
    );
    await refreshSparksFeed();
    return spark;
  }

  Future<void> deleteSpark(String sparkId) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      _previewSelfSparks.removeWhere((s) => s.id == sparkId);
      _syncPreviewSparksFeed();
      return;
    }
    await profileRepo.deleteSpark(t, sparkId);
    await refreshSparksFeed();
  }

  Future<void> markSparkViewed(String sparkId) async {
    final t = token;
    if (t == null || t == 'preview-demo-token') return;
    try {
      await profileRepo.markSparkViewed(t, sparkId);
    } catch (_) {}
  }

  Future<Map<String, dynamic>> reactToSpark(String sparkId, String emoji) async {
    final t = token;
    if (t == null) throw const ApiException('Sign in required', 401);
    if (t == 'preview-demo-token') {
      return {
        'reacted': true,
        'myReaction': emoji,
        'reactionCount': 1,
        'reactions': [
          {'emoji': emoji, 'count': 1},
        ],
      };
    }
    return profileRepo.reactToSpark(t, sparkId, emoji);
  }

  Future<void> refreshHostLeaderboard({bool notify = true}) async {
    final t = token;
    if (t == null || t == 'preview-demo-token') return;
    try {
      final boards = await Future.wait([
        callRepo.fetchLeaderboard(t, period: 'daily'),
        callRepo.fetchLeaderboard(t, period: 'weekly'),
      ]);
      dailyLeaderboard = boards[0].leaderboard;
      myDailyRank = boards[0].myRank;
      weeklyLeaderboard = boards[1].leaderboard;
      myWeeklyRank = boards[1].myRank;
      if (notify) notifyListeners();
    } catch (_) {
      // Ignore transient leaderboard fetch failure
    }
  }

  void setLeaderboardPeriod(String period) {
    final next = period == 'weekly' ? 'weekly' : 'daily';
    if (leaderboardPeriod == next) return;
    leaderboardPeriod = next;
    notifyListeners();
  }

  Future<void> refreshHostsAndFavorites() async {
    final t = token;
    if (t == null) return;
    try {
      final results = await Future.wait([
        callRepo.fetchHosts(t),
        callRepo.fetchFavorites(t),
      ]);
      hosts = results[0];
      favorites = results[1] as List<FavoriteProfile>;
      notifyListeners();
    } catch (_) {
      // Ignore
    }
  }

  Future<void> toggleOnlinePresence() async {
    if (token == null || me == null) return;
    final next = !me!.isOnline;
    if (token == 'preview-demo-token') {
      me = me!.copyWith(isOnline: next);
      notifyListeners();
      return;
    }
    final res = await callRepo.updatePresenceAndCallModes(token!, isOnline: next);
    me = me!.copyWith(
      isOnline: res['isOnline'] ?? next,
      acceptsAudio: res['acceptsAudio'] ?? me!.acceptsAudio,
      acceptsVideo: res['acceptsVideo'] ?? me!.acceptsVideo,
    );
    notifyListeners();
    await refreshHostsAndFavorites();
  }

  Future<bool> setHostCallModes({bool? acceptsAudio, bool? acceptsVideo}) async {
    if (token == null || me == null) return false;
    final nextAudio = acceptsAudio ?? me!.acceptsAudio;
    final nextVideo = acceptsVideo ?? me!.acceptsVideo;
    if (!nextAudio && !nextVideo) {
      showNotice('Keep at least Audio or Video enabled, or tap Go Offline.');
      return false;
    }
    if (token == 'preview-demo-token') {
      me = me!.copyWith(acceptsAudio: nextAudio, acceptsVideo: nextVideo);
      hosts = hosts
          .map((h) => h.id == me!.id
              ? PublicProfile(
                  id: h.id,
                  publicHandle: h.publicHandle,
                  nickname: h.nickname,
                  gender: h.gender,
                  role: h.role,
                  languages: h.languages,
                  moods: h.moods,
                  avatarId: h.avatarId,
                  bio: h.bio,
                  availabilityHours: h.availabilityHours,
                  voiceIntroUrl: h.voiceIntroUrl,
                  isVerifiedHost: h.isVerifiedHost,
                  trustScore: h.trustScore,
                  isOnline: h.isOnline,
                  isBusy: h.isBusy,
                  acceptsAudio: nextAudio,
                  acceptsVideo: nextVideo,
                  ratingAvg: h.ratingAvg,
                  ratingCount: h.ratingCount,
                  completedCalls: h.completedCalls,
                  topVibeTag: h.topVibeTag,
                )
              : h)
          .toList();
      notifyListeners();
      return true;
    }
    final res = await callRepo.updatePresenceAndCallModes(
      token!,
      acceptsAudio: nextAudio,
      acceptsVideo: nextVideo,
    );
    me = me!.copyWith(
      isOnline: res['isOnline'] ?? me!.isOnline,
      acceptsAudio: res['acceptsAudio'] ?? nextAudio,
      acceptsVideo: res['acceptsVideo'] ?? nextVideo,
    );
    notifyListeners();
    await refreshHostsAndFavorites();
    return true;
  }

  PublicProfile _resolvePeer(String userId) {
    for (final h in hosts) {
      if (h.id == userId) return h;
    }
    for (final f in favorites) {
      if (f.id == userId) return f;
    }
    for (final r in recentCalls) {
      if (r.peer.id == userId) return r.peer;
    }
    return PublicProfile(
      id: userId,
      publicHandle: 'CN-2048',
      nickname: 'Speaker',
      gender: (me?.isFemale ?? false) ? 'MALE' : 'FEMALE',
      role: (me?.isFemale ?? false) ? 'CALLER' : 'HOST',
      languages: const ['ml'],
      moods: const ['Chill Talk'],
      avatarId: 'av-2',
      bio: '',
      isVerifiedHost: !(me?.isFemale ?? false),
      trustScore: 100,
      isOnline: true,
      isBusy: false,
    );
  }

  void setActiveCallFromSession(ActiveCallSession session) {
    _previewRingTimer?.cancel();
    activeCall = session;
    callMinimized = false;
    activeCallElapsedSeconds = session.durationSeconds;
    callReceipt = null;
    notifyListeners();
  }

  Future<bool> startDirectCall(String calleeId, String callType, {String? topic}) async {
    if (token == null) return false;
    if (me?.isFemale ?? false) return false;
    PublicProfile? knownPeer;
    for (final h in hosts) {
      if (h.id == calleeId) {
        knownPeer = h;
        break;
      }
    }
    if (knownPeer == null) {
      for (final f in favorites) {
        if (f.id == calleeId) {
          knownPeer = f;
          break;
        }
      }
    }
    if (knownPeer == null) {
      for (final r in recentCalls) {
        if (r.peer.id == calleeId) {
          knownPeer = r.peer;
          break;
        }
      }
    }
    if (knownPeer != null && !knownPeer.isOnline) {
      showNotice('${knownPeer.nickname} is currently offline.');
      return false;
    }
    if (knownPeer != null && knownPeer.isBusy) {
      showNotice('${knownPeer.nickname} is currently in another call.');
      return false;
    }
    if ((me?.isMale ?? false) && !hasSufficientCoinsForCall(callType)) {
      redirectToWalletForRecharge(callType);
      return false;
    }
    if (token == 'preview-demo-token') {
      _previewRingTimer?.cancel();
      final peer = _resolvePeer(calleeId);
      final previewCallId = 'preview-call-${DateTime.now().millisecondsSinceEpoch}';
      activeCall = ActiveCallSession(
        callId: previewCallId,
        roomName: 'preview-room-$calleeId',
        callType: callType,
        topic: topic ?? selectedMood,
        language: selectedLanguage,
        peer: peer,
        media: MediaSessionInfo(mode: 'preview', roomName: 'preview-room-$calleeId'),
        freeVibeCheckSeconds: rates.freeVibeCheckSeconds,
        ratePerMin: callType == 'VIDEO' ? rates.videoCoinsPerMin : rates.audioCoinsPerMin,
        callStatus: 'RINGING',
        durationSeconds: 0,
        isInitiator: true,
      );
      callMinimized = false;
      activeCallElapsedSeconds = 0;
      callReceipt = null;
      notifyListeners();

      _previewRingTimer = Timer(const Duration(milliseconds: 1300), () {
        if (activeCall?.callId == previewCallId && activeCall?.callStatus == 'RINGING') {
          activeCall = activeCall!.copyWith(callStatus: 'ACTIVE', durationSeconds: 0);
          notifyListeners();
        }
      });
      return true;
    }
    try {
      final session = await callRepo.startDirectCall(
        token!,
        calleeId: calleeId,
        callType: callType,
        topic: topic ?? selectedMood,
        language: selectedLanguage,
      );
      activeCall = session;
      callMinimized = false;
      activeCallElapsedSeconds = session.durationSeconds;
      callReceipt = null;
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      if (e.statusCode == 402) {
        redirectToWalletForRecharge(callType);
        return false;
      }
      rethrow;
    }
  }

  Future<void> acceptIncomingCall() async {
    final call = incomingCall;
    if (call == null || token == null) return;
    _markCallHandled(call.callId);
    await SecurityBridge.stopRingtone();
    incomingCall = null;
    activeCall = call.copyWith(callStatus: 'ACTIVE', durationSeconds: 0);
    callMinimized = false;
    activeCallElapsedSeconds = 0;
    socketService.emit('call:accept', {
      'callId': call.callId,
      'callerId': call.peer.id,
    });
    callRepo.acceptCall(token!, call.callId).catchError((_) {});
    notifyListeners();
  }

  void rejectIncomingCall() {
    final call = incomingCall;
    if (call == null) return;
    // Girls cannot decline incoming ringing calls per current requirement
    if (me?.isFemale ?? false) return;
    _markCallHandled(call.callId);
    SecurityBridge.stopRingtone();
    incomingCall = null;
    socketService.emit('call:reject', {
      'callId': call.callId,
      'callerId': call.peer.id,
    });
    notifyListeners();
  }

  void finishActiveCall(CallEndSummary summary, {bool showReceipt = true}) {
    _previewRingTimer?.cancel();
    _previewRingTimer = null;
    _markCallHandled(summary.callId);
    _markCallHandled(activeCall?.callId);
    activeCall = null;
    callMinimized = false;
    activeCallElapsedSeconds = 0;
    _activeCallHangupHandler = null;
    callReceipt = showReceipt ? summary : null;
    SecurityBridge.setSecureScreen(false);
    SecurityBridge.stopRingtone();
    SecurityBridge.stopOngoingCallService();
    notifyListeners();
    refreshAll();
  }

  void dismissReceipt() {
    callReceipt = null;
    notifyListeners();
    refreshAll();
  }

  Future<bool> toggleFavorite(String userId) async {
    if (token == null) return false;
    final isFav = favorites.any((f) => f.id == userId);
    if (token == 'preview-demo-token') {
      if (isFav) {
        favorites = favorites.where((f) => f.id != userId).toList();
      } else {
        final peer = _resolvePeer(userId);
        favorites = [
          FavoriteProfile(
            id: peer.id,
            publicHandle: peer.publicHandle,
            nickname: peer.nickname,
            gender: peer.gender,
            role: peer.role,
            languages: peer.languages,
            moods: peer.moods,
            avatarId: peer.avatarId,
            bio: peer.bio,
            availabilityHours: peer.availabilityHours,
            isVerifiedHost: peer.isVerifiedHost,
            trustScore: peer.trustScore,
            isOnline: peer.isOnline,
            isBusy: peer.isBusy,
            favoritedAt: DateTime.now().toIso8601String(),
          ),
          ...favorites,
        ];
      }
      notifyListeners();
      return !isFav;
    }

    await callRepo.toggleFavorite(token!, userId, add: !isFav);
    await refreshAll();
    return !isFav;
  }

  Future<void> savePinNote(String userId, String note) async {
    if (token == null) return;
    if (token == 'preview-demo-token') {
      final idx = favorites.indexWhere((f) => f.id == userId);
      if (idx >= 0) {
        final old = favorites[idx];
        final updated = FavoriteProfile(
          id: old.id,
          publicHandle: old.publicHandle,
          nickname: old.nickname,
          gender: old.gender,
          role: old.role,
          languages: old.languages,
          moods: old.moods,
          avatarId: old.avatarId,
          bio: old.bio,
          availabilityHours: old.availabilityHours,
          isVerifiedHost: old.isVerifiedHost,
          trustScore: old.trustScore,
          isOnline: old.isOnline,
          isBusy: old.isBusy,
          favoritedAt: old.favoritedAt,
          note: note,
        );
        final list = [...favorites];
        list[idx] = updated;
        favorites = list;
      } else {
        final peer = _resolvePeer(userId);
        favorites = [
          FavoriteProfile(
            id: peer.id,
            publicHandle: peer.publicHandle,
            nickname: peer.nickname,
            gender: peer.gender,
            role: peer.role,
            languages: peer.languages,
            moods: peer.moods,
            avatarId: peer.avatarId,
            bio: peer.bio,
            availabilityHours: peer.availabilityHours,
            isVerifiedHost: peer.isVerifiedHost,
            trustScore: peer.trustScore,
            isOnline: peer.isOnline,
            isBusy: peer.isBusy,
            favoritedAt: DateTime.now().toIso8601String(),
            note: note,
          ),
          ...favorites,
        ];
      }
      notifyListeners();
      return;
    }
    await callRepo.savePinNote(token!, userId, note);
    await refreshAll();
  }

  void updateCoinBalanceLocally(int coins) {
    if (me == null) return;
    me = me!.copyWith(coinBalance: coins.clamp(0, 99999999));
    notifyListeners();
  }

  void applySettledCallBalances({int? callerCoinBalance, int? hostEarningsPaise}) {
    if (me == null) return;
    var changed = false;
    if (me!.isMale && callerCoinBalance != null) {
      me = me!.copyWith(coinBalance: callerCoinBalance.clamp(0, 99999999));
      changed = true;
    } else if (me!.isFemale && hostEarningsPaise != null) {
      me = me!.copyWith(hostEarningsPaise: hostEarningsPaise.clamp(0, 999999999));
      changed = true;
    }
    if (changed) notifyListeners();
  }

  void addCoinsLocally(int deltaCoins) {
    if (me == null) return;
    me = me!.copyWith(coinBalance: (me!.coinBalance + deltaCoins).clamp(0, 99999999));
    notifyListeners();
  }

  void markFirstRechargeUsedLocally() {
    if (walletSummary != null) {
      final prev = walletSummary!;
      if (!prev.isFirstRechargeAvailable) return;
      walletSummary = WalletSummary(
        coinBalance: me?.coinBalance ?? prev.coinBalance,
        hostEarningsPaise: prev.hostEarningsPaise,
        minPayoutPaise: prev.minPayoutPaise,
        isFirstRechargeAvailable: false,
        dailyCheckin: prev.dailyCheckin,
        dailyStreak: prev.dailyStreak,
        hostStats: prev.hostStats,
        transactions: prev.transactions,
        payouts: prev.payouts,
      );
    } else if (me != null) {
      walletSummary = WalletSummary(
        coinBalance: me!.coinBalance,
        hostEarningsPaise: me!.hostEarningsPaise,
        minPayoutPaise: 120000,
        isFirstRechargeAvailable: false,
        transactions: const [],
        payouts: const [],
      );
    }
    notifyListeners();
  }

  void markDailyCheckinClaimedLocally({int? coinBalance, int? streakDays}) {
    if (coinBalance != null && me != null) {
      me = me!.copyWith(coinBalance: coinBalance.clamp(0, 99999999));
    }
    if (walletSummary != null) {
      final prev = walletSummary!;
      walletSummary = WalletSummary(
        coinBalance: coinBalance ?? prev.coinBalance,
        hostEarningsPaise: prev.hostEarningsPaise,
        minPayoutPaise: prev.minPayoutPaise,
        isFirstRechargeAvailable: prev.isFirstRechargeAvailable,
        dailyCheckin: DailyCheckinState(
          claimedToday: true,
          streakCount: streakDays ?? ((prev.dailyCheckin?.streakCount ?? 0) + 1),
        ),
        dailyStreak: prev.dailyStreak,
        hostStats: prev.hostStats,
        transactions: prev.transactions,
        payouts: prev.payouts,
      );
    }
    notifyListeners();
  }

  @override
  void dispose() {
    _incomingPoller?.cancel();
    _previewRingTimer?.cancel();
    socketService.disconnect();
    super.dispose();
  }
}
