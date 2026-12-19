package expo.modules.alarmclock

import org.junit.Assert.*
import org.junit.Test

class FaceWashWindowTest {
  private val window = FaceWashWindow("alarm", "occurrence-1", "attempt-1", 21000)
  @Test fun completionMustArriveBeforeDeadline() {
    assertTrue(window.canComplete("alarm", "occurrence-1", "attempt-1", 20999))
    assertFalse(window.canComplete("alarm", "occurrence-1", "attempt-1", 21000))
    assertFalse(window.canComplete("alarm", "occurrence-1", "attempt-1", 21001))
    assertEquals(20000L, window.remaining(1000))
    assertEquals(0L, window.remaining(21000))
  }
  @Test fun staleCallbacksCannotCompleteAnotherAttemptOrOccurrence() {
    assertFalse(window.canComplete("other", "occurrence-1", "attempt-1", 1000))
    assertFalse(window.canComplete("alarm", "occurrence-2", "attempt-1", 1000))
    assertFalse(window.canComplete("alarm", "occurrence-1", "attempt-2", 1000))
    assertTrue(window.copy(token = "attempt-2", deadline = 41000).canComplete("alarm", "occurrence-1", "attempt-2", 21001))
  }
  @Test fun exerciseWindowAllows45SecondsButRejectsCompletionAtExpiry() {
    val exercise = window.copy(exercise = "squats", deadline = 46000)
    assertEquals(45000L, FaceWashWindow.duration("squats"))
    assertEquals(45000L, exercise.remaining(1000))
    assertTrue(exercise.canComplete("alarm", "occurrence-1", "attempt-1", 45999))
    assertFalse(exercise.canComplete("alarm", "occurrence-1", "attempt-1", 46000))
  }
  @Test fun silentWindowOverridesRampAndNormalRetryGain() {
    assertEquals(0.2f, AlarmGain.at(0, true, false), 0.0001f)
    assertEquals(0.6f, AlarmGain.at(15000, true, false), 0.0001f)
    assertEquals(1f, AlarmGain.at(30000, true, false), 0.0001f)
    assertEquals(1f, AlarmGain.at(60000, true, false), 0.0001f)
    assertEquals(0f, AlarmGain.at(15000, true, true), 0f)
    assertEquals(1f, AlarmGain.at(0, false, false), 0f)
    assertEquals(0.2f, AlarmGain.at(-100, true, false), 0.0001f)
  }
}
