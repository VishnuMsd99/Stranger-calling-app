import '../models/call_models.dart';
import '../models/user_profile.dart';
import '../services/api_client.dart';

class DiscoveryMeta {
  final String appName;
  final bool allowDemoLogin;
  final bool paymentSandboxEnabled;
  final List<LanguageOption> languages;
  final List<String> moods;
  final RateConfig rates;
  final String announcementText;
  final bool announcementActive;

  const DiscoveryMeta({
    required this.appName,
    this.allowDemoLogin = true,
    this.paymentSandboxEnabled = false,
    required this.languages,
    required this.moods,
    required this.rates,
    required this.announcementText,
    required this.announcementActive,
  });
}

class CallRepository {
  CallRepository({required ApiClient apiClient}) : _api = apiClient;

  final ApiClient _api;

  Future<DiscoveryMeta> fetchMeta() async {
    final res = await _api.getJson('/api/discovery/meta');
    final langs = (res['languages'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(LanguageOption.fromJson)
        .toList();
    final moods = (res['moods'] as List<dynamic>? ?? []).whereType<String>().toList();
    final rates = RateConfig.fromJson((res['rates'] as Map<String, dynamic>?) ?? const {});
    final ann = (res['announcement'] as Map<String, dynamic>?) ?? const {};
    return DiscoveryMeta(
      appName: (res['appName'] as String?) ?? 'CareNlove',
      allowDemoLogin: res['allowDemoLogin'] as bool? ?? true,
      paymentSandboxEnabled: res['paymentSandboxEnabled'] as bool? ?? false,
      languages: langs,
      moods: moods,
      rates: rates,
      announcementText: (ann['text'] as String?) ?? '',
      announcementActive: ann['active'] as bool? ?? false,
    );
  }

  Future<List<PublicProfile>> fetchHosts(String token, {String language = ''}) async {
    final q = language.isNotEmpty ? '?language=${Uri.encodeQueryComponent(language)}' : '';
    final res = await _api.getJson('/api/discovery/hosts$q', token: token);
    return (res['hosts'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(PublicProfile.fromJson)
        .toList();
  }

  Future<LeaderboardResult> fetchLeaderboard(String token, {String period = 'daily'}) async {
    final safePeriod = period == 'daily' ? 'daily' : 'weekly';
    final res = await _api.getJson('/api/discovery/leaderboard?period=$safePeriod', token: token);
    return LeaderboardResult.fromJson(res);
  }

  Future<Map<String, bool>> updatePresenceAndCallModes(
    String token, {
    bool? isOnline,
    bool? acceptsAudio,
    bool? acceptsVideo,
  }) async {
    final res = await _api.postJson(
      '/api/discovery/presence',
      token: token,
      body: {
        'isOnline': ?isOnline,
        'acceptsAudio': ?acceptsAudio,
        'acceptsVideo': ?acceptsVideo,
      },
    );
    return {
      'isOnline': res['isOnline'] as bool? ?? isOnline ?? true,
      'acceptsAudio': res['acceptsAudio'] as bool? ?? acceptsAudio ?? true,
      'acceptsVideo': res['acceptsVideo'] as bool? ?? acceptsVideo ?? true,
    };
  }

  Future<bool> setPresence(String token, bool isOnline) async {
    final res = await updatePresenceAndCallModes(token, isOnline: isOnline);
    return res['isOnline'] ?? isOnline;
  }

  Future<void> watchBusyHost(String token, String hostId) async {
    await _api.postJson('/api/discovery/watch-free/$hostId', token: token);
  }

  Future<ActiveCallSession> startDirectCall(
    String token, {
    required String calleeId,
    required String callType,
    String topic = 'Chill Talk',
    String language = 'ml',
  }) async {
    final res = await _api.postJson(
      '/api/calls/start',
      token: token,
      body: {
        'targetUserId': calleeId,
        'callType': callType,
        'topic': topic,
        'language': language,
      },
    );
    return ActiveCallSession.fromJson({
      ...res,
      'isInitiator': res['isInitiator'] ?? true,
    });
  }

  Future<Map<String, dynamic>> joinRoulette(
    String token, {
    required String callType,
    required String language,
    required String mood,
  }) {
    return _api.postJson(
      '/api/calls/roulette/join',
      token: token,
      body: {
        'callType': callType,
        'language': language,
        'mood': mood,
        'preferredGender': 'ANY',
      },
    );
  }

  Future<void> leaveRoulette(String token) async {
    await _api.postJson('/api/calls/roulette/leave', token: token);
  }

  Future<ActiveCallSession?> fetchIncomingCall(String token) async {
    final res = await _api.getJson('/api/calls/incoming', token: token);
    final call = res['call'];
    if (call is Map<String, dynamic>) {
      return ActiveCallSession.fromJson(call);
    }
    return null;
  }

  Future<void> acceptCall(String token, String callId) async {
    await _api.postJson('/api/calls/$callId/accept', token: token);
  }

  Future<Map<String, dynamic>> getCallStatus(String token, String callId) {
    return _api.getJson('/api/calls/$callId/status', token: token);
  }

  Future<Map<String, dynamic>> sendHeartbeat(
    String token,
    String callId, {
    int deltaSeconds = 5,
    bool isDarkScreenPaused = false,
  }) {
    return _api.postJson(
      '/api/calls/$callId/heartbeat',
      token: token,
      body: {
        'deltaSeconds': deltaSeconds,
        'isDarkScreenPaused': isDarkScreenPaused,
      },
    );
  }

  Future<bool> setRevealConsent(String token, String callId, bool consent) async {
    final res = await _api.postJson(
      '/api/calls/$callId/reveal',
      token: token,
      body: {'consent': consent},
    );
    return res['mutuallyRevealed'] as bool? ?? false;
  }

  Future<Map<String, dynamic>> sendVideoSwitch(String token, String callId, String action) {
    return _api.postJson(
      '/api/calls/$callId/video-switch',
      token: token,
      body: {'action': action},
    );
  }

  Future<Map<String, dynamic>> sendGift(
    String token,
    String callId, {
    required String giftName,
    required int unitCoins,
    required int quantity,
  }) {
    return _api.postJson(
      '/api/calls/$callId/gift',
      token: token,
      body: {
        'giftName': giftName,
        'giftCoins': unitCoins,
        'quantity': quantity,
      },
    );
  }

  Future<Map<String, dynamic>> endCall(String token, String callId, {String reason = 'USER_ENDED'}) async {
    return _api.postJson('/api/calls/$callId/end', token: token, body: {'reason': reason});
  }

  Future<void> rateCall(String token, String callId, {required int stars, required String vibeTag}) async {
    await _api.postJson(
      '/api/calls/$callId/rate',
      token: token,
      body: {'stars': stars, 'vibeTag': vibeTag},
    );
  }

  Future<String> requestReconnect(String token, String callId, {required String topic}) async {
    final res = await _api.postJson(
      '/api/calls/$callId/reconnect',
      token: token,
      body: {'topic': topic},
    );
    return (res['status'] as String?) ?? 'PENDING';
  }

  Future<List<RecentCallItem>> fetchRecentCalls(String token) async {
    final res = await _api.getJson('/api/calls/recent', token: token);
    return (res['calls'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(RecentCallItem.fromJson)
        .toList();
  }

  Future<List<ReconnectInvite>> fetchReconnects(String token) async {
    final res = await _api.getJson('/api/calls/reconnects', token: token);
    return (res['invites'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(ReconnectInvite.fromJson)
        .toList();
  }

  Future<void> removeReconnect(String token, String inviteId) async {
    await _api.deleteJson('/api/calls/reconnects/$inviteId', token: token);
  }

  Future<List<FavoriteProfile>> fetchFavorites(String token) async {
    final res = await _api.getJson('/api/calls/favorites', token: token);
    return (res['favorites'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FavoriteProfile.fromJson)
        .toList();
  }

  Future<void> toggleFavorite(String token, String targetUserId, {required bool add}) async {
    if (add) {
      await _api.postJson('/api/calls/favorites/$targetUserId', token: token);
    } else {
      await _api.deleteJson('/api/calls/favorites/$targetUserId', token: token);
    }
  }

  Future<void> savePinNote(String token, String targetUserId, String note) async {
    await _api.putJson(
      '/api/calls/favorites/$targetUserId/note',
      token: token,
      body: {'note': note},
    );
  }

  Future<List<IcebreakerCard>> fetchIcebreakers() async {
    final res = await _api.getJson('/api/calls/icebreakers');
    return (res['cards'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(IcebreakerCard.fromJson)
        .toList();
  }

  Future<Map<String, dynamic>> fetchSafetyOverview(String token) {
    return _api.getJson('/api/calls/safety/overview', token: token);
  }

  Future<void> blockUser(String token, String targetUserId) async {
    await _api.postJson('/api/calls/safety/block', token: token, body: {'targetUserId': targetUserId});
  }

  Future<void> unblockUser(String token, String targetUserId) async {
    await _api.deleteJson('/api/calls/safety/blocks/$targetUserId', token: token);
  }

  Future<void> submitReport(
    String token, {
    required String reportedUserId,
    String? callId,
    required String reason,
    String details = '',
    bool blockUser = false,
  }) async {
    await _api.postJson(
      '/api/calls/safety/report',
      token: token,
      body: {
        'reportedUserId': reportedUserId,
        'callId': ?callId,
        'reason': reason,
        'details': details,
        'blockUser': blockUser,
      },
    );
  }
}
