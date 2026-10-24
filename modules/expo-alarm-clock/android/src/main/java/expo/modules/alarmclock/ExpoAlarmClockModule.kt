package expo.modules.alarmclock

import android.Manifest
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class ExpoAlarmClockModule : Module() {
  private val context: Context get() = appContext.reactContext ?: error("Android context unavailable")
  private val scheduler get() = AlarmScheduler(context)
  private var receiver: BroadcastReceiver? = null
  private var receiverContext: Context? = null
  private fun settings(action: String) { context.startActivity(Intent(action, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  private fun command(action: String, id: String, minutes: Int = 0) {
    // A UI call runs in the foreground, or an existing ringing service already exists.
    context.startService(Intent(context, AlarmPlaybackService::class.java).setAction(action).putExtra("alarmId", id).putExtra("minutes", minutes))
  }
  private fun faceWashGain(id: String, quiet: Boolean) {
    if (AlarmStore(context).active().firstOrNull() != id) return
    context.startService(Intent(context, AlarmPlaybackService::class.java)
      .setAction(AlarmPlaybackService.FACE_WASH_GAIN).putExtra("alarmId", id).putExtra("quiet", quiet))
  }
  override fun definition() = ModuleDefinition {
    Name("ExpoAlarmClock")
    Events("onAlarmChanged")
    OnActivityEntersBackground { AlarmStore(context).active().firstOrNull()?.let { faceWashGain(it, false) } }
    OnCreate {
      receiverContext = context.applicationContext
      receiver = object : BroadcastReceiver() { override fun onReceive(context: Context, intent: Intent) { sendEvent("onAlarmChanged", mapOf("id" to intent.getStringExtra("alarmId"))) } }
      if (Build.VERSION.SDK_INT >= 33) receiverContext!!.registerReceiver(receiver, IntentFilter(AlarmPlaybackService.CHANGED), Context.RECEIVER_NOT_EXPORTED)
      else { @Suppress("DEPRECATION") receiverContext!!.registerReceiver(receiver, IntentFilter(AlarmPlaybackService.CHANGED)) }
    }
    OnDestroy { receiver?.let { receiverContext?.unregisterReceiver(it) }; receiver = null; receiverContext = null }
    AsyncFunction("scheduleAlarm") { data: Map<String, Any?> -> scheduler.schedule(AlarmConfig.fromJson(JSONObject(data))) }
    AsyncFunction("cancelAlarm") { id: String -> scheduler.cancel(id) }
    AsyncFunction("setFaceWashQuiet") { id: String, quiet: Boolean -> faceWashGain(id, quiet) }
    AsyncFunction("rescheduleAll") { data: List<Map<String, Any?>> -> scheduler.reconcile(data.map { AlarmConfig.fromJson(JSONObject(it)) }) }
    AsyncFunction("stopAlarm") { id: String ->
      val store = AlarmStore(context)
      store.setActive(store.active().filter { it != id })
      command(AlarmPlaybackService.STOP, id)
    }
    AsyncFunction("snoozeAlarm") { id: String, minutes: Int ->
      require(minutes in 1..60) { "Invalid snooze duration" }
      val store = AlarmStore(context)
      val config = store.ringing(id) ?: error("Alarm is not ringing")
      require(config.snoozeEnabled) { "Snooze is disabled" }
      scheduler.schedule(config.copy(triggerAt = System.currentTimeMillis() + minutes * 60000L, snoozed = true))
      store.acknowledge(listOf(id))
      store.setActive(store.active().filter { it != id })
      command(AlarmPlaybackService.STOP, id)
    }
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
      val manager = context.getSystemService(NotificationManager::class.java)
      val channelAllowed = Build.VERSION.SDK_INT < 26 || manager.getNotificationChannel("super-alarm-ringing-v1")?.importance != NotificationManager.IMPORTANCE_NONE
      manager.areNotificationsEnabled() && channelAllowed && (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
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
