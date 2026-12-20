package expo.modules.alarmclock

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.os.Build
import android.os.PowerManager
import org.json.JSONObject

/** A bounded native silence window. All callers share the alarm/test mutation lock. */
class FaceWashAttempts(private val context: Context) {
  private val preferences = context.getSharedPreferences("super_alarm_native", Context.MODE_PRIVATE)
  private val store = AlarmStore(context)
  private val manager = context.getSystemService(AlarmManager::class.java)
  private fun read(): FaceWashWindow? = preferences.getString("washAttempt", null)?.let {
    val json = JSONObject(it)
    FaceWashWindow(json.getString("alarmId"), json.getString("occurrenceId"), json.getString("token"), json.getLong("deadline"),
      if (json.isNull("exercise")) null else json.getString("exercise"))
  }
  private fun timeout(window: FaceWashWindow): PendingIntent = PendingIntent.getBroadcast(context, 0,
    Intent(context, FaceWashTimeoutReceiver::class.java)
      .setData(Uri.parse("superalarm://wash-timeout/${Uri.encode(window.occurrenceId)}/${Uri.encode(window.token)}"))
      .putExtra("alarmId", window.alarmId).putExtra("occurrenceId", window.occurrenceId).putExtra("token", window.token),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  private fun config(): AlarmConfig? = store.active().firstOrNull()?.let { store.ringing(it) }
  fun current(): FaceWashWindow? = synchronized(AlarmTests.lock) {
    val window = read() ?: return@synchronized null
    val active = config()
    if (active == null || active.id != window.alarmId || active.occurrenceId != window.occurrenceId) {
      clear(window); return@synchronized null
    }
    window
  }
  fun begin(id: String, occurrence: String, token: String): Map<String, Any> = synchronized(AlarmTests.lock) {
    val active = config() ?: error("The alarm is no longer ringing.")
    check(active.id == id && active.occurrenceId == occurrence && active.faceWashEnabled) { "The Face Wash alarm has changed. Scan again." }
    check(!active.isTest || active.testExpiresAt > System.currentTimeMillis()) { "Test alarm expired." }
    check(token.isNotBlank() && token.length <= 100) { "Invalid wash attempt." }
    current()?.let {
      check(it.remaining(SystemClock.elapsedRealtime()) > 0) { "Wash time expired. Scan again." }
      return@synchronized snapshot(it) // Duplicate scans cannot extend the deadline.
    }
    check(preferences.getString("washLastToken", null) != token) { "Scan again to start a new attempt." }
    val duration = FaceWashWindow.duration(active.exercise)
    val window = FaceWashWindow(id, occurrence, token, SystemClock.elapsedRealtime() + duration, active.exercise)
    val json = JSONObject().put("alarmId", id).put("occurrenceId", occurrence).put("token", token).put("deadline", window.deadline)
      .put("exercise", window.exercise ?: JSONObject.NULL)
    check(preferences.edit().putString("washAttempt", json.toString()).putString("washLastToken", token)
      .putString("washRetryOccurrence", occurrence).commit()) { "Could not save wash deadline." }
    try {
      // Distinct identity: this timeout never replaces a snooze, repeat or source alarm.
      manager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, window.deadline, timeout(window))
      wakeLock = context.getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SuperAlarm:wash-window").apply {
          acquire(duration + 1000L)
        }
      notifyPlayback()
    } catch (error: Exception) { clear(window); notifyPlayback(); throw error }
    snapshot(window)
  }
  fun abort(id: String, occurrence: String, token: String): Boolean = synchronized(AlarmTests.lock) {
    val window = read() ?: return@synchronized false
    if (!window.matches(id, occurrence, token)) return@synchronized false
    clear(window); notifyPlayback(); true
  }
  fun expire(): Boolean = synchronized(AlarmTests.lock) {
    val window = current() ?: return@synchronized false
    if (window.remaining(SystemClock.elapsedRealtime()) > 0) return@synchronized false
    clear(window); true
  }
  fun complete(id: String, occurrence: String, token: String) = synchronized(AlarmTests.lock) {
    val window = current() ?: error("Wash time expired. Scan again.")
    val active = config() ?: error("Alarm is no longer active.")
    check(window.canComplete(id, occurrence, token, SystemClock.elapsedRealtime()) &&
      (!active.isTest || active.testExpiresAt > System.currentTimeMillis())) { "Wash time expired. Scan again." }
    clear(window)
    // Removal and identity validation are atomic with deadline/test expiry and new ringing.
    if (active.isTest) AlarmTests(context).stop(id)
    else { store.setActive(store.active().filter { it != id }); store.clearRinging(id) }
    notifyPlayback()
  }
  fun discard() = synchronized(AlarmTests.lock) { read()?.let { clear(it) } }
  fun hasAttempted(occurrence: String) = preferences.getString("washRetryOccurrence", null) == occurrence
  fun state(): Map<String, Any?>? = synchronized(AlarmTests.lock) {
    if (expire()) notifyPlayback()
    val active = config() ?: return@synchronized null
    mapOf("alarmId" to active.id, "occurrenceId" to active.occurrenceId,
      "emergencyDismissEnabled" to active.emergencyDismissEnabled,
      "recoveryAvailable" to EmergencyRecovery(context).available(active),
      "attempt" to current()?.let { snapshot(it) })
  }
  private fun snapshot(window: FaceWashWindow): Map<String, Any> = mapOf(
    "alarmId" to window.alarmId, "occurrenceId" to window.occurrenceId,
    "token" to window.token, "remainingMs" to window.remaining(SystemClock.elapsedRealtime())) +
    (window.exercise?.let { mapOf("exercise" to it) } ?: emptyMap())
  private fun clear(window: FaceWashWindow) {
    manager.cancel(timeout(window))
    wakeLock?.let { if (it.isHeld) it.release() }; wakeLock = null
    check(preferences.edit().remove("washAttempt").commit()) { "Could not clear wash deadline." }
  }
  fun notifyPlayback() {
    val intent = Intent(context, AlarmPlaybackService::class.java).setAction(AlarmPlaybackService.WASH_CHANGED)
    if (Build.VERSION.SDK_INT >= 26 && store.active().isNotEmpty()) context.startForegroundService(intent)
    else context.startService(intent)
  }
  companion object { private var wakeLock: PowerManager.WakeLock? = null }
}
