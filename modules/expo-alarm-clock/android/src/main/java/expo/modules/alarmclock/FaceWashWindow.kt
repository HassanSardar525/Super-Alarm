package expo.modules.alarmclock

/** Pure timing/identity rules shared by native begin, watchdog and completion. */
data class FaceWashWindow(val alarmId: String, val occurrenceId: String, val token: String, val deadline: Long) {
  fun matches(id: String, occurrence: String, attempt: String) =
    alarmId == id && occurrenceId == occurrence && token == attempt
  fun remaining(now: Long) = (deadline - now).coerceIn(0L, DURATION_MS)
  fun canComplete(id: String, occurrence: String, attempt: String, now: Long) =
    matches(id, occurrence, attempt) && now < deadline
  companion object { const val DURATION_MS = 20000L }
}

object AlarmGain {
  const val RAMP_MS = 30000L
  fun at(elapsed: Long, gradual: Boolean, silent: Boolean): Float = when {
    silent -> 0f
    !gradual -> 1f
    else -> 0.2f + 0.8f * (elapsed.toFloat() / RAMP_MS).coerceIn(0f, 1f)
  }
}
