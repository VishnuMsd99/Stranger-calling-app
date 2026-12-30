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
  static StreamSubscription<RemoteMessage>? _openSub;

  static Map<String, dynamic> _extractPayload(RemoteMessage msg) {
    final merged = Map<String, dynamic>.from(msg.data);
    final nTitle = msg.notification?.title?.trim();
    final nBody = msg.notification?.body?.trim();
    if (nTitle != null && nTitle.isNotEmpty && !merged.containsKey('title')) {
      merged['title'] = nTitle;
    }
    if (nBody != null && nBody.isNotEmpty && !merged.containsKey('body')) {
      merged['body'] = nBody;
    }
    return merged;
  }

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
        final payload = _extractPayload(msg);
        if (onForegroundData != null && payload.isNotEmpty) {
          onForegroundData(payload);
        }
      });

      await _openSub?.cancel();
      _openSub = FirebaseMessaging.onMessageOpenedApp.listen((msg) {
        final payload = _extractPayload(msg);
        if (onForegroundData != null && payload.isNotEmpty) {
          onForegroundData(payload);
        }
      });
    } catch (_) {
      // Safe no-op in widget tests or emulators without Play Services
    }
  }
}
