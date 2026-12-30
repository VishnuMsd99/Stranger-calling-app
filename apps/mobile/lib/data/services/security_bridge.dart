import 'package:flutter/services.dart';

/// Native Android bridge for OS-level FLAG_SECURE (blocking screenshots & screen recording)
/// and call ringtone/speakerphone audio routing.
class SecurityBridge {
  static const MethodChannel _security = MethodChannel('com.webtooliner.app/security');
  static const MethodChannel _audio = MethodChannel('com.webtooliner.app/audio');

  static Future<void> setSecureScreen(bool enable) async {
    try {
      await _security.invokeMethod<bool>('setSecureScreen', {'enable': enable});
    } on MissingPluginException {
      // Ignored on Web/tests where Android WindowManager is unavailable
    } catch (_) {
      // Ignore unsupported device errors
    }
  }

  static Future<void> startRingtone() async {
    try {
      await _audio.invokeMethod<bool>('startRingtone');
    } catch (_) {
      // Ignore on unsupported platforms
    }
  }

  static Future<void> stopRingtone() async {
    try {
      await _audio.invokeMethod<bool>('stopRingtone');
    } catch (_) {
      // Ignore
    }
  }

  static Future<void> setSpeakerphone(bool on) async {
    try {
      await _audio.invokeMethod<bool>('setSpeakerphone', {'on': on});
    } catch (_) {
      // Ignore
    }
  }

  static Future<void> startOngoingCallService({
    required String peerName,
    required String callType,
  }) async {
    try {
      await _audio.invokeMethod<bool>('startCallService', {
        'peerName': peerName,
        'callType': callType == 'VIDEO' ? 'Video' : 'Audio',
      });
    } catch (_) {
      // Ignored on Web/tests/unsupported hosts
    }
  }

  static Future<void> stopOngoingCallService() async {
    try {
      await _audio.invokeMethod<bool>('stopCallService');
    } catch (_) {
      // Ignore
    }
  }
}
