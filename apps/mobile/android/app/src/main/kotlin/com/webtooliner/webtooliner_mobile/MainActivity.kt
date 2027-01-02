package com.webtooliner.webtooliner_mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.view.WindowManager
import androidx.core.content.ContextCompat
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val securityChannel = "com.webtooliner.app/security"
    private val audioChannel = "com.webtooliner.app/audio"
    private var activeRingtone: Ringtone? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        ensureNotificationChannel()

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, securityChannel).setMethodCallHandler { call, result ->
            when (call.method) {
                "setSecureScreen" -> {
                    val enable = call.argument<Boolean>("enable") ?: false
                    runOnUiThread {
                        if (enable) {
                            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                        } else {
                            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                        }
                    }
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, audioChannel).setMethodCallHandler { call, result ->
            when (call.method) {
                "startRingtone" -> {
                    startIncomingRingtone()
                    result.success(true)
                }
                "stopRingtone" -> {
                    stopIncomingRingtone()
                    result.success(true)
                }
                "setSpeakerphone" -> {
                    val on = call.argument<Boolean>("on") ?: false
                    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
                    am.mode = AudioManager.MODE_IN_COMMUNICATION
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                        @Suppress("DEPRECATION")
                        am.isSpeakerphoneOn = on
                    }
                    result.success(true)
                }
                "startCallService" -> {
                    val peerName = call.argument<String>("peerName") ?: "Member"
                    val callType = call.argument<String>("callType") ?: "Audio"
                    startOngoingCallService(peerName, callType)
                    result.success(true)
                }
                "stopCallService" -> {
                    stopOngoingCallService()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun startIncomingRingtone() {
        try {
            stopIncomingRingtone()
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            val ringtone = RingtoneManager.getRingtone(applicationContext, uri)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone.isLooping = true
            }
            ringtone.audioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            ringtone.play()
            activeRingtone = ringtone
        } catch (_: Exception) {
        }
    }

    private fun stopIncomingRingtone() {
        try {
            activeRingtone?.stop()
            activeRingtone = null
        } catch (_: Exception) {
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = nm.getNotificationChannel("carenlove_calls")
            if (existing == null) {
                val channel = NotificationChannel(
                    "carenlove_calls",
                    "CareNlove Calls & Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Incoming calls, missed call alerts, and account notifications"
                    enableVibration(true)
                }
                nm.createNotificationChannel(channel)
            }
        }
    }

    private fun startOngoingCallService(peerName: String, callType: String) {
        try {
            val intent = Intent(this, CallForegroundService::class.java).apply {
                putExtra(CallForegroundService.EXTRA_PEER_NAME, peerName)
                putExtra(CallForegroundService.EXTRA_CALL_TYPE, callType)
            }
            ContextCompat.startForegroundService(this, intent)
        } catch (_: Exception) {
        }
    }

    private fun stopOngoingCallService() {
        try {
            stopService(Intent(this, CallForegroundService::class.java))
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        stopIncomingRingtone()
        stopOngoingCallService()
        super.onDestroy()
    }
}
