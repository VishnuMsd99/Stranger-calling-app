import '../models/user_profile.dart';
import '../services/api_client.dart';

class AuthResult {
  final String token;
  final bool isNewUser;
  final bool requiresProfileSetup;
  final String? registrationToken;
  final SelfProfile user;

  const AuthResult({
    required this.token,
    required this.isNewUser,
    this.requiresProfileSetup = false,
    this.registrationToken,
    required this.user,
  });
}

class AuthRepository {
  AuthRepository({required ApiClient apiClient}) : _api = apiClient;

  final ApiClient _api;

  Future<Map<String, dynamic>> sendOtp(String phone) {
    return _api.postJson('/api/auth/otp/send', body: {'phone': phone});
  }

  Future<AuthResult> verifyOtp({
    required String phone,
    required String code,
    String? nickname,
    String? gender,
    List<String>? languages,
    bool acceptTerms = true,
    bool confirm18Plus = true,
  }) async {
    final res = await _api.postJson(
      '/api/auth/otp/verify',
      body: {
        'phone': phone,
        'code': code,
        if (nickname != null && nickname.trim().isNotEmpty) 'nickname': nickname.trim(),
        'gender': ?gender,
        'languages': ?languages,
        'acceptTerms': acceptTerms,
        'confirm18Plus': confirm18Plus,
      },
    );
    final requiresSetup = res['requiresProfileSetup'] as bool? ?? false;
    return AuthResult(
      token: (res['token'] as String?) ?? '',
      isNewUser: res['isNewUser'] as bool? ?? false,
      requiresProfileSetup: requiresSetup,
      registrationToken: res['registrationToken'] as String?,
      user: SelfProfile.fromJson((res['user'] as Map<String, dynamic>?) ?? const {}),
    );
  }

  Future<AuthResult> loginWithGoogle({
    String? idToken,
    String? accessToken,
    String? nickname,
    String? gender,
    List<String>? languages,
    bool acceptTerms = true,
    bool confirm18Plus = true,
  }) async {
    final res = await _api.postJson(
      '/api/auth/google',
      body: {
        'idToken': ?idToken,
        'accessToken': ?accessToken,
        if (nickname != null && nickname.trim().isNotEmpty) 'nickname': nickname.trim(),
        'gender': ?gender,
        'languages': ?languages,
        'acceptTerms': acceptTerms,
        'confirm18Plus': confirm18Plus,
      },
    );
    final requiresSetup = res['requiresProfileSetup'] as bool? ?? false;
    return AuthResult(
      token: (res['token'] as String?) ?? '',
      isNewUser: res['isNewUser'] as bool? ?? false,
      requiresProfileSetup: requiresSetup,
      registrationToken: res['registrationToken'] as String?,
      user: SelfProfile.fromJson((res['user'] as Map<String, dynamic>?) ?? const {}),
    );
  }

  Future<AuthResult> completeRegistration({
    required String registrationToken,
    String? nickname,
    required String gender,
    List<String>? languages,
    bool acceptTerms = true,
    bool confirm18Plus = true,
  }) async {
    final res = await _api.postJson(
      '/api/auth/otp/complete-registration',
      body: {
        'registrationToken': registrationToken,
        if (nickname != null && nickname.trim().isNotEmpty) 'nickname': nickname.trim(),
        'gender': gender,
        'languages': ?languages,
        'acceptTerms': acceptTerms,
        'confirm18Plus': confirm18Plus,
      },
    );
    return AuthResult(
      token: (res['token'] as String?) ?? '',
      isNewUser: res['isNewUser'] as bool? ?? true,
      user: SelfProfile.fromJson((res['user'] as Map<String, dynamic>?) ?? const {}),
    );
  }

  Future<SelfProfile> fetchMe(String token) async {
    final res = await _api.getJson('/api/auth/me', token: token);
    return SelfProfile.fromJson((res['user'] as Map<String, dynamic>?) ?? const {});
  }

  Future<SelfProfile> updateProfile(
    String token, {
    String? nickname,
    List<String>? languages,
    List<String>? moods,
    String? bio,
    String? availabilityHours,
    String? avatarId,
    String? voiceIntroUrl,
  }) async {
    final res = await _api.patchJson(
      '/api/auth/me',
      token: token,
      body: {
        'nickname': ?nickname,
        'languages': ?languages,
        'moods': ?moods,
        'bio': ?bio,
        'availabilityHours': ?availabilityHours,
        'avatarId': ?avatarId,
        'voiceIntroUrl': ?voiceIntroUrl,
      },
    );
    return SelfProfile.fromJson((res['user'] as Map<String, dynamic>?) ?? const {});
  }

  Future<void> submitKyc(
    String token, {
    required String upiId,
    required String panNumber,
    String? selfieMediaUrl,
    String? voiceSampleUrl,
  }) async {
    await _api.postJson(
      '/api/auth/kyc',
      token: token,
      body: {
        'upiId': upiId,
        'panNumber': panNumber,
        if (selfieMediaUrl != null && selfieMediaUrl.trim().isNotEmpty) 'selfieMediaUrl': selfieMediaUrl.trim(),
        if (voiceSampleUrl != null && voiceSampleUrl.trim().isNotEmpty) 'voiceSampleUrl': voiceSampleUrl.trim(),
      },
    );
  }

  Future<void> submitDeletionRequest({required String phoneOrHandle, required String reason}) async {
    await _api.postJson(
      '/api/legal/delete-request',
      body: {'phoneOrHandle': phoneOrHandle, 'reason': reason},
    );
  }

  Future<String> submitAppeal({required String phoneOrUserId, required String message}) async {
    final res = await _api.postJson(
      '/api/auth/appeal',
      body: {'phoneOrUserId': phoneOrUserId, 'message': message},
    );
    return (res['message'] as String?) ?? 'Appeal received.';
  }

  Future<Map<String, dynamic>> fetchReferralSummary(String token) {
    return _api.getJson('/api/auth/referral/summary', token: token);
  }

  Future<Map<String, dynamic>> claimReferralCode(String token, String code) {
    return _api.postJson('/api/auth/referral/claim', token: token, body: {'code': code});
  }

  Future<void> savePushToken(String token, String fcmToken, {String platform = 'android'}) async {
    await _api.postJson(
      '/api/auth/push-token',
      token: token,
      body: {'fcmToken': fcmToken, 'platform': platform},
    );
  }

  Future<List<Map<String, dynamic>>> fetchSupportTickets(String token) async {
    final res = await _api.getJson('/api/auth/support', token: token);
    return (res['tickets'] as List<dynamic>? ?? []).whereType<Map<String, dynamic>>().toList();
  }

  Future<void> createSupportTicket(
    String token, {
    required String category,
    required String subject,
    required String message,
  }) async {
    await _api.postJson(
      '/api/auth/support',
      token: token,
      body: {'category': category, 'subject': subject, 'message': message},
    );
  }
}
