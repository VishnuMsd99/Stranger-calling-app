import 'user_profile.dart';

int _toIntVal(dynamic v, [int fallback = 0]) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

double? _toNullableDouble(dynamic v) {
  if (v == null) return null;
  if (v is double) return v;
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

bool _toBoolVal(dynamic v, [bool fallback = false]) {
  if (v is bool) return v;
  if (v is num) return v != 0;
  if (v is String) return v == 'true' || v == '1';
  return fallback;
}

String formatDurationSecondsCompact(int totalSeconds) {
  if (totalSeconds <= 0) return '0s';
  final hours = totalSeconds ~/ 3600;
  final mins = (totalSeconds % 3600) ~/ 60;
  final secs = totalSeconds % 60;
  if (hours > 0) return '${hours}h ${mins}m';
  if (mins > 0) return '${mins}m ${secs}s';
  return '${secs}s';
}

class SparkFeedEntry {
  final PublicProfile host;
  final String followStatus; // 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED'
  final bool isUnlocked;
  final int activeCount;
  final bool hasUnseen;
  final String? latestCreatedAt;

  const SparkFeedEntry({
    required this.host,
    required this.followStatus,
    required this.isUnlocked,
    required this.activeCount,
    required this.hasUnseen,
    this.latestCreatedAt,
  });

  factory SparkFeedEntry.fromJson(Map<String, dynamic> json) {
    return SparkFeedEntry(
      host: PublicProfile.fromJson((json['host'] as Map<String, dynamic>?) ?? const {}),
      followStatus: (json['followStatus'] as String?) ?? 'NONE',
      isUnlocked: _toBoolVal(json['isUnlocked']),
      activeCount: _toIntVal(json['activeCount']),
      hasUnseen: _toBoolVal(json['hasUnseen'], true),
      latestCreatedAt: json['latestCreatedAt'] as String?,
    );
  }
}

class SparkReactionCount {
  final String emoji;
  final int count;

  const SparkReactionCount({
    required this.emoji,
    required this.count,
  });

  factory SparkReactionCount.fromJson(Map<String, dynamic> json) {
    return SparkReactionCount(
      emoji: (json['emoji'] as String?) ?? '❤️',
      count: _toIntVal(json['count']),
    );
  }
}

class SparkItem {
  final String id;
  final String mediaType; // 'TEXT' | 'AUDIO' | 'IMAGE' | 'VIDEO'
  final String caption;
  final String? mediaUrl;
  final String bgTone;
  final String expiresAt;
  final String createdAt;
  final bool viewedByMe;
  final int? viewCount;
  final String? myReaction;
  final int reactionCount;
  final List<SparkReactionCount> reactions;

  const SparkItem({
    required this.id,
    required this.mediaType,
    required this.caption,
    this.mediaUrl,
    required this.bgTone,
    required this.expiresAt,
    required this.createdAt,
    required this.viewedByMe,
    this.viewCount,
    this.myReaction,
    this.reactionCount = 0,
    this.reactions = const [],
  });

  factory SparkItem.fromJson(Map<String, dynamic> json) {
    return SparkItem(
      id: (json['id'] as String?) ?? '',
      mediaType: (json['mediaType'] as String?) ?? 'TEXT',
      caption: (json['caption'] as String?) ?? '',
      mediaUrl: json['mediaUrl'] as String?,
      bgTone: (json['bgTone'] as String?) ?? 'plum',
      expiresAt: (json['expiresAt'] as String?) ?? '',
      createdAt: (json['createdAt'] as String?) ?? '',
      viewedByMe: _toBoolVal(json['viewedByMe']),
      viewCount: json['viewCount'] == null ? null : _toIntVal(json['viewCount']),
      myReaction: json['myReaction'] as String?,
      reactionCount: _toIntVal(json['reactionCount']),
      reactions: (json['reactions'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(SparkReactionCount.fromJson)
          .toList(),
    );
  }
}

class ProfileStats {
  final int followersCount;
  final int followingCount;
  final int audioSeconds;
  final int videoSeconds;
  final int totalCalls;
  final double? ratingAvg;
  final int ratingCount;

  const ProfileStats({
    this.followersCount = 0,
    this.followingCount = 0,
    this.audioSeconds = 0,
    this.videoSeconds = 0,
    this.totalCalls = 0,
    this.ratingAvg,
    this.ratingCount = 0,
  });

  factory ProfileStats.fromJson(Map<String, dynamic> json) {
    return ProfileStats(
      followersCount: _toIntVal(json['followersCount']),
      followingCount: _toIntVal(json['followingCount']),
      audioSeconds: _toIntVal(json['audioSeconds']),
      videoSeconds: _toIntVal(json['videoSeconds']),
      totalCalls: _toIntVal(json['totalCalls']),
      ratingAvg: _toNullableDouble(json['ratingAvg']),
      ratingCount: _toIntVal(json['ratingCount']),
    );
  }
}

class ProfileFollowerEntry {
  final String id;
  final String publicHandle;
  final String nickname;
  final String avatarId;
  final String gender;
  final bool isOnline;
  final String acceptedAt;

  const ProfileFollowerEntry({
    required this.id,
    required this.publicHandle,
    required this.nickname,
    required this.avatarId,
    required this.gender,
    this.isOnline = false,
    this.acceptedAt = '',
  });

  factory ProfileFollowerEntry.fromJson(Map<String, dynamic> json) {
    return ProfileFollowerEntry(
      id: (json['id'] as String?) ?? '',
      publicHandle: (json['publicHandle'] as String?) ?? '',
      nickname: (json['nickname'] as String?) ?? 'Member',
      avatarId: (json['avatarId'] as String?) ?? 'av-1',
      gender: (json['gender'] as String?) ?? 'MALE',
      isOnline: _toBoolVal(json['isOnline']),
      acceptedAt: (json['acceptedAt'] as String?) ?? '',
    );
  }
}

class ProfileReviewEntry {
  final String id;
  final int stars;
  final String vibeTag;
  final String createdAt;
  final ProfileFollowerEntry rater;

  const ProfileReviewEntry({
    required this.id,
    required this.stars,
    required this.vibeTag,
    required this.createdAt,
    required this.rater,
  });

  factory ProfileReviewEntry.fromJson(Map<String, dynamic> json) {
    return ProfileReviewEntry(
      id: (json['id'] as String?) ?? '',
      stars: _toIntVal(json['stars'], 5),
      vibeTag: (json['vibeTag'] as String?) ?? 'Great Listener',
      createdAt: (json['createdAt'] as String?) ?? '',
      rater: ProfileFollowerEntry.fromJson((json['rater'] as Map<String, dynamic>?) ?? const {}),
    );
  }
}

class UserFullProfile {
  final PublicProfile profile;
  final String followStatus; // 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED'
  final String incomingFollowStatus; // 'NONE' | 'PENDING' | 'ACCEPTED'
  final ProfileStats stats;
  final List<ProfileFollowerEntry> followers;
  final List<ProfileReviewEntry> reviews;
  final bool hasSparksSection;
  final bool sparksUnlocked;
  final int sparksCount;
  final List<SparkItem> sparks;

  const UserFullProfile({
    required this.profile,
    required this.followStatus,
    required this.incomingFollowStatus,
    required this.stats,
    required this.followers,
    required this.reviews,
    required this.hasSparksSection,
    required this.sparksUnlocked,
    required this.sparksCount,
    required this.sparks,
  });

  factory UserFullProfile.fromJson(Map<String, dynamic> json) {
    final followObj = (json['follow'] as Map<String, dynamic>?) ?? const {};
    final sparksObj = json['sparks'] as Map<String, dynamic>?;
    return UserFullProfile(
      profile: PublicProfile.fromJson((json['profile'] as Map<String, dynamic>?) ?? const {}),
      followStatus: (followObj['status'] as String?) ?? 'NONE',
      incomingFollowStatus: (followObj['incomingStatus'] as String?) ?? 'NONE',
      stats: ProfileStats.fromJson((json['stats'] as Map<String, dynamic>?) ?? const {}),
      followers: (json['followers'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(ProfileFollowerEntry.fromJson)
          .toList(),
      reviews: (json['reviews'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(ProfileReviewEntry.fromJson)
          .toList(),
      hasSparksSection: sparksObj != null,
      sparksUnlocked: _toBoolVal(sparksObj?['isUnlocked']),
      sparksCount: _toIntVal(sparksObj?['count']),
      sparks: (sparksObj?['items'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(SparkItem.fromJson)
          .toList(),
    );
  }
}

class FollowRequestEntry {
  final PublicProfile profile;
  final String status;
  final String requestedAt;
  final int audioSeconds;
  final int videoSeconds;
  final double? ratingAvg;
  final int ratingCount;

  const FollowRequestEntry({
    required this.profile,
    required this.status,
    required this.requestedAt,
    this.audioSeconds = 0,
    this.videoSeconds = 0,
    this.ratingAvg,
    this.ratingCount = 0,
  });

  factory FollowRequestEntry.fromJson(Map<String, dynamic> json) {
    return FollowRequestEntry(
      profile: PublicProfile.fromJson((json['profile'] as Map<String, dynamic>?) ?? const {}),
      status: (json['status'] as String?) ?? 'PENDING',
      requestedAt: (json['requestedAt'] as String?) ?? '',
      audioSeconds: _toIntVal(json['audioSeconds']),
      videoSeconds: _toIntVal(json['videoSeconds']),
      ratingAvg: _toNullableDouble(json['ratingAvg']),
      ratingCount: _toIntVal(json['ratingCount']),
    );
  }
}

class FollowRequestsSnapshot {
  final List<FollowRequestEntry> requests;
  final List<FollowRequestEntry> followers;
  final List<FollowRequestEntry> following;

  const FollowRequestsSnapshot({
    this.requests = const [],
    this.followers = const [],
    this.following = const [],
  });
}
