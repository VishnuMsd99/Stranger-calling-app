import '../models/profile_social_models.dart';
import '../services/api_client.dart';

class SparksFeedResult {
  final List<SparkFeedEntry> feed;
  final int pendingFollowRequestsCount;

  const SparksFeedResult({
    this.feed = const [],
    this.pendingFollowRequestsCount = 0,
  });
}

class ProfileRepository {
  ProfileRepository({required ApiClient apiClient}) : _api = apiClient;

  final ApiClient _api;

  Future<SparksFeedResult> fetchSparksFeed(String token) async {
    final res = await _api.getJson('/api/profiles/sparks/feed', token: token);
    final feed = (res['feed'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(SparkFeedEntry.fromJson)
        .toList();
    final pending = (res['pendingFollowRequestsCount'] as num?)?.toInt() ?? 0;
    return SparksFeedResult(feed: feed, pendingFollowRequestsCount: pending);
  }

  Future<UserFullProfile> fetchUserProfile(String token, String userId) async {
    final res = await _api.getJson('/api/profiles/$userId', token: token);
    return UserFullProfile.fromJson(res);
  }

  Future<String> sendFollowRequest(String token, String userId) async {
    final res = await _api.postJson('/api/profiles/$userId/follow', token: token);
    return (res['status'] as String?) ?? 'PENDING';
  }

  Future<void> unfollowOrCancel(String token, String userId) async {
    await _api.deleteJson('/api/profiles/$userId/follow', token: token);
  }

  Future<FollowRequestsSnapshot> fetchFollowRequests(String token) async {
    final res = await _api.getJson('/api/profiles/me/follow-requests', token: token);
    final requests = (res['requests'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FollowRequestEntry.fromJson)
        .toList();
    final followers = (res['followers'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FollowRequestEntry.fromJson)
        .toList();
    final following = (res['following'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FollowRequestEntry.fromJson)
        .toList();
    return FollowRequestsSnapshot(
      requests: requests,
      followers: followers,
      following: following,
    );
  }

  Future<bool> respondFollowRequest(String token, String followerId, {required bool accept}) async {
    final res = await _api.postJson(
      '/api/profiles/follow-requests/$followerId/respond',
      token: token,
      body: {'action': accept ? 'ACCEPT' : 'REJECT'},
    );
    return res['accepted'] as bool? ?? accept;
  }

  Future<void> removeFollower(String token, String followerId) async {
    await _api.deleteJson('/api/profiles/followers/$followerId', token: token);
  }

  Future<SparkItem> postSpark(
    String token, {
    required String mediaType,
    String? caption,
    String? mediaUrl,
    String bgTone = 'plum',
  }) async {
    final res = await _api.postJson(
      '/api/profiles/sparks',
      token: token,
      body: {
        'mediaType': mediaType,
        'caption': ?caption,
        if (mediaUrl != null && mediaUrl.isNotEmpty) 'mediaUrl': mediaUrl,
        'bgTone': bgTone,
      },
    );
    return SparkItem.fromJson((res['spark'] as Map<String, dynamic>?) ?? const {});
  }

  Future<void> deleteSpark(String token, String sparkId) async {
    await _api.deleteJson('/api/profiles/sparks/$sparkId', token: token);
  }

  Future<void> markSparkViewed(String token, String sparkId) async {
    await _api.postJson('/api/profiles/sparks/$sparkId/view', token: token);
  }

  Future<Map<String, dynamic>> reactToSpark(String token, String sparkId, String emoji) {
    return _api.postJson(
      '/api/profiles/sparks/$sparkId/react',
      token: token,
      body: {'emoji': emoji},
    );
  }
}
