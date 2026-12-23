import 'user_profile.dart';

class MediaSessionInfo {
  final String mode; // 'livekit' | 'webrtc-relay'
  final String roomName;
  final String? livekitUrl;
  final String? token;

  const MediaSessionInfo({
    required this.mode,
    required this.roomName,
    this.livekitUrl,
    this.token,
  });

  factory MediaSessionInfo.fromJson(Map<String, dynamic> json) {
    return MediaSessionInfo(
      mode: (json['mode'] as String?) ?? 'livekit',
      roomName: (json['roomName'] as String?) ?? '',
      livekitUrl: json['livekitUrl'] as String?,
      token: json['token'] as String?,
    );
  }
}

class ActiveCallSession {
  final String callId;
  final String roomName;
  final String callType; // 'AUDIO' | 'VIDEO'
  final String? topic;
  final String? matchMode;
  final String? language;
  final PublicProfile peer;
  final MediaSessionInfo media;
  final int freeVibeCheckSeconds;
  final int ratePerMin;
  final String callStatus; // 'RINGING' | 'ACTIVE' | 'ENDED' | 'KILLED'
  final int durationSeconds;
  final bool isInitiator;

  const ActiveCallSession({
    required this.callId,
    required this.roomName,
    required this.callType,
    this.topic,
    this.matchMode,
    this.language,
    required this.peer,
    required this.media,
    required this.freeVibeCheckSeconds,
    this.ratePerMin = 120,
    this.callStatus = 'RINGING',
    this.durationSeconds = 0,
    required this.isInitiator,
  });

  factory ActiveCallSession.fromJson(Map<String, dynamic> json) {
    return ActiveCallSession(
      callId: (json['callId'] as String?) ?? '',
      roomName: (json['roomName'] as String?) ?? '',
      callType: (json['callType'] as String?) ?? 'AUDIO',
      topic: json['topic'] as String?,
      matchMode: json['matchMode'] as String?,
      language: json['language'] as String?,
      peer: PublicProfile.fromJson((json['peer'] as Map<String, dynamic>?) ?? const {}),
      media: MediaSessionInfo.fromJson((json['media'] as Map<String, dynamic>?) ?? const {}),
      freeVibeCheckSeconds: (json['freeVibeCheckSeconds'] as num?)?.toInt() ?? 15,
      ratePerMin: (json['ratePerMin'] as num?)?.toInt() ?? 120,
      callStatus: (json['callStatus'] as String?) ?? 'RINGING',
      durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
      isInitiator: json['isInitiator'] as bool? ?? false,
    );
  }

  ActiveCallSession copyWith({
    String? callType,
    int? ratePerMin,
    String? callStatus,
    int? durationSeconds,
  }) {
    return ActiveCallSession(
      callId: callId,
      roomName: roomName,
      callType: callType ?? this.callType,
      topic: topic,
      matchMode: matchMode,
      language: language,
      peer: peer,
      media: media,
      freeVibeCheckSeconds: freeVibeCheckSeconds,
      ratePerMin: ratePerMin ?? this.ratePerMin,
      callStatus: callStatus ?? this.callStatus,
      durationSeconds: durationSeconds ?? this.durationSeconds,
      isInitiator: isInitiator,
    );
  }
}

class CallEndSummary {
  final String callId;
  final String callType;
  final String topic;
  final String language;
  final PublicProfile peer;
  final int durationSeconds;
  final int coinsSpent;
  final int hostEarnedPaise;
  final int freeVibeCheckSeconds;
  final String? reason;

  const CallEndSummary({
    required this.callId,
    required this.callType,
    required this.topic,
    required this.language,
    required this.peer,
    required this.durationSeconds,
    required this.coinsSpent,
    required this.hostEarnedPaise,
    required this.freeVibeCheckSeconds,
    this.reason,
  });
}

class RecentCallItem {
  final String callId;
  final String callType;
  final String matchMode;
  final String status;
  final int durationSeconds;
  final int coinsCharged;
  final int hostEarnedPaise;
  final String startedAt;
  final String? endedAt;
  final String? endReason;
  final bool isInitiator;
  final bool isFavorite;
  final PublicProfile peer;

  const RecentCallItem({
    required this.callId,
    required this.callType,
    required this.matchMode,
    required this.status,
    required this.durationSeconds,
    required this.coinsCharged,
    required this.hostEarnedPaise,
    required this.startedAt,
    this.endedAt,
    this.endReason,
    required this.isInitiator,
    required this.isFavorite,
    required this.peer,
  });

  factory RecentCallItem.fromJson(Map<String, dynamic> json) {
    return RecentCallItem(
      callId: (json['callId'] as String?) ?? '',
      callType: (json['callType'] as String?) ?? 'AUDIO',
      matchMode: (json['matchMode'] as String?) ?? 'DIRECT',
      status: (json['status'] as String?) ?? 'ENDED',
      durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
      coinsCharged: (json['coinsCharged'] as num?)?.toInt() ?? 0,
      hostEarnedPaise: (json['hostEarnedPaise'] as num?)?.toInt() ?? 0,
      startedAt: (json['startedAt'] as String?) ?? '',
      endedAt: json['endedAt'] as String?,
      endReason: json['endReason'] as String?,
      isInitiator: json['isInitiator'] as bool? ?? false,
      isFavorite: json['isFavorite'] as bool? ?? false,
      peer: PublicProfile.fromJson((json['peer'] as Map<String, dynamic>?) ?? const {}),
    );
  }
}

class ReconnectInvite {
  final String inviteId;
  final String callId;
  final String status; // 'PENDING' | 'MUTUAL'
  final String topic;
  final String language;
  final String expiresAt;
  final PublicProfile peer;

  const ReconnectInvite({
    required this.inviteId,
    required this.callId,
    required this.status,
    required this.topic,
    required this.language,
    required this.expiresAt,
    required this.peer,
  });

  factory ReconnectInvite.fromJson(Map<String, dynamic> json) {
    return ReconnectInvite(
      inviteId: (json['inviteId'] as String?) ?? (json['id'] as String?) ?? '',
      callId: (json['callId'] as String?) ?? '',
      status: (json['status'] as String?) ?? 'PENDING',
      topic: (json['topic'] as String?) ?? 'Chill Talk',
      language: (json['language'] as String?) ?? 'ml',
      expiresAt: (json['expiresAt'] as String?) ?? '',
      peer: PublicProfile.fromJson((json['peer'] as Map<String, dynamic>?) ?? const {}),
    );
  }
}

class IcebreakerCard {
  final String id;
  final String text;
  final String malayalam;

  const IcebreakerCard({
    required this.id,
    required this.text,
    required this.malayalam,
  });

  factory IcebreakerCard.fromJson(Map<String, dynamic> json) {
    return IcebreakerCard(
      id: (json['id'] as String?) ?? '',
      text: (json['text'] as String?) ?? '',
      malayalam: (json['malayalam'] as String?) ?? '',
    );
  }
}

class VirtualGiftItem {
  final String name;
  final String emoji;
  final int coins;

  const VirtualGiftItem({
    required this.name,
    required this.emoji,
    required this.coins,
  });
}

const List<VirtualGiftItem> kVirtualGiftCatalog = [
  VirtualGiftItem(name: 'Rose', emoji: '🌹', coins: 10),
  VirtualGiftItem(name: 'Teddy', emoji: '🧸', coins: 75),
  VirtualGiftItem(name: 'Coffee', emoji: '☕', coins: 20),
  VirtualGiftItem(name: 'Diamond', emoji: '💎', coins: 500),
  VirtualGiftItem(name: 'Crown', emoji: '👑', coins: 120),
  VirtualGiftItem(name: 'Butterfly', emoji: '🦋', coins: 40),
  VirtualGiftItem(name: 'Rocket', emoji: '🚀', coins: 1250),
  VirtualGiftItem(name: 'Supercar', emoji: '🏎️', coins: 2500),
];

String giftEmojiFor(String giftName) {
  final clean = giftName.split(' ×').first.trim().toLowerCase();
  for (final g in kVirtualGiftCatalog) {
    if (g.name.toLowerCase() == clean) return g.emoji;
  }
  return '🎁';
}

class LeaderboardHostEntry {
  final String id;
  final String publicHandle;
  final String nickname;
  final String avatarId;
  final List<String> languages;
  final bool isOnline;
  final bool isBusy;
  final int periodMinutes;
  final double? ratingAvg;
  final int ratingCount;
  final int rank;
  final String badge;

  const LeaderboardHostEntry({
    required this.id,
    required this.publicHandle,
    required this.nickname,
    required this.avatarId,
    required this.languages,
    required this.isOnline,
    required this.isBusy,
    required this.periodMinutes,
    this.ratingAvg,
    required this.ratingCount,
    required this.rank,
    required this.badge,
  });

  factory LeaderboardHostEntry.fromJson(Map<String, dynamic> json) {
    return LeaderboardHostEntry(
      id: (json['id'] as String?) ?? '',
      publicHandle: (json['publicHandle'] as String?) ?? '',
      nickname: (json['nickname'] as String?) ?? 'Host',
      avatarId: (json['avatarId'] as String?) ?? 'av-1',
      languages: (json['languages'] as List<dynamic>? ?? []).whereType<String>().toList(),
      isOnline: json['isOnline'] as bool? ?? false,
      isBusy: json['isBusy'] as bool? ?? false,
      periodMinutes: (json['periodMinutes'] as num?)?.toInt() ?? (json['weeklyMinutes'] as num?)?.toInt() ?? 0,
      ratingAvg: (json['ratingAvg'] as num?)?.toDouble(),
      ratingCount: (json['ratingCount'] as num?)?.toInt() ?? 0,
      rank: (json['rank'] as num?)?.toInt() ?? 1,
      badge: (json['badge'] as String?) ?? 'Rising Host',
    );
  }
}

class HostRankInfo {
  final int rank;
  final int periodMinutes;
  final int totalHosts;
  final int nextRankGapMinutes;

  const HostRankInfo({
    required this.rank,
    required this.periodMinutes,
    required this.totalHosts,
    required this.nextRankGapMinutes,
  });

  factory HostRankInfo.fromJson(Map<String, dynamic> json) {
    return HostRankInfo(
      rank: (json['rank'] as num?)?.toInt() ?? 1,
      periodMinutes: (json['periodMinutes'] as num?)?.toInt() ?? 0,
      totalHosts: (json['totalHosts'] as num?)?.toInt() ?? 1,
      nextRankGapMinutes: (json['nextRankGapMinutes'] as num?)?.toInt() ?? 0,
    );
  }
}

class LeaderboardResult {
  final String period;
  final List<LeaderboardHostEntry> leaderboard;
  final HostRankInfo? myRank;

  const LeaderboardResult({
    required this.period,
    required this.leaderboard,
    this.myRank,
  });

  factory LeaderboardResult.fromJson(Map<String, dynamic> json) {
    return LeaderboardResult(
      period: (json['period'] as String?) ?? 'weekly',
      leaderboard: (json['leaderboard'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(LeaderboardHostEntry.fromJson)
          .toList(),
      myRank: json['myRank'] is Map<String, dynamic>
          ? HostRankInfo.fromJson(json['myRank'] as Map<String, dynamic>)
          : null,
    );
  }
}
