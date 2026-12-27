class LanguageOption {
  final String code;
  final String label;
  final String nativeName;

  const LanguageOption({
    required this.code,
    required this.label,
    required this.nativeName,
  });

  factory LanguageOption.fromJson(Map<String, dynamic> json) {
    return LanguageOption(
      code: (json['code'] as String?) ?? 'ml',
      label: (json['label'] as String?) ?? 'Malayalam',
      nativeName: (json['native'] as String?) ?? 'മലയാളം',
    );
  }
}

class RateConfig {
  final int audioCoinsPerMin;
  final int videoCoinsPerMin;
  final int genderFilterCoins;
  final int freeVibeCheckSeconds;

  const RateConfig({
    this.audioCoinsPerMin = 120,
    this.videoCoinsPerMin = 300,
    this.genderFilterCoins = 0,
    this.freeVibeCheckSeconds = 15,
  });

  int get audioCoinsPerSec => (audioCoinsPerMin / 60).round();
  int get videoCoinsPerSec => (videoCoinsPerMin / 60).round();

  factory RateConfig.fromJson(Map<String, dynamic> json) {
    return RateConfig(
      audioCoinsPerMin: _toInt(json['audioCoinsPerMin'], 120),
      videoCoinsPerMin: _toInt(json['videoCoinsPerMin'], 300),
      genderFilterCoins: _toInt(json['genderFilterCoins'], 0),
      freeVibeCheckSeconds: _toInt(json['freeVibeCheckSeconds'], 15),
    );
  }
}

class SelfProfile {
  final String id;
  final String? phone;
  final String publicHandle;
  final String nickname;
  final String gender; // 'MALE' | 'FEMALE'
  final String role; // 'CALLER' | 'HOST' | 'ADMIN'
  final List<String> languages;
  final List<String> moods;
  final String avatarId;
  final String bio;
  final String availabilityHours;
  final String? voiceIntroUrl;
  final bool isVerifiedHost;
  final double trustScore;
  final bool isOnline;
  final bool isBusy;
  final bool acceptsAudio;
  final bool acceptsVideo;
  final String kycStatus;
  final int coinBalance;
  final int hostEarningsPaise;
  final bool is18PlusConfirmed;
  final String? termsAcceptedAt;

  const SelfProfile({
    required this.id,
    this.phone,
    required this.publicHandle,
    required this.nickname,
    required this.gender,
    required this.role,
    required this.languages,
    required this.moods,
    required this.avatarId,
    required this.bio,
    this.availabilityHours = '',
    this.voiceIntroUrl,
    required this.isVerifiedHost,
    required this.trustScore,
    required this.isOnline,
    required this.isBusy,
    this.acceptsAudio = true,
    this.acceptsVideo = true,
    required this.kycStatus,
    required this.coinBalance,
    required this.hostEarningsPaise,
    required this.is18PlusConfirmed,
    this.termsAcceptedAt,
  });

  bool get isMale => gender == 'MALE';
  bool get isFemale => gender == 'FEMALE';

  factory SelfProfile.fromJson(Map<String, dynamic> json) {
    return SelfProfile(
      id: (json['id'] as String?) ?? '',
      phone: json['phone'] as String?,
      publicHandle: (json['publicHandle'] as String?) ?? '',
      nickname: (json['nickname'] as String?) ?? 'Member',
      gender: (json['gender'] as String?) ?? 'MALE',
      role: (json['role'] as String?) ?? 'CALLER',
      languages: _toStringList(json['languages'], fallback: const ['ml']),
      moods: _toStringList(json['moods']),
      avatarId: (json['avatarId'] as String?) ?? 'av-1',
      bio: (json['bio'] as String?) ?? '',
      availabilityHours: (json['availabilityHours'] as String?) ?? '',
      voiceIntroUrl: json['voiceIntroUrl'] as String?,
      isVerifiedHost: _toBool(json['isVerifiedHost']),
      trustScore: _toDouble(json['trustScore'], 5.0),
      isOnline: _toBool(json['isOnline']),
      isBusy: _toBool(json['isBusy']),
      acceptsAudio: _toBool(json['acceptsAudio'], fallback: true),
      acceptsVideo: _toBool(json['acceptsVideo'], fallback: true),
      kycStatus: (json['kycStatus'] as String?) ?? 'NONE',
      coinBalance: _toInt(json['coinBalance']),
      hostEarningsPaise: _toInt(json['hostEarningsPaise']),
      is18PlusConfirmed: _toBool(json['is18PlusConfirmed']),
      termsAcceptedAt: json['termsAcceptedAt'] as String?,
    );
  }

  SelfProfile copyWith({
    int? coinBalance,
    int? hostEarningsPaise,
    bool? isOnline,
    bool? isBusy,
    bool? acceptsAudio,
    bool? acceptsVideo,
    String? nickname,
    List<String>? languages,
    List<String>? moods,
    String? bio,
    String? availabilityHours,
    String? avatarId,
    String? voiceIntroUrl,
    bool? isVerifiedHost,
    String? kycStatus,
  }) {
    return SelfProfile(
      id: id,
      phone: phone,
      publicHandle: publicHandle,
      nickname: nickname ?? this.nickname,
      gender: gender,
      role: role,
      languages: languages ?? this.languages,
      moods: moods ?? this.moods,
      avatarId: avatarId ?? this.avatarId,
      bio: bio ?? this.bio,
      availabilityHours: availabilityHours ?? this.availabilityHours,
      voiceIntroUrl: voiceIntroUrl ?? this.voiceIntroUrl,
      isVerifiedHost: isVerifiedHost ?? this.isVerifiedHost,
      trustScore: trustScore,
      isOnline: isOnline ?? this.isOnline,
      isBusy: isBusy ?? this.isBusy,
      acceptsAudio: acceptsAudio ?? this.acceptsAudio,
      acceptsVideo: acceptsVideo ?? this.acceptsVideo,
      kycStatus: kycStatus ?? this.kycStatus,
      coinBalance: coinBalance ?? this.coinBalance,
      hostEarningsPaise: hostEarningsPaise ?? this.hostEarningsPaise,
      is18PlusConfirmed: is18PlusConfirmed,
      termsAcceptedAt: termsAcceptedAt,
    );
  }
}

class PublicProfile {
  final String id;
  final String publicHandle;
  final String nickname;
  final String gender;
  final String role;
  final List<String> languages;
  final List<String> moods;
  final String avatarId;
  final String bio;
  final String availabilityHours;
  final String? voiceIntroUrl;
  final bool isVerifiedHost;
  final double trustScore;
  final bool isOnline;
  final bool isBusy;
  final bool acceptsAudio;
  final bool acceptsVideo;
  final double ratingAvg;
  final int ratingCount;
  final int completedCalls;
  final String? topVibeTag;

  const PublicProfile({
    required this.id,
    required this.publicHandle,
    required this.nickname,
    required this.gender,
    required this.role,
    required this.languages,
    required this.moods,
    required this.avatarId,
    required this.bio,
    this.availabilityHours = '',
    this.voiceIntroUrl,
    required this.isVerifiedHost,
    required this.trustScore,
    required this.isOnline,
    required this.isBusy,
    this.acceptsAudio = true,
    this.acceptsVideo = true,
    this.ratingAvg = 0,
    this.ratingCount = 0,
    this.completedCalls = 0,
    this.topVibeTag,
  });

  factory PublicProfile.fromJson(Map<String, dynamic> json) {
    return PublicProfile(
      id: (json['id'] as String?) ?? '',
      publicHandle: (json['publicHandle'] as String?) ?? '',
      nickname: (json['nickname'] as String?) ?? 'Member',
      gender: (json['gender'] as String?) ?? 'FEMALE',
      role: (json['role'] as String?) ?? 'HOST',
      languages: _toStringList(json['languages'], fallback: const ['ml']),
      moods: _toStringList(json['moods']),
      avatarId: (json['avatarId'] as String?) ?? 'av-1',
      bio: (json['bio'] as String?) ?? '',
      availabilityHours: (json['availabilityHours'] as String?) ?? '',
      voiceIntroUrl: json['voiceIntroUrl'] as String?,
      isVerifiedHost: _toBool(json['isVerifiedHost']),
      trustScore: _toDouble(json['trustScore'], 5.0),
      isOnline: _toBool(json['isOnline']),
      isBusy: _toBool(json['isBusy']),
      acceptsAudio: _toBool(json['acceptsAudio'], fallback: true),
      acceptsVideo: _toBool(json['acceptsVideo'], fallback: true),
      ratingAvg: _toDouble(json['ratingAvg'], 0),
      ratingCount: _toInt(json['ratingCount']),
      completedCalls: _toInt(json['completedCalls']),
      topVibeTag: json['topVibeTag'] as String?,
    );
  }
}

class FavoriteProfile extends PublicProfile {
  final String favoritedAt;
  final String note;

  const FavoriteProfile({
    required super.id,
    required super.publicHandle,
    required super.nickname,
    required super.gender,
    required super.role,
    required super.languages,
    required super.moods,
    required super.avatarId,
    required super.bio,
    super.availabilityHours,
    super.voiceIntroUrl,
    required super.isVerifiedHost,
    required super.trustScore,
    required super.isOnline,
    required super.isBusy,
    super.acceptsAudio = true,
    super.acceptsVideo = true,
    super.ratingAvg,
    super.ratingCount,
    super.completedCalls,
    super.topVibeTag,
    required this.favoritedAt,
    this.note = '',
  });

  factory FavoriteProfile.fromJson(Map<String, dynamic> json) {
    final base = PublicProfile.fromJson(json);
    return FavoriteProfile(
      id: base.id,
      publicHandle: base.publicHandle,
      nickname: base.nickname,
      gender: base.gender,
      role: base.role,
      languages: base.languages,
      moods: base.moods,
      avatarId: base.avatarId,
      bio: base.bio,
      availabilityHours: base.availabilityHours,
      voiceIntroUrl: base.voiceIntroUrl,
      isVerifiedHost: base.isVerifiedHost,
      trustScore: base.trustScore,
      isOnline: base.isOnline,
      isBusy: base.isBusy,
      acceptsAudio: base.acceptsAudio,
      acceptsVideo: base.acceptsVideo,
      ratingAvg: base.ratingAvg,
      ratingCount: base.ratingCount,
      completedCalls: base.completedCalls,
      topVibeTag: base.topVibeTag,
      favoritedAt: (json['favoritedAt'] as String?) ?? '',
      note: (json['note'] as String?) ?? '',
    );
  }
}

List<String> _toStringList(Object? value, {List<String> fallback = const []}) {
  if (value is List) {
    final items = value.whereType<String>().toList();
    return items.isEmpty ? fallback : items;
  }
  return fallback;
}

bool _toBool(Object? value, {bool fallback = false}) {
  if (value is bool) return value;
  if (value is num) return value != 0;
  return fallback;
}

int _toInt(Object? value, [int fallback = 0]) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value) ?? fallback;
  return fallback;
}

double _toDouble(Object? value, [double fallback = 0]) {
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value) ?? fallback;
  return fallback;
}
