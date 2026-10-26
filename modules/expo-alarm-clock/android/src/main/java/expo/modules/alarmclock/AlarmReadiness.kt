package expo.modules.alarmclock

import android.Manifest
import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

class AlarmReadiness(private val context: Context) {
  private fun <T> query(block: () -> T): T? = runCatching(block).getOrNull()
  fun notificationsAllowed(): Boolean {
    return context.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
      (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
  }
  fun channelAllowed(): Boolean {
    if (Build.VERSION.SDK_INT < 26) return true
    val manager = context.getSystemService(NotificationManager::class.java)
    // A missing channel will be created by the playback service when it starts.
    val channel = manager.getNotificationChannel("super-alarm-ringing-v1") ?: return true
    val groupBlocked = Build.VERSION.SDK_INT >= 28 && channel.group?.let { manager.getNotificationChannelGroup(it)?.isBlocked } == true
    return channel.importance != NotificationManager.IMPORTANCE_NONE && !groupBlocked
  }
  fun snapshot(): Map<String, Any?> = mapOf(
    "exactAllowed" to query { AlarmScheduler(context).canSchedule() },
    "notificationsAllowed" to query { notificationsAllowed() },
    "channelAllowed" to query { channelAllowed() },
    "fullScreenAllowed" to query { Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent() },
    "alarmVolume" to query {
      val audio = context.getSystemService(AudioManager::class.java)
      mapOf("current" to audio.getStreamVolume(AudioManager.STREAM_ALARM), "max" to audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), "muted" to audio.isStreamMute(AudioManager.STREAM_ALARM))
    },
    "backgroundRestricted" to query { Build.VERSION.SDK_INT >= 28 && context.getSystemService(ActivityManager::class.java).isBackgroundRestricted },
    "batteryOptimized" to query { !context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName) },
    "powerSaveMode" to query { context.getSystemService(PowerManager::class.java).isPowerSaveMode }
  )
  fun open(target: String) {
    val details = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
    val requested = when (target) {
      "sound" -> Intent(Settings.ACTION_SOUND_SETTINGS)
      "battery" -> Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
      "power" -> Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
      "background" -> details
      "channel" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).putExtra(Settings.EXTRA_CHANNEL_ID, "super-alarm-ringing-v1") else details
      else -> error("Unknown alarm settings screen")
    }
    for (intent in listOf(requested, details, Intent(Settings.ACTION_SETTINGS))) {
      try { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return }
      catch (_: android.content.ActivityNotFoundException) { }
      catch (_: SecurityException) { }
    }
    error("This phone could not open the settings screen. Open Android Settings manually.")
  }
}
