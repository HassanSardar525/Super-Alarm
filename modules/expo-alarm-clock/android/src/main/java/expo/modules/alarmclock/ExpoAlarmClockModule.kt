package expo.modules.alarmclock

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.media.RingtoneManager
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import org.json.JSONObject

class ExpoAlarmClockModule : Module() {
  private val context: Context get() = appContext.reactContext ?: error("Android context unavailable")
  private val scheduler get() = AlarmScheduler(context)
  private var receiver: BroadcastReceiver? = null
  private var receiverContext: Context? = null
  private var tonePicker: Promise? = null
  private fun settings(action: String) { context.startActivity(Intent(action, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  override fun definition() = ModuleDefinition {
    Name("ExpoAlarmClock")
    Events("onAlarmChanged")
    OnActivityEntersBackground {
      val attempts = FaceWashAttempts(context)
      attempts.current()?.let { attempts.abort(it.alarmId, it.occurrenceId, it.token) }
    }
    OnCreate {
      receiverContext = context.applicationContext
      receiver = object : BroadcastReceiver() { override fun onReceive(context: Context, intent: Intent) { sendEvent("onAlarmChanged", mapOf("id" to intent.getStringExtra("alarmId"))) } }
      if (Build.VERSION.SDK_INT >= 33) receiverContext!!.registerReceiver(receiver, IntentFilter(AlarmPlaybackService.CHANGED), Context.RECEIVER_NOT_EXPORTED)
      else { @Suppress("DEPRECATION") receiverContext!!.registerReceiver(receiver, IntentFilter(AlarmPlaybackService.CHANGED)) }
    }
    OnDestroy {
      tonePicker?.resolve(null); tonePicker = null
      receiver?.let { receiverContext?.unregisterReceiver(it) }; receiver = null; receiverContext = null
    }
    AsyncFunction("pickAlarmTone") { existingUri: String?, promise: Promise ->
      if (tonePicker != null) {
        promise.reject("ERR_TONE_PICKER_BUSY", "An alarm tone picker is already open.", null)
      } else {
        val activity = appContext.currentActivity
        if (activity == null) promise.reject("ERR_TONE_PICKER", "Open the app to choose an alarm sound.", null)
        else {
          tonePicker = promise
          try {
            val intent = Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
              .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM)
              .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
              .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
              .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Alarm sound")
              .putExtra(RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI)
              .putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, existingUri?.let { Uri.parse(it) } ?: android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI)
            @Suppress("DEPRECATION")
            activity.startActivityForResult(intent, 7102)
          } catch (error: Exception) {
            tonePicker = null
            promise.reject("ERR_TONE_PICKER", "The phone's alarm tone picker is unavailable.", error)
          }
        }
      }
    }.runOnQueue(Queues.MAIN)
    OnActivityResult { _, result ->
      if (result.requestCode == 7102) {
        val promise = tonePicker
        tonePicker = null
        if (result.resultCode != Activity.RESULT_OK) promise?.resolve(null)
        else {
          val uri = if (Build.VERSION.SDK_INT >= 33) result.data?.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri::class.java)
            else { @Suppress("DEPRECATION") result.data?.getParcelableExtra<Uri>(RingtoneManager.EXTRA_RINGTONE_PICKED_URI) }
          // Some OEM pickers can return Silent despite SHOW_SILENT=false. Never save it.
          if (uri == null) promise?.resolve(null)
          else {
            try {
              val isDefault = uri == android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI
              val name = if (isDefault) "System default" else RingtoneManager.getRingtone(context, uri)?.getTitle(context) ?: "Alarm tone"
              promise?.resolve(mapOf("uri" to if (isDefault) null else uri.toString(), "name" to name))
            } catch (error: Exception) {
              promise?.reject("ERR_TONE_PICKER", "This alarm sound could not be read. Choose another tone.", error)
            }
          }
        }
      }
    }
    AsyncFunction("getSystemColors") {
      if (Build.VERSION.SDK_INT < 31) null
      else runCatching {
        val tones = listOf(0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000)
        listOf("accent1", "accent2", "accent3", "neutral1", "neutral2").associateWith { palette ->
          tones.map { tone ->
            val id = context.resources.getIdentifier("system_${palette}_$tone", "color", "android")
            check(id != 0) { "System color unavailable" }
            "#%06x".format(context.getColor(id) and 0xffffff)
          }
        }
      }.getOrNull()
    }
    AsyncFunction("getAlarmReadiness") { AlarmReadiness(context).snapshot() }
    AsyncFunction("openAlarmSettings") { target: String -> AlarmReadiness(context).open(target) }
    AsyncFunction("startTestAlarm") { data: Map<String, Any?> -> AlarmTests(context).start(AlarmConfig.fromJson(JSONObject(data))) }.runOnQueue(Queues.MAIN)
    AsyncFunction("stopTestAlarm") { id: String -> AlarmTests(context).stop(id); Unit }.runOnQueue(Queues.MAIN)
    AsyncFunction("getTestAlarm") {
      AlarmTests(context).current()?.let { mapOf("id" to it.id, "triggerAt" to it.triggerAt, "testExpiresAt" to it.testExpiresAt) }
    }
    AsyncFunction("scheduleAlarm") { data: Map<String, Any?> ->
      val config = AlarmConfig.fromJson(JSONObject(data))
      require(!config.isTest && !config.id.startsWith("test:")) { "Use the isolated test alarm operation." }
      scheduler.schedule(config)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("cancelAlarm") { id: String -> scheduler.cancel(id) }.runOnQueue(Queues.MAIN)
    AsyncFunction("getFaceWashState") { FaceWashAttempts(context).state() }.runOnQueue(Queues.MAIN)
    AsyncFunction("beginFaceWashAttempt") { id: String, occurrence: String, token: String ->
      FaceWashAttempts(context).begin(id, occurrence, token)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("abortFaceWashAttempt") { id: String, occurrence: String, token: String ->
      FaceWashAttempts(context).abort(id, occurrence, token)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("completeFaceWashAttempt") { id: String, occurrence: String, token: String ->
      FaceWashAttempts(context).complete(id, occurrence, token); Unit
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("rescheduleAll") { data: List<Map<String, Any?>> -> scheduler.reconcile(data.map { AlarmConfig.fromJson(JSONObject(it)) }) }.runOnQueue(Queues.MAIN)
    AsyncFunction("recordCameraFailure") { id: String, occurrence: String, scanner: String?, wash: String? ->
      EmergencyRecovery(context).record(id, occurrence, scanner, wash); Unit
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stopAlarm") { id: String, occurrence: String, method: String ->
      synchronized(AlarmTests.lock) {
        val store = AlarmStore(context)
        val active = store.ringing(id) ?: error("The alarm is no longer ringing.")
        check(store.active().firstOrNull() == id && active.occurrenceId == occurrence && occurrence.isNotBlank()) {
          "The alarm occurrence has changed."
        }
        check(!active.isTest && allowsDismissal(method, active.qrRequired, active.faceWashEnabled,
          active.emergencyDismissEnabled, EmergencyRecovery(context).available(active))) {
          "This dismissal method is unavailable for the current alarm."
        }
        store.setActive(store.active().filter { it != id })
        store.clearRinging(id)
        FaceWashAttempts(context).current()
        FaceWashAttempts(context).notifyPlayback()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("snoozeAlarm") { id: String, minutes: Int ->
      synchronized(AlarmTests.lock) {
        require(minutes in 1..60) { "Invalid snooze duration" }
        val store = AlarmStore(context)
        val config = store.ringing(id) ?: error("Alarm is not ringing")
        require(config.snoozeEnabled && !config.isTest) { "Snooze is disabled" }
        scheduler.schedule(config.copy(triggerAt = System.currentTimeMillis() + minutes * 60000L, snoozed = true))
        store.acknowledge(listOf(id))
        store.setActive(store.active().filter { it != id })
        store.clearRinging(id)
        FaceWashAttempts(context).current()
        FaceWashAttempts(context).notifyPlayback()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("getActiveAlarm") { AlarmStore(context).active().firstOrNull() }
    AsyncFunction("getConsumedAlarmIds") { AlarmStore(context).consumed().toList() }
    AsyncFunction("acknowledgeConsumed") { ids: List<String> -> AlarmStore(context).acknowledge(ids) }
    AsyncFunction("getScheduledAlarmIds") { AlarmStore(context).all().map { it.id } }
    AsyncFunction("getScheduledAlarms") { AlarmStore(context).all().map { mapOf("id" to it.id, "triggerAt" to it.triggerAt) } }
    AsyncFunction("canScheduleExactAlarms") { scheduler.canSchedule() }
    AsyncFunction("requestExactAlarmPermission") { if (Build.VERSION.SDK_INT >= 31 && !scheduler.canSchedule()) settings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM) }
    AsyncFunction("canUseFullScreenIntent") { Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent() }
    AsyncFunction("requestFullScreenIntentPermission") { if (Build.VERSION.SDK_INT >= 34) settings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT) }
    AsyncFunction("notificationsAllowed") {
      AlarmReadiness(context).notificationsAllowed() && AlarmReadiness(context).channelAllowed()
    }
    AsyncFunction("requestNotificationPermission") {
      val activity = appContext.currentActivity ?: error("Activity unavailable")
      val preferences = context.getSharedPreferences("super_alarm_permissions", Context.MODE_PRIVATE)
      val denied = Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
      val permanentlyDenied = denied && preferences.getBoolean("notification_requested", false) && !activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
      if (denied && !permanentlyDenied) {
        preferences.edit().putBoolean("notification_requested", true).apply()
        activity.runOnUiThread { activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7101) }
      } else context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
