package expo.modules.alarmclock

/** Pure timing/identity rules shared by native begin, watchdog and completion. */
data class FaceWashWindow(val alarmId: String, val occurrenceId: String, val token: String, val deadline: Long, val exercise: String? = null) {
  fun matches(id: String, occurrence: String, attempt: String) =
    alarmId == id && occurrenceId == occurrence && token == attempt
  fun remaining(now: Long) = (deadline - now).coerceIn(0L, duration(exercise))
  fun canComplete(id: String, occurrence: String, attempt: String, now: Long) =
    matches(id, occurrence, attempt) && now < deadline
  companion object {
    const val DURATION_MS = 20000L
    private const val EXERCISE_DURATION_MS = 45000L
    fun duration(exercise: String?) = if (exercise == null) DURATION_MS else EXERCISE_DURATION_MS
  }
}

object AlarmGain {
  const val RAMP_MS = 30000L
  fun at(elapsed: Long, gradual: Boolean, silent: Boolean): Float = when {
    silent -> 0f
    !gradual -> 1f
    else -> 0.2f + 0.8f * (elapsed.toFloat() / RAMP_MS).coerceIn(0f, 1f)
  }
}
