import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:webtooliner_mobile/app/app_router.dart';
import 'package:webtooliner_mobile/app/app_state.dart';
import 'package:webtooliner_mobile/app/theme.dart';
import 'package:webtooliner_mobile/l10n/app_localizations.dart';
import 'package:webtooliner_mobile/main.dart';
import 'package:webtooliner_mobile/data/models/call_models.dart';
import 'package:webtooliner_mobile/data/models/profile_social_models.dart';
import 'package:webtooliner_mobile/data/models/user_profile.dart';
import 'package:webtooliner_mobile/data/models/wallet_models.dart';
import 'package:webtooliner_mobile/data/repositories/call_repository.dart';
import 'package:webtooliner_mobile/data/services/api_client.dart';
import 'package:webtooliner_mobile/ui/core/carenlove_splash.dart';
import 'package:webtooliner_mobile/ui/core/widgets.dart';
import 'package:webtooliner_mobile/ui/features/auth/auth_screen.dart';
import 'package:webtooliner_mobile/ui/features/auth/language_onboarding_screen.dart';
import 'package:webtooliner_mobile/ui/features/call/active_call_screen.dart';
import 'package:webtooliner_mobile/ui/features/call/incoming_call_screen.dart';
import 'package:webtooliner_mobile/ui/features/call/post_call_screen.dart';
import 'package:webtooliner_mobile/ui/features/call/pre_call_screen.dart';
import 'package:webtooliner_mobile/ui/features/home/again_tab.dart';
import 'package:webtooliner_mobile/ui/features/home/home_shell.dart';
import 'package:webtooliner_mobile/ui/features/home/host_kyc_page.dart';
import 'package:webtooliner_mobile/ui/features/home/legal_safety_page.dart';
import 'package:webtooliner_mobile/ui/features/home/meet_tab.dart';
import 'package:webtooliner_mobile/ui/features/home/notifications_page.dart';
import 'package:webtooliner_mobile/ui/features/home/pin_favorites_tab.dart';
import 'package:webtooliner_mobile/ui/features/home/profile_tab.dart';
import 'package:webtooliner_mobile/ui/features/home/wallet_studio_tab.dart';
import 'package:webtooliner_mobile/ui/features/profile/sparks_composer_sheet.dart';
import 'package:webtooliner_mobile/ui/features/profile/sparks_viewer_page.dart';
import 'package:webtooliner_mobile/ui/features/profile/user_profile_page.dart';

SelfProfile _makeSelf({required String id, required String gender, required String nickname}) {
  return SelfProfile(
    id: id,
    publicHandle: 'KD-${id.substring(0, 4).toUpperCase()}',
    nickname: nickname,
    gender: gender,
    role: gender == 'FEMALE' ? 'HOST' : 'CALLER',
    languages: const ['ml'],
    moods: const ['Chill Talk'],
    avatarId: 'av-1',
    bio: '',
    isVerifiedHost: gender == 'FEMALE',
    trustScore: 100,
    isOnline: true,
    isBusy: false,
    kycStatus: gender == 'FEMALE' ? 'APPROVED' : 'NONE',
    coinBalance: 500,
    hostEarningsPaise: 2400,
    is18PlusConfirmed: true,
  );
}

PublicProfile _makePeer({required String id, required String gender, required String nickname}) {
  return PublicProfile(
    id: id,
    publicHandle: 'KD-${id.substring(0, 4).toUpperCase()}',
    nickname: nickname,
    gender: gender,
    role: gender == 'FEMALE' ? 'HOST' : 'CALLER',
    languages: const ['ml'],
    moods: const ['Chill Talk'],
    avatarId: 'av-2',
    bio: 'Malayalam friendly talk',
    isVerifiedHost: gender == 'FEMALE',
    trustScore: 100,
    isOnline: true,
    isBusy: false,
  );
}

ActiveCallSession _makeSession(PublicProfile peer, {String callType = 'AUDIO'}) {
  return ActiveCallSession(
    callId: 'call-test-1',
    roomName: 'room-test-1',
    callType: callType,
    peer: peer,
    media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-test-1'),
    freeVibeCheckSeconds: 15,
    ratePerMin: 120,
    callStatus: 'ACTIVE',
    durationSeconds: 0,
    isInitiator: peer.gender == 'FEMALE',
  );
}

class _TestOtpAppState extends AppState {
  _TestOtpAppState({required super.apiClient});

  @override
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
    token = res.token;
    me = res.user;
    needsLanguageOnboarding = res.isNewUser;
    notifyListeners();
    return null;
  }

  @override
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
    token = res.token;
    me = res.user;
    needsLanguageOnboarding = res.isNewUser;
    notifyListeners();
  }
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('Model serialization preserves FavoriteProfile pin note & gift catalog pricing', () {
    final fav = FavoriteProfile.fromJson({
      'id': 'user-b',
      'publicHandle': 'KD-2048',
      'nickname': 'Arjun_99',
      'gender': 'MALE',
      'role': 'CALLER',
      'languages': ['ml'],
      'moods': ['Films'],
      'avatarId': 'av-1',
      'bio': '',
      'isVerifiedHost': false,
      'trustScore': 95,
      'isOnline': true,
      'isBusy': false,
      'favoritedAt': '2026-12-16T10:00:00Z',
      'note': 'Prefers night movie chats',
    });

    expect(fav.note, 'Prefers night movie chats');
    expect(fav.isOnline, isTrue);
    expect(kVirtualGiftCatalog.length, 8);
    expect(giftEmojiFor('Supercar ×5'), '🏎️');
    expect(giftEmojiFor('Rose'), '🌹');
  });

  testWidgets('Female incoming call hides Decline button while Male shows Decline & Answer', (tester) async {
    final femaleState = AppState()
      ..initialized = true
      ..token = 'tok-f'
      ..me = _makeSelf(id: 'f-1001', gender: 'FEMALE', nickname: 'Nila_M')
      ..incomingCall = _makeSession(_makePeer(id: 'm-1001', gender: 'MALE', nickname: 'Arjun_99'));

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: femaleState),
      ),
    );
    expect(find.text('Answer'), findsOneWidget);
    expect(find.text('Decline'), findsNothing);

    final maleState = AppState()
      ..initialized = true
      ..token = 'tok-m'
      ..me = _makeSelf(id: 'm-1002', gender: 'MALE', nickname: 'Arjun_99')
      ..incomingCall = _makeSession(_makePeer(id: 'f-1002', gender: 'FEMALE', nickname: 'Nila_M'));

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: maleState),
      ),
    );
    expect(find.text('Answer'), findsOneWidget);
    expect(find.text('Decline'), findsOneWidget);

    // Verify HomeShell reactively updates Favs badge when toggleFavorite runs in preview mode
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final reactiveState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-1002', gender: 'MALE', nickname: 'Arjun_99')
      ..hosts = [_makePeer(id: 'host-1', gender: 'FEMALE', nickname: 'Nila_M')];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: reactiveState),
      ),
    );
    expect(find.text('1'), findsNothing);
    await reactiveState.toggleFavorite('host-1');
    await tester.pump();
    expect(find.text('1'), findsOneWidget);
  });

  testWidgets('Boys see Gift but NOT Pin+Note; Girls see Pin+Note but NOT Gift on ActiveCallScreen', (tester) async {
    final boyState = AppState()
      ..initialized = true
      ..token = 'tok-b'
      ..me = _makeSelf(id: 'm-1001', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(
          appState: boyState,
          session: _makeSession(_makePeer(id: 'f-1001', gender: 'FEMALE', nickname: 'Nila_M')),
        ),
      ),
    );
    expect(find.text('Gift'), findsOneWidget);
    expect(find.text('Pin+Note'), findsNothing);

    // Replace with empty widget first so timers dispose cleanly
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    final girlState = AppState()
      ..initialized = true
      ..token = 'tok-g'
      ..me = _makeSelf(id: 'f-1001', gender: 'FEMALE', nickname: 'Nila_M');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(
          appState: girlState,
          session: _makeSession(_makePeer(id: 'm-1001', gender: 'MALE', nickname: 'Arjun_99')),
        ),
      ),
    );
    expect(find.text('Pin+Note'), findsOneWidget);
    expect(find.text('Gift'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('Pin Note is visible only for Girls in PinFavoritesTab and PostCallScreen (with issue review tags)', (tester) async {
    const savedFav = FavoriteProfile(
      id: 'peer-1',
      publicHandle: 'KD-9999',
      nickname: 'Kiran_K',
      gender: 'MALE',
      role: 'CALLER',
      languages: ['ml'],
      moods: ['Chill Talk'],
      avatarId: 'av-3',
      bio: '',
      isVerifiedHost: false,
      trustScore: 98,
      isOnline: true,
      isBusy: false,
      favoritedAt: '2026-12-16T10:00:00Z',
      note: 'Friendly caller',
    );

    final girlState = AppState()
      ..initialized = true
      ..token = 'tok-g'
      ..me = _makeSelf(id: 'f-1001', gender: 'FEMALE', nickname: 'Nila_M')
      ..favorites = [savedFav];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: PinFavoritesTab(appState: girlState)),
      ),
    );
    expect(find.text('📝 Friendly caller'), findsOneWidget);

    final boyState = AppState()
      ..initialized = true
      ..token = 'tok-b'
      ..me = _makeSelf(id: 'm-1001', gender: 'MALE', nickname: 'Arjun_99')
      ..favorites = [savedFav];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: PinFavoritesTab(appState: boyState)),
      ),
    );
    expect(find.text('📝 Friendly caller'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: PostCallScreen(
          appState: boyState,
          summary: CallEndSummary(
            callId: 'call-99',
            callType: 'AUDIO',
            topic: 'Chill Talk',
            language: 'ml',
            peer: _makePeer(id: 'f-1001', gender: 'FEMALE', nickname: 'Nila_M'),
            durationSeconds: 75,
            coinsSpent: 120,
            hostEarnedPaise: 0,
            freeVibeCheckSeconds: 15,
          ),
        ),
      ),
    );
    expect(find.text('Nudity'), findsOneWidget);
    expect(find.text('Sexual Conduct'), findsOneWidget);
    expect(find.text('Not Responding'), findsOneWidget);
    expect(find.text('Pin+Note'), findsNothing);
  });

  testWidgets('AuthScreen asks Boy/Girl and 18+ confirmation only for new users after OTP entry', (tester) async {
    Map<String, dynamic>? capturedVerifyBody;
    Map<String, dynamic>? capturedRegBody;

    final mockHttp = MockClient((req) async {
      final path = req.url.path;
      if (path == '/api/auth/otp/send') {
        return http.Response(jsonEncode({'phone': '+919900011223', 'provider': 'dev', 'devOtp': '123456'}), 200);
      }
      if (path == '/api/auth/otp/verify') {
        capturedVerifyBody = jsonDecode(req.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'requiresProfileSetup': true,
            'isNewUser': true,
            'registrationToken': 'reg-tok-synth-1',
          }),
          200,
        );
      }
      if (path == '/api/auth/otp/complete-registration') {
        capturedRegBody = jsonDecode(req.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'token': 'tok-synth-1',
            'isNewUser': true,
            'user': {
              'id': 'f-synth-1',
              'publicHandle': 'KD-8811',
              'nickname': 'User_8811',
              'gender': 'FEMALE',
              'role': 'HOST',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'NONE',
              'coinBalance': 0,
              'hostEarningsPaise': 0,
              'is18PlusConfirmed': true,
            },
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final authState = _TestOtpAppState(
      apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp),
    )..initialized = true;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: AuthScreen(appState: authState),
      ),
    );
    await tester.pump(const Duration(milliseconds: 700));

    // Phone entry screen shows Log in or Sign up + Google button and NO Boy/Girl selector yet
    expect(find.text('Log in or Sign up'), findsOneWidget);
    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Enter your phone number to get started'), findsOneWidget);
    expect(find.text('Enter your phone number'), findsOneWidget);
    expect(find.text('Joining as'), findsNothing);
    expect(find.text('Boy / Male'), findsNothing);
    expect(find.text('Girl / Female'), findsNothing);
    expect(find.text('Hosts Earn Safely'), findsNothing);
    expect(find.textContaining('Women join free'), findsNothing);

    // Enter synthetic phone & request OTP
    await tester.enterText(find.byType(TextField).first, '9900011223');
    await tester.ensureVisible(find.text('Get OTP'));
    await tester.tap(find.text('Get OTP'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    // OTP entry step shows Verify & Continue
    expect(find.text('Enter 6-digit OTP'), findsOneWidget);
    expect(find.text('Verify & Continue'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, '123456');
    await tester.ensureVisible(find.text('Verify & Continue'));
    await tester.tap(find.text('Verify & Continue'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Post-OTP sheet prompts new users for Boy/Girl + explicit 18+ confirmation
    expect(find.text('Are you 18+? Choose your profile'), findsOneWidget);
    expect(find.text('Select Boy or Girl to continue'), findsOneWidget);

    await tester.tap(find.text('Girl / Female'));
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.text('Confirm you are 18+ to continue'), findsOneWidget);

    await tester.tap(find.text('I confirm I am 18+ years old'));
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.text('Confirm & Enter'), findsOneWidget);

    await tester.tap(find.text('Confirm & Enter'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    expect(capturedVerifyBody?['code'], '123456');
    expect(capturedRegBody?['registrationToken'], 'reg-tok-synth-1');
    expect(capturedRegBody?['gender'], 'FEMALE');
    expect(capturedRegBody?['confirm18Plus'], isTrue);
    expect(authState.me?.gender, 'FEMALE');

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('AuthScreen logs existing users directly in without Boy/Girl sheet', (tester) async {
    final mockHttp = MockClient((req) async {
      final path = req.url.path;
      if (path == '/api/auth/otp/send') {
        return http.Response(jsonEncode({'phone': '+919900011223', 'provider': 'dev', 'devOtp': '123456'}), 200);
      }
      if (path == '/api/auth/otp/verify') {
        return http.Response(
          jsonEncode({
            'token': 'tok-existing-1',
            'isNewUser': false,
            'user': {
              'id': 'f-existing-1',
              'publicHandle': 'KD-8811',
              'nickname': 'Nila_M',
              'gender': 'FEMALE',
              'role': 'HOST',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': true,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'VERIFIED',
              'coinBalance': 0,
              'hostEarningsPaise': 0,
              'is18PlusConfirmed': true,
            },
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final authState = _TestOtpAppState(
      apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp),
    )..initialized = true;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: AuthScreen(appState: authState),
      ),
    );
    await tester.pump(const Duration(milliseconds: 700));

    await tester.enterText(find.byType(TextField).first, '9900011223');
    await tester.ensureVisible(find.text('Get OTP'));
    await tester.tap(find.text('Get OTP'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    await tester.enterText(find.byType(TextField).first, '123456');
    await tester.ensureVisible(find.text('Verify & Continue'));
    await tester.tap(find.text('Verify & Continue'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Are you 18+? Choose your profile'), findsNothing);
    expect(authState.token, 'tok-existing-1');
    expect(authState.me?.nickname, 'Nila_M');
    expect(authState.needsLanguageOnboarding, isFalse);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('LanguageOnboardingScreen saves via PATCH /api/auth/me and exits onboarding', (tester) async {
    String? capturedMethod;
    String? capturedPath;
    Map<String, dynamic>? capturedBody;

    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/auth/me' && req.method == 'PATCH') {
        capturedMethod = req.method;
        capturedPath = req.url.path;
        capturedBody = jsonDecode(req.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'm-synth-1',
              'publicHandle': 'KD-7741',
              'nickname': 'Arjun_99',
              'gender': 'MALE',
              'role': 'CALLER',
              'languages': capturedBody?['languages'] ?? ['ml', 'ta'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'NONE',
              'coinBalance': 500,
              'hostEarningsPaise': 0,
              'is18PlusConfirmed': true,
            },
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final langState = AppState(
      apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp),
    )
      ..initialized = true
      ..token = 'tok-lang-1'
      ..needsLanguageOnboarding = true
      ..me = _makeSelf(id: 'm-synth-1', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: LanguageOnboardingScreen(appState: langState),
      ),
    );

    expect(find.text('Choose your languages'), findsOneWidget);
    expect(find.text('1 selected'), findsOneWidget);

    await tester.tap(find.text('Tamil'));
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.text('2 selected'), findsOneWidget);

    await tester.tap(find.text('Continue to Host Live'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(capturedMethod, 'PATCH');
    expect(capturedPath, '/api/auth/me');
    expect(capturedBody?['languages'], containsAll(['ml', 'ta']));
    expect(langState.needsLanguageOnboarding, isFalse);
  });

  test('CallRepository.startDirectCall sends targetUserId and sets isInitiator=true', () async {
    Map<String, dynamic>? capturedBody;
    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/calls/start') {
        capturedBody = jsonDecode(req.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'callId': 'call-101',
            'roomName': 'room-101',
            'callType': 'VIDEO',
            'peer': {
              'id': 'host-2',
              'publicHandle': 'KD-2048',
              'nickname': 'Nila_M',
              'gender': 'FEMALE',
              'role': 'HOST',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-2',
              'bio': '',
              'isVerifiedHost': true,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
            },
            'media': {'mode': 'livekit', 'roomName': 'room-101'},
            'freeVibeCheckSeconds': 15,
            'ratePerMin': 300,
            'callStatus': 'RINGING',
            'durationSeconds': 0,
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final repo = CallRepository(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp));
    final session = await repo.startDirectCall('tok-1', calleeId: 'host-2', callType: 'VIDEO');
    expect(capturedBody?['targetUserId'], 'host-2');
    expect(capturedBody?.containsKey('calleeId'), isFalse);
    expect(session.isInitiator, isTrue);
    expect(session.ratePerMin, 300);
  });

  testWidgets('Home shows Total Remaining Coins & INR card and updates immediately after recharge', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-1001', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: state),
      ),
    );

    expect(find.text('Total Remaining Hearts'), findsOneWidget);
    expect(find.text('❤️ 500 Hearts'), findsOneWidget);
    expect(find.textContaining('Indian Rupees:'), findsNothing);

    state.addCoinsLocally(900);
    await tester.pump();

    expect(find.text('❤️ 1400 Hearts'), findsOneWidget);
    expect(find.byTooltip('Random Audio Call'), findsOneWidget);
    expect(find.byTooltip('Random Video Call'), findsOneWidget);
    expect(find.text('Tea break · Evening calls'), findsOneWidget);
    expect(find.text('Remind me'), findsOneWidget);
    expect(find.text('15s free preview · Audio 2 coins/sec · Video 5 coins/sec'), findsNothing);
    expect(find.byIcon(Icons.favorite_rounded), findsWidgets);

    // Swipe slider to verify 15s free preview & Audio/Video heart rates slides
    await tester.drag(find.byType(PageView), const Offset(-350, 0));
    await tester.pumpAndSettle();
    expect(find.textContaining('15s free preview'), findsOneWidget);

    await tester.drag(find.byType(PageView), const Offset(-350, 0));
    await tester.pumpAndSettle();
    expect(find.text('Audio 1 · Video 5 hearts/sec'), findsOneWidget);
    expect(find.text('1400 ♥'), findsOneWidget);
    expect(find.text('Calls'), findsOneWidget);
    expect(find.text('Again'), findsNothing);
  });

  testWidgets('ProfileTab shows modern Profile sections and EditProfilePage rejects under-18 DOB', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-2048', gender: 'FEMALE', nickname: 'Nila_M');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: ProfileTab(appState: girlState)),
      ),
    );

    expect(find.text('Profile'), findsOneWidget);
    expect(find.text('Nila_M'), findsOneWidget);
    expect(find.text('Photo or Buddy Avatar'), findsNothing);
    expect(find.text('Profile & Safety'), findsNothing);
    expect(find.text('Edit Profile'), findsOneWidget);
    expect(find.text('Recent Call History'), findsOneWidget);
    expect(find.text('Change Language'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Logout'), 200);
    expect(find.text('Account Settings'), findsOneWidget);
    expect(find.text('Invite & Earn Hearts'), findsOneWidget);
    expect(find.text('Feedback'), findsOneWidget);
    expect(find.text('Help & Support'), findsOneWidget);
    expect(find.text('Logout'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Profile'), -200);
    await tester.ensureVisible(find.text('Edit'));
    await tester.tap(find.text('Edit'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Separate Edit Profile page shows Upload Photo & 15s Voice Intro for Girls, NO Gender selector
    expect(find.text('Upload Photo'), findsOneWidget);
    expect(find.text('15s Voice Intro (Host Live)'), findsOneWidget);
    expect(find.text('Record 15s Intro'), findsOneWidget);
    expect(find.text('Boy / Male'), findsNothing);
    expect(find.text('Girl / Female'), findsNothing);

    // Enter under-18 DOB (year = current year - 15) and confirm rejection
    final under18Year = DateTime.now().year - 15;
    await tester.enterText(find.widgetWithText(TextField, 'Date of Birth (18+ required)'), '01/01/$under18Year');
    await tester.ensureVisible(find.text('Save Changes'));
    await tester.tap(find.text('Save Changes'));
    await tester.pump();

    expect(find.textContaining('18+ years old'), findsOneWidget);
  });

  testWidgets('Boys also have Upload Photo in EditProfilePage and AccountSettings renders cleanly', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-101', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: ProfileTab(appState: boyState)),
      ),
    );

    await tester.tap(find.text('Edit'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    expect(find.text('Upload Photo'), findsOneWidget);
    expect(find.byIcon(Icons.camera_alt_rounded), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(find.text('Account Settings'), 200);
    await tester.ensureVisible(find.text('Account Settings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Account Settings'));
    await tester.pumpAndSettle();

    expect(find.text('App Interface Language'), findsOneWidget);
    expect(find.text('English (EN)'), findsOneWidget);
    expect(find.text('Delete Account & Data'), findsWidgets);
  });

  testWidgets('Bottom navbar shows Wallet instead of Coins and Wallet screen renders cleanly', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-102', gender: 'MALE', nickname: 'Arjun_99')
      ..packs = const [
        CoinPack(id: 'p-1', title: 'Starter Pack', coins: 900, bonusCoins: 0, totalCoins: 900, priceInrPaise: 9900, priceInr: 99, playSku: 'coins_900'),
        CoinPack(id: 'p-2', title: 'Popular Pack', coins: 2200, bonusCoins: 200, totalCoins: 2400, priceInrPaise: 19900, priceInr: 199, playSku: 'coins_2400'),
      ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: state),
      ),
    );

    expect(find.text('Wallet'), findsOneWidget);
    expect(find.text('Coins'), findsNothing);

    await tester.tap(find.text('Wallet'));
    await tester.pumpAndSettle();

    expect(find.text('Available Balance'), findsOneWidget);
    expect(find.text('Add Hearts'), findsOneWidget);
    expect(find.text('Pay ₹199'), findsOneWidget);
    await tester.tap(find.text('₹99'));
    await tester.pump();
    expect(find.text('Pay ₹99'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Help & Support'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -120));
    await tester.pumpAndSettle();
    expect(find.text('Have a promo code?'), findsOneWidget);
    expect(find.text('Recent Statement'), findsOneWidget);
    expect(find.text('Protected Wallet & Billing Support'), findsOneWidget);
    await tester.tap(find.text('Help & Support'));
    await tester.pumpAndSettle();
    expect(find.text('Wallet & Billing Support'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pumpAndSettle();
  });

  testWidgets('PreCallMatchingScreen shows Searching then No Hosts Online with Go Back Home button', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..selectedLanguage = 'hi'
      ..hosts = const []
      ..me = _makeSelf(id: 'm-201', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(
          body: PreCallMatchingScreen(appState: state, callType: 'AUDIO'),
        ),
      ),
    );

    expect(find.text('Finding an online host...'), findsOneWidget);
    expect(find.text('Cancel & Go Back'), findsOneWidget);

    await tester.pump(const Duration(milliseconds: 1000));
    expect(find.text('No hosts online right now'), findsOneWidget);
    expect(find.text('Try All Languages'), findsOneWidget);
    expect(find.text('Go Back Home'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('ActiveCallScreen distinguishes Ringing vs Connected full screen with Voice Indicator and no Spending cap', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final boyState = AppState()
      ..initialized = true
      ..token = 'tok-ring'
      ..me = _makeSelf(id: 'm-202', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-202', gender: 'FEMALE', nickname: 'Nila_M');
    final ringingSession = ActiveCallSession(
      callId: 'call-ring-1',
      roomName: 'room-ring-1',
      callType: 'AUDIO',
      peer: peer,
      media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-ring-1'),
      freeVibeCheckSeconds: 15,
      ratePerMin: 120,
      callStatus: 'RINGING',
      durationSeconds: 0,
      isInitiator: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: ringingSession),
      ),
    );

    expect(find.textContaining('Ringing...'), findsOneWidget);
    expect(find.text('Calling · Mic ready'), findsOneWidget);
    expect(find.text('Switch to Video Call'), findsNothing);
    expect(find.textContaining('Spending cap'), findsNothing);

    final activeSession = ringingSession.copyWith(callStatus: 'ACTIVE');
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: activeSession),
      ),
    );
    await tester.pump();

    expect(find.text('Voice active · Live'), findsOneWidget);
    expect(find.text('Switch to Video Call'), findsOneWidget);
    expect(find.textContaining('Spending cap'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('ActiveCallScreen text stays stationary during pulse animation and Switch to Video Call works', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-203', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-203', gender: 'FEMALE', nickname: 'Nila_M');
    final activeSession = _makeSession(peer, callType: 'AUDIO');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: activeSession),
      ),
    );

    final yBefore = tester.getTopLeft(find.text('Nila_M')).dy;
    await tester.pump(const Duration(milliseconds: 350));
    final yAfter = tester.getTopLeft(find.text('Nila_M')).dy;
    expect(yAfter, equals(yBefore));

    await tester.tap(find.text('Switch to Video Call'));
    await tester.pump();
    expect(find.text('Waiting… Tap to Cancel'), findsOneWidget);

    await tester.pump(const Duration(milliseconds: 950));
    expect(find.text('Camera stays off'), findsNothing);
    expect(find.text('Request mutual reveal'), findsNothing);
    expect(find.text('Video Call active!'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('Ending unaccepted RINGING call skips PostCallScreen and returns to Home', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final peer = _makePeer(id: 'f-204', gender: 'FEMALE', nickname: 'Nila_M');
    final ringingSession = ActiveCallSession(
      callId: 'call-ring-skip',
      roomName: 'room-ring-skip',
      callType: 'AUDIO',
      peer: peer,
      media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-ring-skip'),
      freeVibeCheckSeconds: 15,
      ratePerMin: 120,
      callStatus: 'RINGING',
      durationSeconds: 0,
      isInitiator: true,
    );

    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-204', gender: 'MALE', nickname: 'Arjun_99')
      ..activeCall = ringingSession;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: ringingSession),
      ),
    );

    await tester.tap(find.text('End'));
    await tester.pump();

    expect(boyState.activeCall, isNull);
    expect(boyState.callReceipt, isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('Boy receives Girl video switch request via heartbeat polling and can accept', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    bool acceptedCalled = false;
    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/calls/call-vs-1/heartbeat') {
        return http.Response(
          jsonEncode({
            'callId': 'call-vs-1',
            'durationSeconds': 20,
            'inFreeVibeCheck': false,
            'totalCoinsCharged': 10,
            'callerCoinBalance': 490,
            'hostEarnedPaiseTotal': 60,
            'shouldTerminate': false,
            'callType': 'AUDIO',
            'ratePerMin': 120,
            'pendingVideoSwitch': {
              'fromUserId': 'f-vs-1',
              'fromNickname': 'Nila_M',
              'videoRatePerMin': 300,
            },
          }),
          200,
        );
      }
      if (req.url.path == '/api/calls/call-vs-1/video-switch') {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        if (body['action'] == 'ACCEPT') acceptedCalled = true;
        return http.Response(
          jsonEncode({
            'ok': true,
            'status': 'ACCEPTED',
            'callType': 'VIDEO',
            'ratePerMin': 300,
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final boyState = AppState(
      apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp),
    )
      ..initialized = true
      ..token = 'tok-vs-boy'
      ..me = _makeSelf(id: 'm-vs-1', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-vs-1', gender: 'FEMALE', nickname: 'Nila_M');
    final session = ActiveCallSession(
      callId: 'call-vs-1',
      roomName: 'room-vs-1',
      callType: 'AUDIO',
      peer: peer,
      media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-vs-1'),
      freeVibeCheckSeconds: 15,
      ratePerMin: 120,
      callStatus: 'ACTIVE',
      durationSeconds: 15,
      isInitiator: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: session),
      ),
    );

    // Wait 5s for Boy's heartbeat poll to fetch pendingVideoSwitch
    await tester.pump(const Duration(seconds: 5));
    await tester.pump();

    expect(find.text('Nila_M wants to switch to Video Call'), findsOneWidget);
    expect(find.text('Accept Video'), findsOneWidget);
    expect(find.text('Keep Audio'), findsOneWidget);

    await tester.tap(find.text('Accept Video'));
    await tester.pump();

    expect(acceptedCalled, isTrue);
    expect(find.text('Camera stays off'), findsNothing);
    expect(find.text('Request mutual reveal'), findsNothing);
    expect(find.text('Video Call active!'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('Female HomeShell shows Go Live, Calls, Pin, Earnings, Me tabs instead of Host Live or Wallet', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-300', gender: 'FEMALE', nickname: 'Nila_M')
      ..walletSummary = const WalletSummary(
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
        transactions: [],
        payouts: [],
      )
      ..dailyLeaderboard = const [
        LeaderboardHostEntry(
          id: 'h-top-1',
          publicHandle: 'KD-1092',
          nickname: 'Meera_TVM',
          avatarId: 'av-3',
          languages: ['ml'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 38,
          ratingAvg: 4.9,
          ratingCount: 64,
          rank: 1,
          badge: 'Top Voice',
        ),
        LeaderboardHostEntry(
          id: 'f-300',
          publicHandle: 'KD-2048',
          nickname: 'Nila_M',
          avatarId: 'av-2',
          languages: ['ml'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 22,
          ratingAvg: 4.9,
          ratingCount: 48,
          rank: 2,
          badge: 'Star Host',
        ),
      ]
      ..myDailyRank = const HostRankInfo(rank: 2, periodMinutes: 22, totalHosts: 10, nextRankGapMinutes: 16)
      ..weeklyLeaderboard = const [
        LeaderboardHostEntry(
          id: 'h-top-2',
          publicHandle: 'KD-3194',
          nickname: 'Diya_Kochi',
          avatarId: 'av-4',
          languages: ['ml'],
          isOnline: true,
          isBusy: false,
          periodMinutes: 215,
          ratingAvg: 4.8,
          ratingCount: 31,
          rank: 1,
          badge: 'Top Voice',
        ),
      ]
      ..myWeeklyRank = const HostRankInfo(rank: 3, periodMinutes: 148, totalHosts: 10, nextRankGapMinutes: 26);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: girlState),
      ),
    );

    // Bottom navbar labels for Girls: Go Live, Calls, Pin, Earnings, Me
    expect(find.text('Go Live'), findsOneWidget);
    expect(find.text('Calls'), findsOneWidget);
    expect(find.text('Pin'), findsOneWidget);
    expect(find.text('Earnings'), findsOneWidget);
    expect(find.text('Me'), findsOneWidget);

    expect(find.text('Host Live'), findsNothing);
    expect(find.text('Again'), findsNothing);
    expect(find.text('Wallet'), findsNothing);
    expect(find.text('Studio'), findsNothing);

    // Dedicated Host Home content (Online toggle, Payout Balance, Daily Bonus)
    expect(find.text('Welcome, Nila_M'), findsOneWidget);
    expect(find.text('Online · Receiving Calls'), findsOneWidget);
    expect(find.text('Go Offline'), findsOneWidget);
    expect(find.text('Payout Balance'), findsOneWidget);

    await tester.tap(find.text('Go Offline'));
    await tester.pump();
    expect(girlState.me?.isOnline, isFalse);
    expect(find.text('Offline Mode'), findsOneWidget);
    expect(find.text('Go Online Now'), findsOneWidget);

    // Scroll down on Go Live to verify Daily/Weekly Earnings & App Top Performers Leaderboard
    await tester.scrollUntilVisible(
      find.text('App Top Performers'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.text('Your Earnings Progress'), findsOneWidget);
    expect(find.text('₹185.00'), findsOneWidget);
    expect(find.text('₹942.00'), findsOneWidget);
    expect(find.text('Meera_TVM'), findsOneWidget);

    await tester.tap(find.text('Weekly'));
    await tester.pumpAndSettle();
    expect(find.text('Diya_Kochi'), findsOneWidget);

    await tester.tap(find.text('Calls').last);
    await tester.pumpAndSettle();
    expect(find.text('Recent Sessions'), findsOneWidget);

    await tester.tap(find.text('Earnings'));
    await tester.pumpAndSettle();
    expect(find.text('Available payout balance'), findsOneWidget);
    expect(find.text('Request UPI payout'), findsOneWidget);
    expect(find.text('Today'), findsOneWidget);
    expect(find.text('This Week'), findsOneWidget);
    expect(find.text('Daily Streak Target'), findsOneWidget);
    expect(find.text('Earnings Estimator'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Earnings Estimator'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Video'));
    await tester.pump();
    expect(find.text('Monthly'), findsOneWidget);
  });

  testWidgets('ActiveCallScreen timer stays monotonic and resists heartbeat jitter', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    int heartbeatCalls = 0;
    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/calls/call-timer-1/heartbeat') {
        heartbeatCalls += 1;
        // Return stale 50s on first heartbeat and +1s jitter (54s) later — must never jump backward or wildly
        final serverSec = heartbeatCalls == 1 ? 50 : 54;
        return http.Response(
          jsonEncode({
            'callId': 'call-timer-1',
            'durationSeconds': serverSec,
            'inFreeVibeCheck': false,
            'totalCoinsCharged': 70,
            'callerCoinBalance': 490,
            'hostEarnedPaiseTotal': 346,
            'shouldTerminate': false,
          }),
          200,
        );
      }
      if (req.url.path == '/api/calls/icebreakers') {
        return http.Response(jsonEncode({'cards': <dynamic>[]}), 200);
      }
      return http.Response('{}', 200);
    });

    final boyState = AppState(
      apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp),
    )
      ..initialized = true
      ..token = 'tok-timer'
      ..me = _makeSelf(id: 'm-timer', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-timer', gender: 'FEMALE', nickname: 'Nila_M');
    final session = ActiveCallSession(
      callId: 'call-timer-1',
      roomName: 'room-timer-1',
      callType: 'AUDIO',
      peer: peer,
      media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-timer-1'),
      freeVibeCheckSeconds: 15,
      ratePerMin: 120,
      callStatus: 'ACTIVE',
      durationSeconds: 50,
      isInitiator: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: session),
      ),
    );

    expect(find.text('00:50'), findsOneWidget);

    await tester.pump(const Duration(seconds: 1));
    expect(find.text('00:51'), findsOneWidget);

    // Pump through 5s mark so first heartbeat (serverSec=50) fires — timer must NOT jump backward to 00:50!
    await tester.pump(const Duration(seconds: 4));
    await tester.pump();
    expect(heartbeatCalls, greaterThanOrEqualTo(1));
    expect(find.text('00:55'), findsOneWidget);
    expect(find.text('00:50'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('PostCallScreen renders distinct Girl Host vs Boy Caller end screens cleanly', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    // 1) Female Host End Screen
    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-end', gender: 'FEMALE', nickname: 'Nila_M');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: PostCallScreen(
          appState: girlState,
          summary: CallEndSummary(
            callId: 'call-end-g',
            callType: 'AUDIO',
            topic: 'Chill Talk',
            language: 'ml',
            peer: _makePeer(id: 'm-end', gender: 'MALE', nickname: 'Arjun_99'),
            durationSeconds: 135,
            coinsSpent: 240,
            hostEarnedPaise: 1440,
            freeVibeCheckSeconds: 15,
          ),
        ),
      ),
    );

    expect(find.text('Host Summary'), findsOneWidget);
    expect(find.text('Session Reward Earned'), findsOneWidget);
    expect(find.text('+₹14.40'), findsOneWidget);
    expect(find.text('02:15'), findsWidgets);
    expect(find.text('Pin+Note'), findsOneWidget);
    expect(find.text('Back to Go Live'), findsOneWidget);
    expect(find.text('Call Back Caller'), findsNothing);
    expect(find.text('Coins Used'), findsNothing);
    expect(find.text('Hearts Used'), findsNothing);

    // 2) Male Caller End Screen
    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-end', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: PostCallScreen(
          appState: boyState,
          summary: CallEndSummary(
            callId: 'call-end-b',
            callType: 'AUDIO',
            topic: 'Chill Talk',
            language: 'ml',
            peer: _makePeer(id: 'f-end', gender: 'FEMALE', nickname: 'Nila_M'),
            durationSeconds: 135,
            coinsSpent: 240,
            hostEarnedPaise: 0,
            freeVibeCheckSeconds: 15,
          ),
        ),
      ),
    );

    expect(find.text('Call Receipt'), findsOneWidget);
    expect(find.text('Hearts Used'), findsOneWidget);
    expect(find.text('240 ♥'), findsOneWidget);
    expect(find.text('02:15'), findsOneWidget);
    expect(find.text('Call Again'), findsOneWidget);
    expect(find.text('Done'), findsOneWidget);
    expect(find.text('Session Reward Earned'), findsNothing);
    expect(find.text('Pin+Note'), findsNothing);
  });

  testWidgets('Girl Incoming Call Modes toggles Audio/Video and Boy MeetTab hides disabled mode', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-modes', gender: 'FEMALE', nickname: 'Nila_M');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: girlState),
      ),
    );

    // Initially both Audio and Video are ON
    expect(find.text('Incoming Call Modes'), findsOneWidget);
    expect(find.text('Audio & Video'), findsOneWidget);
    expect(girlState.me?.acceptsAudio, isTrue);
    expect(girlState.me?.acceptsVideo, isTrue);

    // Turn Audio OFF -> Video Only (cannot also turn Video OFF while Audio is OFF)
    await tester.tap(find.byType(Switch).first);
    await tester.pumpAndSettle();
    expect(girlState.me?.acceptsAudio, isFalse);
    expect(girlState.me?.acceptsVideo, isTrue);
    expect(find.text('Video Only'), findsOneWidget);

    await tester.tap(find.byType(Switch).last);
    await tester.pumpAndSettle();
    expect(girlState.me?.acceptsVideo, isTrue);
    await tester.pump(const Duration(seconds: 5));
    girlState.dispose();

    // Boy MeetTab shows ONLY Video Call when host acceptsVideo=true, acceptsAudio=false
    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-modes', gender: 'MALE', nickname: 'Arjun_99').copyWith(coinBalance: 640)
      ..hosts = [
        const PublicProfile(
          id: 'h-video-only',
          publicHandle: 'KD-8811',
          nickname: 'Tara_Night',
          gender: 'FEMALE',
          role: 'HOST',
          languages: ['ml'],
          moods: ['Chill Talk'],
          avatarId: 'av-2',
          bio: 'Night video chats only',
          isVerifiedHost: true,
          trustScore: 100,
          isOnline: true,
          isBusy: false,
          acceptsAudio: false,
          acceptsVideo: true,
        ),
      ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: boyState),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Tara_Night'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.text('Video Call'), findsOneWidget);
    expect(find.text('Audio'), findsNothing);
  });

  testWidgets('Wallet shows Google Play Billing on native, Weekly Auto-Payout for host, Legal & Notifications open cleanly', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    // 1. Caller Wallet shows Google Play Billing on non-web build
    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-wallet', gender: 'MALE', nickname: 'Arjun_99').copyWith(coinBalance: 640)
      ..packs = [
        const CoinPack(
          id: 'p-1',
          title: 'Starter',
          priceInrPaise: 4900,
          priceInr: 49,
          coins: 120,
          bonusCoins: 0,
          totalCoins: 120,
          playSku: 'coins_starter_49',
        ),
      ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: WalletStudioTab(appState: boyState)),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Google Play Billing · Instant credit'), findsOneWidget);
    expect(find.text('Razorpay UPI · Instant credit'), findsNothing);
    boyState.dispose();

    // 2. Host Earnings shows Weekly Auto-Payout Cycle
    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-payout', gender: 'FEMALE', nickname: 'Nila_M');
    girlState.recordPushNotice(title: 'Payout update', body: 'Monday batch ready', targetTab: 3);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: WalletStudioTab(appState: girlState)),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Weekly Auto-Payout Cycle'), findsOneWidget);
    expect(find.text('2x Weekly'), findsOneWidget);
    expect(find.textContaining('KYC verified'), findsOneWidget);

    // 3. NotificationsPage displays recorded foreground push notice & clears unread on Mark read
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: NotificationsPage(appState: girlState, onOpenTab: (_) {}),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Payout update'), findsOneWidget);
    expect(find.text('Mark read'), findsOneWidget);
    await tester.tap(find.text('Mark read'));
    await tester.pumpAndSettle();
    expect(find.text('Mark read'), findsNothing);
    girlState.dispose();

    // 4. LegalSafetyPage switches tabs cleanly
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: const LegalSafetyPage(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Privacy Policy'), findsOneWidget);
    await tester.tap(find.text('18+ Safety'));
    await tester.pumpAndSettle();
    expect(find.text('Child Safety Standards (18+ & Zero CSAE)'), findsOneWidget);
  });

  testWidgets('Unverified female sees KYC Verification Pending gate and EN/ML UI toggle works', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-unverified', gender: 'FEMALE', nickname: 'Kavya_M').copyWith(
        isVerifiedHost: false,
        kycStatus: 'NONE',
        isOnline: false,
      );

    await tester.pumpWidget(
      ListenableBuilder(
        listenable: girlState,
        builder: (context, _) => MaterialApp(
          theme: buildWebtoolinerTheme(),
          locale: girlState.locale,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          supportedLocales: const [Locale('en'), Locale('ml')],
          home: HomeShell(appState: girlState),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('KYC Pending'), findsOneWidget);
    expect(find.text('Verification Pending'), findsOneWidget);
    expect(find.text('Complete KYC Verification'), findsNWidgets(2)); // Title + CTA button
    expect(find.text('Go Online Now'), findsNothing);

    // Switch UI language from EN to ML
    await tester.tap(find.text('EN'));
    await tester.pumpAndSettle();
    expect(girlState.locale.languageCode, 'ml');
    expect(find.text('മല'), findsOneWidget);
    expect(find.text('വെരിഫിക്കേഷൻ പെൻഡിങ്'), findsOneWidget);
    expect(find.text('ഗോ ലൈവ്'), findsOneWidget);

    // Pending Admin approval state
    girlState.me = girlState.me!.copyWith(kycStatus: 'PENDING');
    await girlState.setAppLocale('en');
    await tester.pumpAndSettle();
    expect(find.text('Verification Pending · Admin Approval'), findsOneWidget);
    expect(find.text('Refresh Status'), findsOneWidget);

    // HostKycPage renders cleanly
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HostKycPage(appState: girlState),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Host KYC & Voice Verification'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Submit KYC for Admin Approval'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Submit KYC for Admin Approval'), findsOneWidget);

    girlState.dispose();
  });

  testWidgets('Wallet uses Sandbox Test Payment fallback when Play products are not live yet', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    var mockedBalance = 640;
    final mockHttp = MockClient((req) async {
      final path = req.url.path;
      if (path == '/api/wallet/orders/create') {
        return http.Response(
          jsonEncode({
            'orderId': 'ord-sbx-1',
            'provider': 'DEV_TEST',
            'providerOrderId': 'order_dev_1',
            'amountPaise': 4900,
            'gstPaise': 747,
            'currency': 'INR',
            'razorpayKeyId': null,
            'coinsToCredit': 120,
          }),
          200,
        );
      }
      if (path == '/api/wallet/orders/verify') {
        mockedBalance = 760;
        return http.Response(jsonEncode({'coinBalance': mockedBalance, 'coinsAdded': 120, 'alreadyPaid': false}), 200);
      }
      if (path == '/api/auth/me') {
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'm-sbx',
              'publicHandle': 'KD-MSBX',
              'nickname': 'Arjun_99',
              'gender': 'MALE',
              'role': 'CALLER',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'NONE',
              'coinBalance': mockedBalance,
              'hostEarningsPaise': 0,
              'is18PlusConfirmed': true,
            },
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final boyState = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-sbx-1'
      ..paymentSandboxEnabled = true
      ..me = _makeSelf(id: 'm-sbx', gender: 'MALE', nickname: 'Arjun_99').copyWith(coinBalance: 640)
      ..packs = [
        const CoinPack(
          id: 'p-1',
          title: 'Starter',
          priceInrPaise: 4900,
          priceInr: 49,
          coins: 120,
          bonusCoins: 0,
          totalCoins: 120,
          playSku: 'stranger_coins_welcome',
        ),
      ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: WalletStudioTab(appState: boyState)),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Pay ₹49'));
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.text('Test Payment (Sandbox)'), findsOneWidget);

    await tester.tap(find.text('Complete Test Pay'));
    await tester.pumpAndSettle();
    expect(boyState.me?.coinBalance, 760);

    boyState.dispose();
  });

  testWidgets('DailyCheckinState parses checkedInToday/streakDays and disables Claim Daily Free Hearts after claim', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final parsedClaimed = DailyCheckinState.fromJson({'checkedInToday': true, 'streakDays': 4});
    expect(parsedClaimed.claimedToday, isTrue);
    expect(parsedClaimed.streakCount, 4);

    var claimedOnServer = false;
    var balance = 100;
    final mockHttp = MockClient((req) async {
      final path = req.url.path;
      if (path == '/api/wallet/checkin') {
        claimedOnServer = true;
        balance += 10;
        return http.Response(jsonEncode({'coinsAwarded': 10, 'coinBalance': balance, 'streakDays': 1}), 200);
      }
      if (path == '/api/wallet/summary') {
        return http.Response(
          jsonEncode({
            'coinBalance': balance,
            'hostEarningsPaise': 0,
            'minPayoutPaise': 50000,
            'isFirstRechargeAvailable': true,
            'dailyCheckin': {'checkedInToday': claimedOnServer, 'streakDays': claimedOnServer ? 1 : 0},
            'transactions': <dynamic>[],
            'payouts': <dynamic>[],
          }),
          200,
        );
      }
      if (path == '/api/auth/me') {
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'm-chk',
              'publicHandle': 'KD-CHK1',
              'nickname': 'Caller_1',
              'gender': 'MALE',
              'role': 'CALLER',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'NONE',
              'coinBalance': balance,
              'hostEarningsPaise': 0,
              'is18PlusConfirmed': true,
            },
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final state = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-chk-1'
      ..me = _makeSelf(id: 'm-chk', gender: 'MALE', nickname: 'Caller_1').copyWith(coinBalance: 100)
      ..walletSummary = WalletSummary.fromJson({
        'coinBalance': 100,
        'hostEarningsPaise': 0,
        'minPayoutPaise': 50000,
        'isFirstRechargeAvailable': true,
        'dailyCheckin': {'checkedInToday': false, 'streakDays': 0},
        'transactions': <dynamic>[],
        'payouts': <dynamic>[],
      });

    await tester.pumpWidget(
      ListenableBuilder(
        listenable: state,
        builder: (context, _) => MaterialApp(
          theme: buildWebtoolinerTheme(),
          home: Scaffold(body: WalletStudioTab(appState: state)),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Claim Daily Free Hearts'), findsOneWidget);
    await tester.tap(find.text('Claim Daily Free Hearts'));
    await tester.pumpAndSettle();

    expect(state.me?.coinBalance, 110);
    expect(state.walletSummary?.dailyCheckin?.claimedToday, isTrue);
    expect(find.text('Claim Daily Free Hearts'), findsNothing);
    expect(find.text('Claimed Today · Streak 1'), findsOneWidget);

    state.dispose();
  });

  testWidgets('PostCallScreen back button dismisses receipt and returns to Home for both Boy and Girl', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    for (final gender in <String>['MALE', 'FEMALE']) {
      final state = AppState()
        ..initialized = true
        ..token = 'preview-demo-token'
        ..me = _makeSelf(id: 'usr-$gender', gender: gender, nickname: gender == 'FEMALE' ? 'Nila_M' : 'Arjun_99')
        ..callReceipt = CallEndSummary(
          callId: 'call-back-$gender',
          callType: 'AUDIO',
          topic: 'Chill Talk',
          language: 'ml',
          peer: _makePeer(id: 'peer-$gender', gender: gender == 'FEMALE' ? 'MALE' : 'FEMALE', nickname: 'Peer'),
          durationSeconds: 45,
          coinsSpent: 60,
          hostEarnedPaise: 300,
          freeVibeCheckSeconds: 15,
        );
      final router = createAppRouter(state);
      await tester.pumpWidget(
        MaterialApp.router(
          theme: buildWebtoolinerTheme(),
          routerConfig: router,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(PostCallScreen), findsOneWidget);

      await tester.tap(find.byIcon(Icons.arrow_back_rounded));
      await tester.pumpAndSettle();

      expect(state.callReceipt, isNull);
      expect(find.byType(PostCallScreen), findsNothing);
      expect(find.byType(HomeShell), findsOneWidget);
      state.dispose();
    }
  });

  testWidgets('ActiveCallScreen shows low-balance warning and Quick Top-Up updates coins mid-call', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-low', gender: 'MALE', nickname: 'Arjun_99').copyWith(coinBalance: 60)
      ..packs = const <CoinPack>[
        CoinPack(
          id: 'pack-starter',
          title: 'Starter Pack',
          coins: 450,
          bonusCoins: 0,
          totalCoins: 450,
          priceInrPaise: 4900,
          priceInr: 49,
          playSku: 'stranger_coins_450',
        ),
      ];

    final session = _makeSession(_makePeer(id: 'f-low', gender: 'FEMALE', nickname: 'Nila_M'));
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: state, session: session),
      ),
    );
    await tester.pump();

    expect(find.textContaining('Low balance'), findsOneWidget);
    expect(find.text('Add Coins'), findsOneWidget);

    await tester.tap(find.text('Add Coins'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.text('Quick Top-Up (Stay in Call)'), findsOneWidget);
    await tester.ensureVisible(find.text('₹49'));
    await tester.tap(find.text('₹49'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    expect(state.me?.coinBalance, 510);
    expect(find.text('♥ 510'), findsOneWidget);
    expect(find.textContaining('Low balance'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('HostKycPage allows Voice-only KYC submission without Selfie Photo, UPI, or PAN', (tester) async {
    String? postedUpi;
    String? postedVoice;
    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/auth/kyc') {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        postedUpi = body['upiId'] as String?;
        postedVoice = body['voiceSampleUrl'] as String?;
        return http.Response(jsonEncode(<String, dynamic>{'kycId': 'kyc-1', 'status': 'PENDING'}), 200);
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final girlState = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-kyc-voice'
      ..me = _makeSelf(id: 'f-kyc', gender: 'FEMALE', nickname: 'Nila_M')
          .copyWith(voiceIntroUrl: 'https://carenlove.in/sample.m4a', kycStatus: 'NONE', isVerifiedHost: false);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HostKycPage(appState: girlState),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('Required'), findsOneWidget);
    expect(find.textContaining('Optional'), findsWidgets);

    await tester.drag(find.byType(ListView), const Offset(0, -400));
    await tester.pumpAndSettle();
    final submitBtn = find.text('Submit KYC for Admin Approval');
    await tester.tap(submitBtn);
    await tester.pumpAndSettle();

    expect(postedVoice, 'https://carenlove.in/sample.m4a');
    expect(postedUpi, '');
    girlState.dispose();
  });

  testWidgets('MeetTab displays scrollable Private Sparks strip above Host Live and UserProfilePage handles Follow lock/unlock & stats', (tester) async {
    String followStatus = 'NONE';
    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/profiles/f-spark-1' && req.method == 'GET') {
        final unlocked = followStatus == 'ACCEPTED';
        return http.Response(
          jsonEncode(<String, dynamic>{
            'profile': <String, dynamic>{
              'id': 'f-spark-1',
              'publicHandle': 'KD-FSPK',
              'nickname': 'Diya_S',
              'gender': 'FEMALE',
              'role': 'HOST',
              'languages': const ['ml', 'en'],
              'moods': const ['Films'],
              'avatarId': 'av-2',
              'bio': 'Movie chats and late evening vibes',
              'isVerifiedHost': true,
              'trustScore': 99,
              'isOnline': true,
              'isBusy': false,
              'acceptsAudio': true,
              'acceptsVideo': true,
            },
            'follow': <String, dynamic>{'status': followStatus, 'incomingStatus': 'NONE'},
            'stats': <String, dynamic>{
              'followersCount': unlocked ? 13 : 12,
              'followingCount': 2,
              'audioSeconds': 325,
              'videoSeconds': 95,
              'totalCalls': 9,
              'ratingAvg': 4.9,
              'ratingCount': 7,
            },
            'followers': const [
              <String, dynamic>{
                'id': 'm-fan-1',
                'publicHandle': 'KD-MFAN',
                'nickname': 'Arjun_K',
                'avatarId': 'av-1',
                'gender': 'MALE',
                'isOnline': true,
                'acceptedAt': '2026-12-30T08:00:00.000Z',
              }
            ],
            'reviews': const [
              <String, dynamic>{
                'id': 'rev-1',
                'stars': 5,
                'vibeTag': 'Warm Voice',
                'createdAt': '2026-12-30T07:00:00.000Z',
                'rater': <String, dynamic>{
                  'id': 'm-fan-1',
                  'publicHandle': 'KD-MFAN',
                  'nickname': 'Arjun_K',
                  'avatarId': 'av-1',
                  'gender': 'MALE',
                  'isOnline': true,
                  'acceptedAt': '2026-12-30T08:00:00.000Z',
                },
              }
            ],
            'sparks': <String, dynamic>{
              'isPrivate': true,
              'isUnlocked': unlocked,
              'count': 1,
              'items': unlocked
                  ? const [
                      <String, dynamic>{
                        'id': 'sp-1',
                        'mediaType': 'TEXT',
                        'caption': 'Ready for tea break movie talks!',
                        'bgTone': 'plum',
                        'expiresAt': '2026-12-31T08:00:00.000Z',
                        'createdAt': '2026-12-30T08:00:00.000Z',
                        'viewedByMe': false,
                      }
                    ]
                  : const <dynamic>[],
            },
          }),
          200,
        );
      }
      if (req.url.path == '/api/profiles/f-spark-1/follow' && req.method == 'POST') {
        followStatus = 'PENDING';
        return http.Response(jsonEncode(<String, dynamic>{'status': 'PENDING'}), 200);
      }
      if (req.url.path == '/api/profiles/sparks/feed') {
        return http.Response(
          jsonEncode(<String, dynamic>{
            'feed': const <dynamic>[],
            'pendingFollowRequestsCount': 0,
          }),
          200,
        );
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final hostPeer = _makePeer(id: 'f-spark-1', gender: 'FEMALE', nickname: 'Diya_S');
    final boyState = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-boy-sparks'
      ..me = _makeSelf(id: 'm-caller-1', gender: 'MALE', nickname: 'Kiran_V')
      ..hosts = [hostPeer]
      ..sparksFeed = [
        SparkFeedEntry(
          host: hostPeer,
          followStatus: 'NONE',
          isUnlocked: false,
          activeCount: 1,
          hasUnseen: true,
        ),
      ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(
          body: MeetTab(appState: boyState, onOpenWalletTab: () {}),
        ),
      ),
    );
    await tester.pump();

    // Vibes strip sits above Host Live with centered name & + Follow pill
    expect(find.text('Vibes'), findsOneWidget);
    expect(find.text('+ Follow'), findsOneWidget);

    // Tap Lock icon on the Vibe card -> opens "Vibes are for followers" bottom sheet
    await tester.tap(find.byIcon(Icons.lock_rounded).first);
    await tester.pumpAndSettle();

    expect(find.text('Vibes are for followers'), findsOneWidget);

    // Tap Follow inside the lock sheet -> flips to Requested
    await tester.tap(find.text('Follow').last);
    await tester.pumpAndSettle();
    expect(find.text('Requested'), findsWidgets);

    // Navigate to Diya_S's Profile Page from the sheet link
    await tester.tap(find.textContaining('profile'));
    await tester.pumpAndSettle();

    expect(find.text('Available'), findsOneWidget);
    expect(find.text('followers'), findsOneWidget);
    expect(find.text('4.9'), findsOneWidget);
    expect(find.text('reviews'), findsOneWidget);
    expect(find.text('Audio'), findsOneWidget);
    expect(find.text('Video Call'), findsOneWidget);

    final profileList = find.byType(Scrollable).first;
    await tester.scrollUntilVisible(find.text('Vibes are for followers'), 200, scrollable: profileList);
    await tester.pumpAndSettle();
    expect(find.text('Vibes are for followers'), findsOneWidget);

    await tester.tap(find.text('Reviews (1)'));
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(find.text('Warm Voice'), 200, scrollable: profileList);
    await tester.pumpAndSettle();
    expect(find.text('Warm Voice'), findsOneWidget);

    // Dispose cleanly before exiting test so timers cancel without assertion errors
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    boyState.dispose();
  });

  testWidgets('New coin rates (1/s audio, 5/s video), Girl outgoing call buttons removed, and ActiveCallScreen safety ticker', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    // 1) MeetTab renders 1 heart/sec Audio & 5 hearts/sec Video Call aligned side-by-side
    final diyaHost = _makePeer(id: 'h-diya', gender: 'FEMALE', nickname: 'Diya_Kochi');
    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-rate-1', gender: 'MALE', nickname: 'Arjun_99')
      ..hosts = [diyaHost];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: MeetTab(appState: boyState, onOpenWalletTab: () {})),
      ),
    );
    await tester.pump();

    expect(find.text('❤️ 1/sec'), findsOneWidget);
    expect(find.text('❤️ 5/sec'), findsOneWidget);
    expect(find.text('● Online'), findsOneWidget);
    expect(find.text('Audio'), findsOneWidget);
    expect(find.text('Video Call'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    // 2) Female PinFavoritesTab has NO Call/Video button
    const pinnedCaller = FavoriteProfile(
      id: 'm-pinned-1',
      publicHandle: 'KD-7741',
      nickname: 'Arjun_99',
      gender: 'MALE',
      role: 'CALLER',
      languages: ['ml'],
      moods: ['Chill Talk'],
      avatarId: 'av-1',
      bio: '',
      isVerifiedHost: false,
      trustScore: 98,
      isOnline: true,
      isBusy: false,
      favoritedAt: '2026-12-30T10:00:00Z',
      note: 'Good talk',
    );
    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-host-1', gender: 'FEMALE', nickname: 'Diya_Kochi')
      ..favorites = [pinnedCaller];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: PinFavoritesTab(appState: girlState)),
      ),
    );
    expect(find.text('Call'), findsNothing);
    expect(find.text('Video'), findsNothing);
    expect(find.text('Arjun_99'), findsOneWidget);

    // 2b) Missed call shows Missed pill on Calls tab (and no outgoing Call button for Girls)
    girlState.recentCalls = [
      RecentCallItem(
        callId: 'missed-call-1',
        callType: 'AUDIO',
        matchMode: 'DIRECT',
        status: 'MISSED',
        durationSeconds: 0,
        coinsCharged: 0,
        hostEarnedPaise: 0,
        startedAt: '2026-12-30 18:00',
        isInitiator: false,
        isFavorite: false,
        peer: _makePeer(id: 'm-pinned-1', gender: 'MALE', nickname: 'Arjun_99'),
      ),
    ];
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: girlState),
      ),
    );
    await tester.tap(find.text('Calls'));
    await tester.pumpAndSettle();
    expect(find.text('Missed'), findsOneWidget);
    expect(find.text('Audio'), findsNothing);
    expect(find.text('Video'), findsNothing);

    // 3) ActiveCallScreen shows Safety Notice scrolling ticker for both Male & Female and handles backgrounding
    final boySession = _makeSession(diyaHost, callType: 'AUDIO');
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: boyState, session: boySession),
      ),
    );
    await tester.pump();
    expect(find.byType(SafetyMarqueeTicker), findsOneWidget);
    expect(find.textContaining('Never share personal details'), findsWidgets);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    final girlSession = _makeSession(_makePeer(id: 'm-10', gender: 'MALE', nickname: 'Arjun_99'), callType: 'AUDIO');
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: girlState, session: girlSession),
      ),
    );
    await tester.pump();
    expect(find.byType(SafetyMarqueeTicker), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    boyState.dispose();
    girlState.dispose();
  });

  testWidgets('CareNloveSplashGate shows full intro on first launch and quick animated logo + CareNlove on reopen',
      (tester) async {
    final firstState = AppState()..initialized = true;
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: CareNloveSplashGate(
          appState: firstState,
          isFirstLaunch: true,
          child: const Scaffold(body: Text('AppReady')),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 700));
    expect(find.text('Private voice & video talks'), findsOneWidget);
    expect(find.text('CareNlove'), findsOneWidget);

    await tester.pump(const Duration(milliseconds: 950));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Private voice & video talks'), findsNothing);

    final reopenState = AppState()..initialized = true;
    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: CareNloveSplashGate(
          key: const ValueKey('reopen-splash'),
          appState: reopenState,
          isFirstLaunch: false,
          child: const Scaffold(body: Text('AppReady')),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 220));
    expect(find.byType(Image), findsOneWidget);
    expect(find.text('CareNlove'), findsOneWidget);
    expect(find.text('Private voice & video talks'), findsNothing);

    await tester.pump(const Duration(milliseconds: 650));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.byType(Image), findsNothing);
    expect(find.text('CareNlove'), findsNothing);
    expect(find.text('AppReady'), findsOneWidget);
    firstState.dispose();
    reopenState.dispose();
  });

  testWidgets('Ringing End button cuts call immediately even if endCall API stalls, and PostCallScreen offers direct Block', (tester) async {
    final stalledCompleter = Completer<Map<String, dynamic>>();
    String? blockedTargetId;

    final mockHttp = MockClient((req) async {
      if (req.url.path == '/api/calls/call-ring-1/end') {
        await stalledCompleter.future;
        return http.Response(jsonEncode(<String, dynamic>{'ended': true}), 200);
      }
      if (req.url.path == '/api/calls/safety/block') {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        blockedTargetId = body['targetUserId'] as String?;
        return http.Response(jsonEncode(<String, dynamic>{'blocked': true}), 200);
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final state = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-ring-cut'
      ..me = _makeSelf(id: 'm-ring-1', gender: 'MALE', nickname: 'Arjun_99');

    final ringingSession = ActiveCallSession(
      callId: 'call-ring-1',
      roomName: 'room-ring-1',
      callType: 'AUDIO',
      peer: _makePeer(id: 'f-host-ring', gender: 'FEMALE', nickname: 'Diya_Kochi'),
      media: const MediaSessionInfo(mode: 'livekit', roomName: 'room-ring-1'),
      freeVibeCheckSeconds: 15,
      ratePerMin: 60,
      callStatus: 'RINGING',
      durationSeconds: 0,
      isInitiator: true,
    );
    state.activeCall = ringingSession;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: state, session: ringingSession),
      ),
    );
    await tester.pump();

    // Tap Red End while ringing — must cut immediately without awaiting stalled HTTP endCall!
    await tester.tap(find.byIcon(Icons.call_end_rounded));
    await tester.pump();
    expect(state.activeCall, isNull);
    expect(state.callReceipt, isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    // PostCallScreen exposes standalone Block button without requiring an abuse tag
    final peer = _makePeer(id: 'm-block-peer', gender: 'MALE', nickname: 'Vikram_K');
    final girlState = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockHttp))
      ..initialized = true
      ..token = 'tok-girl-block'
      ..me = _makeSelf(id: 'f-girl-1', gender: 'FEMALE', nickname: 'Nila_M');
    final summary = CallEndSummary(
      callId: 'call-ended-1',
      callType: 'AUDIO',
      topic: 'Chill Talk',
      language: 'ml',
      peer: peer,
      durationSeconds: 45,
      coinsSpent: 30,
      hostEarnedPaise: 200,
      freeVibeCheckSeconds: 15,
    );
    girlState.callReceipt = summary;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: PostCallScreen(appState: girlState, summary: summary),
      ),
    );
    await tester.pumpAndSettle();

    final blockBtn = find.text("Don't want to talk? Block Vikram_K");
    await tester.scrollUntilVisible(blockBtn, 200, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await tester.tap(blockBtn);
    await tester.pumpAndSettle();

    expect(find.text('Block Vikram_K?'), findsOneWidget);
    await tester.tap(find.text('Block'));
    await tester.pumpAndSettle();

    expect(blockedTargetId, 'm-block-peer');
    expect(girlState.callReceipt, isNull);

    stalledCompleter.complete(<String, dynamic>{'ended': true});
    await tester.pump(const Duration(seconds: 5));
    state.dispose();
    girlState.dispose();
  });

  testWidgets('Pressing Back during connected call minimizes to Home without cutting call and Ongoing bar restores or ends it', (tester) async {
    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-min-1', gender: 'MALE', nickname: 'Arjun_99');

    final activeSession = _makeSession(
      _makePeer(id: 'f-min-1', gender: 'FEMALE', nickname: 'Nila_M'),
      callType: 'AUDIO',
    );
    state.setActiveCallFromSession(activeSession);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ListenableBuilder(
          listenable: state,
          builder: (_, _) => Stack(
            children: [
              HomeShell(appState: state),
              if (state.activeCall != null)
                Positioned.fill(
                  child: Offstage(
                    offstage: state.callMinimized,
                    child: ActiveCallScreen(
                      key: ValueKey('call-${state.activeCall!.callId}'),
                      appState: state,
                      session: state.activeCall!,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
    await tester.pump();

    // Tap Back arrow in ActiveCallScreen top bar -> minimizes without cutting call
    expect(find.text('Earpiece'), findsOneWidget);
    expect(find.text('Speaker'), findsNothing);
    await tester.tap(find.text('Earpiece'));
    await tester.pump();
    expect(find.text('Speaker'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();

    expect(state.callMinimized, isTrue);
    expect(state.activeCall, isNotNull);
    expect(find.textContaining('In call with Nila_M'), findsOneWidget);

    // Tap ongoing call bar -> expands full-screen call again
    await tester.tap(find.textContaining('In call with Nila_M'));
    await tester.pump();
    expect(state.callMinimized, isFalse);

    // Minimize again and tap End inside the ongoing call bar -> ends call cleanly
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.tap(find.text('End').first);
    await tester.pump();
    expect(state.activeCall, isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('Zero or insufficient Boy coins redirects to Wallet instead of throwing error on call tap', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-zero-1', gender: 'MALE', nickname: 'Arjun_0').copyWith(coinBalance: 0)
      ..hosts = [_makePeer(id: 'f-host-z', gender: 'FEMALE', nickname: 'Nila_M')];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: state),
      ),
    );
    await tester.pump();

    // Tap Audio while coinBalance is 0 -> redirects straight to Wallet tab
    await tester.tap(find.text('Audio').first);
    await tester.pumpAndSettle();

    expect(state.activeCall, isNull);
    expect(find.text('Available Balance'), findsOneWidget);
    expect(find.text('Add Hearts'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    state.dispose();
  });

  testWidgets('Female Host cannot trigger outgoing calls from Home pinned callers or startDirectCall', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-host-99', gender: 'FEMALE', nickname: 'Nila_M')
      ..favorites = [
        const FavoriteProfile(
          id: 'm-pinned-1',
          publicHandle: 'KD-7741',
          nickname: 'Arjun_99',
          gender: 'MALE',
          role: 'CALLER',
          languages: ['ml'],
          moods: ['Chill Talk'],
          avatarId: 'av-1',
          bio: '',
          isVerifiedHost: false,
          trustScore: 100,
          isOnline: true,
          isBusy: false,
          note: '',
          favoritedAt: '2026-12-30T10:00:00.000Z',
        ),
      ];

    // Direct call call-site guard returns false for Female Host accounts
    final blocked = await state.startDirectCall('m-pinned-1', 'AUDIO');
    expect(blocked, isFalse);
    expect(state.activeCall, isNull);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: state),
      ),
    );
    await tester.pump();

    // Tapping a pinned caller on HostHomeTab opens UserProfilePage instead of dialing
    await tester.scrollUntilVisible(find.text('Arjun_99'), 300, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Arjun_99'));
    await tester.pump();
    await tester.tap(find.text('Arjun_99'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(state.activeCall, isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('WebtoolinerApp persistent call overlay provides Overlay/Navigator without No Overlay error',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-overlay-1', gender: 'MALE', nickname: 'Arjun_99')
      ..activeCall = ActiveCallSession(
        callId: 'overlay-call-1',
        roomName: 'room-overlay-1',
        callType: 'AUDIO',
        language: 'ml',
        peer: _makePeer(id: 'f-host-ov', gender: 'FEMALE', nickname: 'Nila_M'),
        media: const MediaSessionInfo(mode: 'preview', roomName: 'room-overlay-1'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 60,
        callStatus: 'ACTIVE',
        durationSeconds: 10,
        isInitiator: true,
      );

    await tester.pumpWidget(WebtoolinerApp(appState: state));
    await tester.pump(const Duration(milliseconds: 600));

    expect(tester.takeException(), isNull);
    expect(find.text('Nila_M'), findsWidgets);
    expect(find.text('Earpiece'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('Offline hosts disable Audio/Video buttons and block startDirectCall', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    const offlineHost = PublicProfile(
      id: 'f-off-1',
      publicHandle: 'KD-FOFF',
      nickname: 'Diya_Off',
      gender: 'FEMALE',
      role: 'HOST',
      languages: ['ml'],
      moods: ['Chill Talk'],
      avatarId: 'av-2',
      bio: 'Malayalam friendly talk',
      isVerifiedHost: true,
      trustScore: 100,
      isOnline: false,
      isBusy: false,
    );
    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-off-test', gender: 'MALE', nickname: 'Arjun_99')
      ..hosts = [offlineHost];

    // Direct call call-site guard returns false for offline hosts
    final started = await state.startDirectCall('f-off-1', 'AUDIO');
    expect(started, isFalse);
    expect(state.activeCall, isNull);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: state),
      ),
    );
    await tester.pump();

    expect(find.text('Diya_Off'), findsOneWidget);
    expect(find.text('Offline'), findsOneWidget);

    final audioBtn = tester.widget<ElevatedButton>(
      find.ancestor(of: find.text('Audio'), matching: find.byType(ElevatedButton)).first,
    );
    final videoBtn = tester.widget<OutlinedButton>(
      find.ancestor(of: find.text('Video Call'), matching: find.byType(OutlinedButton)).first,
    );
    expect(audioBtn.onPressed, isNull);
    expect(videoBtn.onPressed, isNull);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('ActiveCallScreen End uses server-settled duration, coins, and balance on PostCallScreen',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final mockClient = MockClient((req) async {
      if (req.url.path.endsWith('/end')) {
        return http.Response(
          jsonEncode({
            'ended': true,
            'callId': 'settle-call-1',
            'durationSeconds': 75,
            'coinsCharged': 60,
            'hostEarnedPaiseTotal': 400,
            'callerCoinBalance': 440,
            'hostEarningsPaise': 2800,
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      if (req.url.path.endsWith('/auth/me')) {
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'm-settle-1',
              'publicHandle': 'KD-MSET',
              'nickname': 'Arjun_99',
              'gender': 'MALE',
              'role': 'CALLER',
              'languages': ['ml'],
              'moods': ['Chill Talk'],
              'avatarId': 'av-1',
              'bio': '',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
              'kycStatus': 'NONE',
              'coinBalance': 440,
              'hostEarningsPaise': 2400,
              'is18PlusConfirmed': true,
            },
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      if (req.url.path.endsWith('/icebreakers')) {
        return http.Response(jsonEncode({'cards': <dynamic>[]}), 200);
      }
      return http.Response(jsonEncode(<String, dynamic>{}), 200);
    });

    final state = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockClient))
      ..initialized = true
      ..token = 'jwt-settle-test'
      ..me = _makeSelf(id: 'm-settle-1', gender: 'MALE', nickname: 'Arjun_99')
      ..activeCall = ActiveCallSession(
        callId: 'settle-call-1',
        roomName: 'room-settle-1',
        callType: 'AUDIO',
        language: 'ml',
        peer: _makePeer(id: 'f-host-s', gender: 'FEMALE', nickname: 'Nila_M'),
        media: const MediaSessionInfo(mode: 'preview', roomName: 'room-settle-1'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 60,
        callStatus: 'ACTIVE',
        durationSeconds: 76, // Simulated 1s local drift ahead of server's 75s
        isInitiator: true,
      );

    await tester.pumpWidget(
      ListenableBuilder(
        listenable: state,
        builder: (context, _) => MaterialApp(
          theme: buildWebtoolinerTheme(),
          home: state.activeCall != null
              ? ActiveCallScreen(appState: state, session: state.activeCall!)
              : PostCallScreen(appState: state, summary: state.callReceipt!),
        ),
      ),
    );
    await tester.pump();

    await tester.tap(find.text('End'));
    await tester.pumpAndSettle();

    expect(state.callReceipt?.durationSeconds, 75);
    expect(state.callReceipt?.coinsSpent, 60);
    expect(state.callReceipt?.hostEarnedPaise, 400);
    expect(state.me?.coinBalance, 440);
    expect(find.text('01:15'), findsOneWidget);
    expect(find.text('60 ♥'), findsOneWidget);
    expect(find.text('440 ♥'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('SparksViewerPage opens full screen with X close and sends emoji reaction without comments',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    String? capturedEmoji;
    final mockClient = MockClient((req) async {
      if (req.url.path.endsWith('/react')) {
        final decoded = jsonDecode(req.body) as Map<String, dynamic>;
        capturedEmoji = decoded['emoji'] as String?;
        return http.Response(
          jsonEncode({
            'reacted': true,
            'myReaction': capturedEmoji,
            'reactionCount': 1,
            'reactions': [
              {'emoji': capturedEmoji, 'count': 1},
            ],
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      return http.Response(jsonEncode({'viewed': true}), 200);
    });

    final state = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockClient))
      ..initialized = true
      ..token = 'jwt-vibe-react'
      ..me = _makeSelf(id: 'm-viewer-1', gender: 'MALE', nickname: 'Arjun_99');

    final host = _makePeer(id: 'f-vibe-host', gender: 'FEMALE', nickname: 'Nila_M');
    const olderSpark = SparkItem(
      id: 'spark-react-0',
      mediaType: 'TEXT',
      caption: 'Earlier morning hello',
      bgTone: 'rose',
      expiresAt: '2026-12-31T22:00:00.000Z',
      createdAt: '2026-12-30T19:00:00.000Z',
      viewedByMe: false,
    );
    const spark = SparkItem(
      id: 'spark-react-1',
      mediaType: 'TEXT',
      caption: 'Evening tea & music!',
      bgTone: 'plum',
      expiresAt: '2026-12-31T22:00:00.000Z',
      createdAt: '2026-12-30T21:00:00.000Z',
      viewedByMe: false,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: SparksViewerPage(
          appState: state,
          host: host,
          sparks: const [olderSpark, spark],
        ),
      ),
    );
    await tester.pump();

    // Latest uploaded status renders first regardless of list order
    expect(find.text('Evening tea & music!'), findsOneWidget);
    expect(find.byIcon(Icons.close_rounded), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('❤️'), findsOneWidget);
    expect(find.text('🔥'), findsOneWidget);

    await tester.tap(find.text('🔥'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 950));

    expect(capturedEmoji, '🔥');
    expect(find.text('1'), findsOneWidget);
    expect(find.text('View Profile'), findsOneWidget);
    expect(find.text('Call Audio'), findsNothing);
    expect(find.text('Video Call'), findsNothing);

    // Rotates smoothly after 6s to the next status
    await tester.pump(const Duration(seconds: 6));
    expect(find.text('Earlier morning hello'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('ActiveCallScreen Report & Block dialog opens without overflow and submits cleanly', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    bool reportedCalled = false;
    final mockClient = MockClient((req) async {
      if (req.url.path == '/api/calls/safety/report' && req.method == 'POST') {
        reportedCalled = true;
        return http.Response(jsonEncode({'reported': true}), 201);
      }
      return http.Response('{}', 200);
    });

    final state = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockClient))
      ..initialized = true
      ..token = 'jwt-report-1'
      ..me = _makeSelf(id: 'm-rep-1', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-rep-1', gender: 'FEMALE', nickname: 'Nila_M');
    final session = _makeSession(peer);
    state.activeCall = session;

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: state, session: session),
      ),
    );
    await tester.pump();

    await tester.tap(find.text('Report'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 250));

    expect(find.text('Report & Block Nila_M'), findsOneWidget);
    expect(find.text('End & Report'), findsOneWidget);

    await tester.tap(find.text('End & Report'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    expect(reportedCalled, isTrue);
    expect(state.activeCall, isNull);
    expect(state.callReceipt, isNotNull);

    await tester.pump(const Duration(seconds: 4));
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(milliseconds: 100));
    state.dispose();
  });

  testWidgets('Girls viewing Boy profile do not see Follow button, minPayout defaults to 120000, Boy Calls clean copy, Girl FAB Post Vibe',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    expect(WalletSummary.fromJson(const {}).minPayoutPaise, 120000);

    final mockClient = MockClient((req) async {
      if (req.url.path == '/api/profiles/m-boy-target') {
        return http.Response(
          jsonEncode({
            'profile': {
              'id': 'm-boy-target',
              'publicHandle': 'KD-7777',
              'nickname': 'Kiran_V',
              'gender': 'MALE',
              'role': 'CALLER',
              'languages': ['ml'],
              'moods': ['Films'],
              'avatarId': 'av-1',
              'bio': 'Film buff',
              'isVerifiedHost': false,
              'trustScore': 100,
              'isOnline': true,
              'isBusy': false,
            },
            'follow': {'status': 'NONE', 'incomingStatus': 'NONE'},
            'stats': {
              'followersCount': 0,
              'followingCount': 2,
              'audioSeconds': 120,
              'videoSeconds': 0,
              'totalCalls': 2,
              'ratingAvg': 4.7,
              'ratingCount': 2,
            },
            'followers': <dynamic>[],
            'reviews': <dynamic>[],
            'sparks': null,
          }),
          200,
        );
      }
      return http.Response('{}', 200);
    });

    final girlState = AppState(apiClient: ApiClient(baseUrl: 'http://127.0.0.1:0', client: mockClient))
      ..initialized = true
      ..token = 'jwt-girl-prof'
      ..me = _makeSelf(id: 'f-viewer-1', gender: 'FEMALE', nickname: 'Nila_M');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: UserProfilePage(appState: girlState, userId: 'm-boy-target'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Kiran_V'), findsOneWidget);
    expect(find.text('Follow'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: girlState),
      ),
    );
    await tester.pump();
    expect(find.text('Post Vibe'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();

    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-boy-2', gender: 'MALE', nickname: 'Arjun_99');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: AgainTab(appState: boyState)),
      ),
    );
    await tester.pump();
    expect(find.text('Recent calls & 24-hour mutual alias reconnects.'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    girlState.dispose();
    boyState.dispose();
  });

  testWidgets('WebtoolinerApp shows IncomingCallScreen overlay even while PostCallScreen (End Screen) is open',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    SharedPreferences.setMockInitialValues(<String, Object>{'cn_seen_intro_splash': true});

    final hostPeer = _makePeer(id: 'f-host-inc', gender: 'FEMALE', nickname: 'Diya_K');

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-boy-inc', gender: 'MALE', nickname: 'Arjun_99')
      ..callReceipt = CallEndSummary(
        callId: 'call-prev-end',
        callType: 'AUDIO',
        topic: 'Chill Talk',
        language: 'ml',
        peer: hostPeer,
        durationSeconds: 75,
        coinsSpent: 60,
        hostEarnedPaise: 400,
        freeVibeCheckSeconds: 15,
      )
      ..incomingCall = ActiveCallSession(
        callId: 'call-new-ring',
        roomName: 'room-new-ring',
        callType: 'AUDIO',
        peer: hostPeer,
        media: const MediaSessionInfo(mode: 'preview', roomName: 'room-new-ring'),
        freeVibeCheckSeconds: 15,
        ratePerMin: 60,
        callStatus: 'RINGING',
        durationSeconds: 0,
        isInitiator: false,
      );

    await tester.pumpWidget(WebtoolinerApp(appState: state, isFirstLaunch: false));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 900));

    expect(find.byType(PostCallScreen), findsOneWidget);
    expect(find.byType(IncomingCallScreen), findsOneWidget);
    expect(find.text('Answer'), findsOneWidget);

    state.rejectIncomingCall();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.byType(IncomingCallScreen), findsNothing);
    expect(find.byType(PostCallScreen), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(milliseconds: 100));
    state.dispose();
  });

  testWidgets('Redesigned Post a Private Vibe composer supports 60s Video, Live Camera Photo, and Background Theme',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-vibe-1', gender: 'FEMALE', nickname: 'Diya_K');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(
          body: Builder(
            builder: (ctx) => Center(
              child: ElevatedButton(
                onPressed: () => showSparksComposerSheet(ctx, girlState),
                child: const Text('Open Vibe Composer'),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open Vibe Composer'));
    await tester.pumpAndSettle();

    expect(find.text('Post a Private Vibe'), findsOneWidget);
    expect(find.text('Mood'), findsOneWidget);
    expect(find.text('Voice'), findsOneWidget);
    expect(find.text('Photo'), findsOneWidget);
    expect(find.text('60s Video'), findsOneWidget);
    expect(find.text('Background Theme'), findsOneWidget);
    expect(find.text('24h Private Vibe'), findsOneWidget);
    expect(find.text('Card Vibe:'), findsNothing);

    await tester.tap(find.text('Photo'));
    await tester.pumpAndSettle();
    expect(find.text('Live Camera'), findsOneWidget);
    expect(find.text('Gallery'), findsOneWidget);

    await tester.tap(find.text('60s Video'));
    await tester.pumpAndSettle();
    expect(find.text('Record Video'), findsOneWidget);
    expect(find.text('Upload Video'), findsOneWidget);
    expect(find.text('Live camera · max 60s'), findsOneWidget);

    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    girlState.dispose();
  });

  testWidgets('SparksViewerPage renders 60s Video Vibe safely without plugin crash or overflow', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-vw-1', gender: 'MALE', nickname: 'Arjun_99');

    final host = _makePeer(id: 'f-vw-1', gender: 'FEMALE', nickname: 'Diya_K');
    final videoSpark = SparkItem(
      id: 'spark-vid-1',
      mediaType: 'VIDEO',
      caption: 'Evening coffee vlog!',
      mediaUrl: 'data:video/mp4;base64,AAAA',
      bgTone: 'rose',
      expiresAt: DateTime.now().add(const Duration(hours: 20)).toIso8601String(),
      createdAt: DateTime.now().toIso8601String(),
      viewedByMe: false,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: SparksViewerPage(
          appState: state,
          host: host,
          sparks: [videoSpark],
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.textContaining('60s Video Vibe'), findsOneWidget);
    expect(find.text('Evening coffee vlog!'), findsOneWidget);
    expect(find.text('View Profile'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('WalletStudioTab displays prominent Hearts hero and grey strikethrough original MRP pricing',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final parsedWelcome = CoinPack.fromJson({
      'id': 'pack-welcome',
      'title': 'Welcome Offer',
      'coins': 150,
      'bonusCoins': 150,
      'totalCoins': 300,
      'priceInrPaise': 1900,
      'priceInr': 19,
      'originalPriceInrPaise': 3900,
      'originalPriceInr': 39,
      'playSku': 'stranger_coins_welcome',
    });
    expect(parsedWelcome.hasStrikePrice, isTrue);
    expect(parsedWelcome.originalPriceLabel, '₹39');
    expect(parsedWelcome.priceLabel, '₹19');
    expect(parsedWelcome.discountPercent, 51);

    final noStrikePack = CoinPack.fromJson({
      'id': 'pack-flat',
      'title': 'Flat Pack',
      'coins': 450,
      'bonusCoins': 0,
      'totalCoins': 450,
      'priceInrPaise': 4900,
      'priceInr': 49,
      'originalPriceInrPaise': 0,
      'playSku': 'stranger_coins_450',
    });
    expect(noStrikePack.hasStrikePrice, isFalse);
    expect(noStrikePack.originalPriceLabel, isNull);

    final boyState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-mrp-1', gender: 'MALE', nickname: 'Arjun_99')
      ..packs = [parsedWelcome, noStrikePack];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: WalletStudioTab(appState: boyState)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('300 Hearts'), findsOneWidget);
    expect(find.text('51% OFF'), findsOneWidget);
    expect(find.text('₹39'), findsOneWidget);
    expect(find.text('₹19'), findsOneWidget);

    final strikeText = tester.widget<Text>(find.text('₹39'));
    expect(strikeText.style?.decoration, TextDecoration.lineThrough);

    final heartsText = tester.widget<Text>(find.text('300 Hearts'));
    final priceText = tester.widget<Text>(find.text('₹19'));
    expect((heartsText.style?.fontSize ?? 0) > (priceText.style?.fontSize ?? 0), isTrue);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    boyState.dispose();
  });

  testWidgets('Welcome Offer pack shows only before first recharge and hides permanently afterward', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    const welcomePack = CoinPack(
      id: 'pack-welcome',
      title: 'Welcome Offer',
      coins: 150,
      bonusCoins: 150,
      totalCoins: 300,
      priceInrPaise: 1900,
      priceInr: 19,
      originalPriceInrPaise: 3900,
      originalPriceInr: 39,
      playSku: 'stranger_coins_welcome',
    );
    const starterPack = CoinPack(
      id: 'pack-starter',
      title: 'Starter Pack',
      coins: 450,
      bonusCoins: 0,
      totalCoins: 450,
      priceInrPaise: 4900,
      priceInr: 49,
      originalPriceInrPaise: 6900,
      originalPriceInr: 69,
      playSku: 'stranger_coins_450',
    );

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-welc-1', gender: 'MALE', nickname: 'Arjun_99')
      ..walletSummary = const WalletSummary(
        coinBalance: 30,
        hostEarningsPaise: 0,
        minPayoutPaise: 120000,
        isFirstRechargeAvailable: true,
        transactions: [],
        payouts: [],
      )
      ..packs = const [welcomePack, starterPack];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: Scaffold(body: WalletStudioTab(appState: state)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Welcome Offer'), findsOneWidget);
    expect(find.text('Starter Pack'), findsOneWidget);

    state.markFirstRechargeUsedLocally();
    await tester.pumpAndSettle();

    expect(find.text('Welcome Offer'), findsNothing);
    expect(find.text('Starter Pack'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('Girl HostHomeTab shows My Vibes & Requests section with active Vibe and inline delete',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final girlState = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'f-vibe-home', gender: 'FEMALE', nickname: 'Diya_K');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: HomeShell(appState: girlState),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('My Vibes & Requests'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();

    expect(find.text('My Vibes & Requests'), findsOneWidget);
    expect(find.text('Chaya & Malayalam film music vibes tonight!'), findsOneWidget);
    expect(find.byIcon(Icons.delete_outline_rounded), findsOneWidget);

    await tester.ensureVisible(find.byIcon(Icons.delete_outline_rounded));
    await tester.tap(find.byIcon(Icons.delete_outline_rounded));
    await tester.pumpAndSettle();

    expect(find.text('Chaya & Malayalam film music vibes tonight!'), findsNothing);
    expect(find.textContaining('No active Vibes yet'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    girlState.dispose();
  });

  testWidgets('Direct and Random Video calls start directly without Request mutual reveal prompt', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-vid-direct', gender: 'MALE', nickname: 'Arjun_99');

    final peer = _makePeer(id: 'f-vid-direct', gender: 'FEMALE', nickname: 'Nila_M');
    final videoSession = _makeSession(peer, callType: 'VIDEO');

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: ActiveCallScreen(appState: state, session: videoSession),
      ),
    );
    await tester.pump();

    expect(find.text('Camera stays off'), findsNothing);
    expect(find.text('Request mutual reveal'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });

  testWidgets('SparksViewerPage auto-advances stories via progress bar and renders floating reaction splash',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final state = AppState()
      ..initialized = true
      ..token = 'preview-demo-token'
      ..me = _makeSelf(id: 'm-st-1', gender: 'MALE', nickname: 'Arjun_99');

    final host = _makePeer(id: 'f-st-1', gender: 'FEMALE', nickname: 'Diya_K');
    final now = DateTime.now();
    final sparks = [
      SparkItem(
        id: 'sp-1',
        mediaType: 'TEXT',
        caption: 'First Vibe Story',
        bgTone: 'plum',
        expiresAt: now.add(const Duration(hours: 20)).toIso8601String(),
        createdAt: now.toIso8601String(),
        viewedByMe: false,
      ),
      SparkItem(
        id: 'sp-2',
        mediaType: 'TEXT',
        caption: 'Second Vibe Story',
        bgTone: 'rose',
        expiresAt: now.add(const Duration(hours: 20)).toIso8601String(),
        createdAt: now.subtract(const Duration(minutes: 5)).toIso8601String(),
        viewedByMe: false,
      ),
    ];

    await tester.pumpWidget(
      MaterialApp(
        theme: buildWebtoolinerTheme(),
        home: SparksViewerPage(appState: state, host: host, sparks: sparks),
      ),
    );
    await tester.pump();
    expect(find.text('First Vibe Story'), findsOneWidget);
    expect(find.byType(FractionallySizedBox), findsNWidgets(2));

    // Tap reaction emoji and verify animated splash + floating bursts render cleanly
    await tester.tap(find.text('🔥'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.text('🔥'), findsWidgets);

    // Wait out burst timers & 6s auto-advance to second Vibe
    await tester.pump(const Duration(milliseconds: 1100));
    await tester.pump(const Duration(seconds: 5));
    await tester.pump();
    expect(find.text('Second Vibe Story'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    state.dispose();
  });
}
