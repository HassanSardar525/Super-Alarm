package expo.modules.facewash

import org.junit.Assert.*
import org.junit.Test

class WashGestureTest {
  private val config = WashConfig(3, 10, 0.42, 0.65, 2, 600, 0.65)
  private fun pose(y: Double = 0.7, confidence: Double = 0.95) = WashObservation(
    WashPoint(0.5, 0.2, 0.95), WashPoint(0.48, 0.18, 0.95), WashPoint(0.52, 0.18, 0.95),
    WashPoint(0.3, 0.5, 0.95), WashPoint(0.7, 0.5, 0.95), WashPoint(0.5, y, confidence), null)
  private fun cycle(gesture: WashGesture, start: Long): WashResult {
    gesture.observe(pose(), start)
    gesture.observe(pose(0.25), start + 125)
    gesture.observe(pose(0.25), start + 250)
    return gesture.observe(pose(), start + 375)
  }
  @Test fun threeCyclesSucceedOnce() {
    val gesture = WashGesture(config)
    assertEquals("motion_detected", cycle(gesture, 0).status)
    assertEquals("motion_detected", cycle(gesture, 1000).status)
    assertEquals("success", cycle(gesture, 2000).status)
    cycle(gesture, 3000)
    assertEquals(3, gesture.cycles)
  }
  @Test fun standingStillDoesNotCount() {
    val gesture = WashGesture(config)
    repeat(100) { gesture.observe(pose(), it * 125L) }
    assertEquals(0, gesture.cycles)
  }
  @Test fun startingAndHoldingNearNeverCounts() {
    val gesture = WashGesture(config)
    repeat(50) { gesture.observe(pose(0.25), it * 125L) }
    gesture.observe(pose(), 6300)
    assertEquals(0, gesture.cycles)
  }
  @Test fun holdingNearAfterApproachDoesNotRepeatedlyCount() {
    val gesture = WashGesture(config)
    gesture.observe(pose(), 0)
    repeat(50) { gesture.observe(pose(0.25), (it + 1) * 125L) }
    assertEquals(0, gesture.cycles)
    gesture.observe(pose(), 6400)
    assertEquals(1, gesture.cycles)
    repeat(10) { gesture.observe(pose(), 6500 + it * 125L) }
    assertEquals(1, gesture.cycles)
  }
  @Test fun briefNearFrameDoesNotCount() {
    val gesture = WashGesture(config)
    gesture.observe(pose(), 0)
    gesture.observe(pose(0.25), 125)
    gesture.observe(pose(), 250)
    assertEquals(0, gesture.cycles)
  }
  @Test fun randomFarMovementDoesNotCount() {
    val gesture = WashGesture(config)
    repeat(30) { gesture.observe(pose(0.65 + (it % 2) * 0.1), it * 125L) }
    assertEquals(0, gesture.cycles)
  }
  @Test fun thresholdBandDoesNotRelease() {
    val gesture = WashGesture(config)
    gesture.observe(pose(), 0)
    gesture.observe(pose(0.25), 125)
    gesture.observe(pose(0.25), 250)
    repeat(20) { gesture.observe(pose(0.4), 375 + it * 125L) }
    assertEquals(0, gesture.cycles)
  }
  @Test fun lowConfidenceOrMissingLandmarkResetsPartialMotion() {
    for (bad in listOf(pose(0.25, 0.1), pose().copy(nose = null), pose().copy(rightShoulder = null))) {
      val gesture = WashGesture(config)
      gesture.observe(pose(), 0)
      gesture.observe(pose(0.25), 125)
      gesture.observe(pose(0.25), 250)
      gesture.observe(bad, 375)
      gesture.observe(pose(), 500)
      assertEquals(0, gesture.cycles)
    }
  }
  @Test fun missingTrackedHandCannotBeReplacedByOtherHandToCompleteCycle() {
    val gesture = WashGesture(config)
    gesture.observe(pose(), 0)
    gesture.observe(pose(0.25), 125)
    gesture.observe(pose(0.25), 250)
    gesture.observe(pose().copy(leftWrist = null, rightWrist = WashPoint(0.5, 0.7, 0.95)), 375)
    assertEquals(0, gesture.cycles)
  }
  @Test fun frameGapResetsPartialCycle() {
    val gesture = WashGesture(config)
    gesture.observe(pose(), 0)
    gesture.observe(pose(0.25), 125)
    gesture.observe(pose(0.25), 250)
    gesture.observe(pose(), 2000)
    assertEquals(0, gesture.cycles)
  }
  @Test fun cooldownBlocksFastRepeatedMotion() {
    val gesture = WashGesture(config)
    cycle(gesture, 0)
    cycle(gesture, 400)
    assertEquals(1, gesture.cycles)
  }
  @Test fun overlappingThresholdsRejected() {
    assertThrows(IllegalArgumentException::class.java) { config.copy(touchThreshold = 0.75, releaseThreshold = 0.65) }
  }
}
