// ignore_for_file: deprecated_member_use

import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../repositories/auth_repository.dart';

@pragma('vm:entry-point')
Future<void> _firebaseBackgroundMessageHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (_) {}
}

class PushService {
  static bool _initialized = false;
  static StreamSubscription<String>? _tokenSub;
  static StreamSubscription<RemoteMessage>? _fgSub;

  static Future<void> registerForUser({
    required String authToken,
    required AuthRepository authRepo,
    void Function(Map<String, dynamic> data)? onForegroundData,
  }) async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    if (authToken == 'preview-demo-token') return;

    try {
      if (!_initialized) {
        if (Firebase.apps.isEmpty) {
          await Firebase.initializeApp();
        }
        FirebaseMessaging.onBackgroundMessage(_firebaseBackgroundMessageHandler);
        await FirebaseMessaging.instance.requestPermission(
          alert: true,
          badge: true,
          sound: true,
        );
        _initialized = true;
      }

      final fcmToken = await FirebaseMessaging.instance.getToken();
      if (fcmToken != null && fcmToken.isNotEmpty) {
        await authRepo.savePushToken(authToken, fcmToken, platform: 'android');
      }

      await _tokenSub?.cancel();
      _tokenSub = FirebaseMessaging.instance.onTokenRefresh.listen((newToken) {
        if (newToken.isNotEmpty) {
          authRepo.savePushToken(authToken, newToken, platform: 'android').catchError((_) {});
        }
      });

      await _fgSub?.cancel();
      _fgSub = FirebaseMessaging.onMessage.listen((msg) {
        if (onForegroundData != null && msg.data.isNotEmpty) {
          onForegroundData(Map<String, dynamic>.from(msg.data));
        }
      });
    } catch (_) {
      // Safe no-op in widget tests or emulators without Play Services
    }
  }
}
