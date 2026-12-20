package expo.modules.alarmclock

import org.junit.Assert.*
import org.junit.Test

class DismissalPolicyTest {
  @Test fun strictAlarmCannotBeStoppedByNormalOrEmergencyDismissal() {
    assertFalse(allowsDismissal("normal", true, false, false, false))
    assertFalse(allowsDismissal("emergency", true, true, false, false))
    assertFalse(allowsDismissal("qr", true, true, true, true))
    assertTrue(allowsDismissal("qr", true, false, false, false))
    assertTrue(allowsDismissal("emergency", true, true, false, true))
    assertTrue(allowsDismissal("emergency", true, true, true, false))
  }

  @Test fun recoveryRequiresTwoDistinctFailuresFromTheSameOccurrence() {
    val first = addRecoveryFailure(null, "one", emptySet(), "scan:first")
    assertFalse(recoveryUnlocked(first))
    val duplicate = addRecoveryFailure("one", "one", first, "scan:first")
    assertFalse(recoveryUnlocked(duplicate))
    val second = addRecoveryFailure("one", "one", duplicate, "wash:second")
    assertTrue(recoveryUnlocked(second))
    assertEquals(setOf("scan:third"), addRecoveryFailure("one", "two", second, "scan:third"))
  }
}
