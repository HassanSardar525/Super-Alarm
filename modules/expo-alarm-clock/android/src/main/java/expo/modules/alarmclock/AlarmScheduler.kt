package expo.modules.alarmclock

import android.app.ActivityOptions
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

class AlarmScheduler(private val context: Context) {
  private val manager = context.getSystemService(AlarmManager::class.java)
  private val store = AlarmStore(context)
  fun canSchedule(): Boolean = Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms()
  private fun trigger(config: AlarmConfig): PendingIntent {
    val intent = Intent(context, AlarmReceiver::class.java).setData(Uri.parse("superalarm://trigger/${Uri.encode(config.id)}"))
      .putExtra("alarmId", config.id).putExtra("triggerAt", config.triggerAt)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
  fun screen(id: String): PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)!!
      .setAction(Intent.ACTION_VIEW).setData(Uri.parse("superalarm://alarm/ringing?alarmId=${Uri.encode(id)}"))
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val options = if (Build.VERSION.SDK_INT >= 35) ActivityOptions.makeBasic().apply {
      if (Build.VERSION.SDK_INT >= 36) setPendingIntentCreatorBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOW_ALWAYS)
      else { @Suppress("DEPRECATION") setPendingIntentCreatorBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED) }
    }.toBundle() else null
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE, options)
  }
  @Synchronized fun schedule(config: AlarmConfig) {
    check(canSchedule()) { "Precise alarm access is unavailable" }
    // Persist before exposing the alarm to the OS; compensate if OS scheduling fails.
    val previous = store.get(config.id)
    store.put(config)
    try { manager.setAlarmClock(AlarmManager.AlarmClockInfo(config.triggerAt, screen(config.id)), trigger(config)) }
    catch (error: Exception) { if (previous != null) store.put(previous) else store.remove(config.id); throw error }
  }
  fun cancel(id: String) = synchronized(AlarmTests.lock) {
    store.get(id)?.let { manager.cancel(trigger(it)) }
    store.remove(id)
    if (id in store.active()) {
      store.setActive(store.active().filter { it != id })
      store.clearRinging(id)
      FaceWashAttempts(context).current()
      FaceWashAttempts(context).notifyPlayback()
    }
  }
  fun reconcile(configs: List<AlarmConfig>) {
    val desired = configs.associateBy { it.id }
    store.all().filter { it.kind == "alarm" && !it.id.startsWith("test:") && it.id !in desired }.forEach { cancel(it.id) }
    for (config in configs) {
      val existing = store.get(config.id)
      if (config.id in store.consumed() && config.repeatDays.isEmpty()) continue
      if (existing?.revision == config.revision) {
        // Upgrade newly added playback metadata while preserving native snooze/recurrence times.
        if (existing.gradualVolume != config.gradualVolume || existing.faceWashEnabled != config.faceWashEnabled ||
          existing.exercise != config.exercise || existing.qrRequired != config.qrRequired ||
          existing.emergencyDismissEnabled != config.emergencyDismissEnabled)
          store.put(existing.copy(gradualVolume = config.gradualVolume, faceWashEnabled = config.faceWashEnabled, exercise = config.exercise,
            qrRequired = config.qrRequired, emergencyDismissEnabled = config.emergencyDismissEnabled))
        continue
      }
      schedule(config)
    }
  }
  fun restore(timeChanged: Boolean) {
    // Diagnostic tests never survive reboot/update or clock changes.
    AlarmTests(context).cleanup(discardAll = true)
    FaceWashAttempts(context).discard()
    for (config in store.all()) {
      if (config.isTest) {
        // A clock change must not turn an expired/past test into tomorrow's alarm.
        if (config.testExpiresAt <= System.currentTimeMillis() || config.triggerAt <= System.currentTimeMillis()) AlarmTests(context).stop(config.id)
        else schedule(config)
        continue
      }
      val now = System.currentTimeMillis()
      if (config.kind == "timer" || config.snoozed) {
        if (config.triggerAt > now) schedule(config) else { store.remove(config.id); store.markConsumed(config.id) }
      } else if (timeChanged || config.triggerAt <= now) {
        if (config.repeatDays.isNotEmpty() || timeChanged) schedule(config.copy(triggerAt = config.next(now)))
        else { store.remove(config.id); store.markConsumed(config.id) }
      } else schedule(config)
    }
  }
}
