package expo.modules.alarmclock

import android.content.Context

/** Count distinct technical failures only for the currently ringing occurrence. */
internal class EmergencyRecovery(context: Context) {
  private val store = AlarmStore(context)
  private val preferences = context.getSharedPreferences("super_alarm_native", Context.MODE_PRIVATE)

  fun available(config: AlarmConfig): Boolean =
    preferences.getString("recoveryOccurrence", null) == config.occurrenceId &&
      recoveryUnlocked(preferences.getStringSet("recoveryFailures", emptySet()).orEmpty())

  fun record(id: String, occurrence: String, scannerSession: String?, washToken: String?) =
    synchronized(AlarmTests.lock) {
      val active = store.ringing(id) ?: return@synchronized
      if (store.active().firstOrNull() != id || active.occurrenceId != occurrence ||
        occurrence.isBlank() || !active.qrRequired || active.isTest || active.emergencyDismissEnabled
      ) return@synchronized
      val key = if (washToken != null) {
        val attempt = FaceWashAttempts(context = appContext).current() ?: return@synchronized
        if (!attempt.matches(id, occurrence, washToken) ||
          attempt.remaining(android.os.SystemClock.elapsedRealtime()) == 0L) return@synchronized
        "wash:$washToken"
      } else {
        if (scannerSession.isNullOrBlank() || scannerSession.length > 100) return@synchronized
        "scan:$scannerSession"
      }
      val savedOccurrence = preferences.getString("recoveryOccurrence", null)
      val savedFailures = preferences.getStringSet("recoveryFailures", emptySet()).orEmpty()
      val failures = addRecoveryFailure(savedOccurrence, occurrence, savedFailures, key)
      if (savedOccurrence != occurrence || failures != savedFailures) {
        check(preferences.edit().putString("recoveryOccurrence", occurrence)
          .putStringSet("recoveryFailures", failures).commit()) { "Unable to save camera recovery state" }
      }
    }

  private val appContext = context.applicationContext
}
