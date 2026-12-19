package expo.modules.facewash

import org.junit.Assert.assertEquals
import org.junit.Test

class ExerciseGestureTest {
  private val config = WashConfig(2, 10, .42, .65, 2, 600, .65)
  private fun point(x: Double, y: Double) = WashPoint(x, y, .99)

  @Test fun countsOnlyCompleteStableCyclesAndLosesPartialProgress() {
    val gesture = ExerciseGesture(Exercise.ARM_RAISES, config)
    var time = 0L
    fun hold(pose: ExercisePose, frames: Int = 2) = repeat(frames) {
      gesture.observe(pose, time)
      time += 100
    }
    hold(ExercisePose.ACTIVE)
    hold(ExercisePose.REST)
    hold(ExercisePose.ACTIVE, 1)
    hold(ExercisePose.REST)
    assertEquals(0, gesture.cycles)
    hold(ExercisePose.ACTIVE, 5)
    hold(ExercisePose.MISSING, 1)
    hold(ExercisePose.REST)
    assertEquals(0, gesture.cycles)
    hold(ExercisePose.ACTIVE, 5)
    hold(ExercisePose.REST, 5)
    assertEquals(1, gesture.cycles)
    hold(ExercisePose.ACTIVE)
    time += 1100
    hold(ExercisePose.REST)
    assertEquals(1, gesture.cycles)
  }

  @Test fun armsAndJacksRequireBothHandsAndJacksRequireFeetApart() {
    val head = point(.5, .2)
    val left = ExerciseSide(point(.4, .3), point(.4, .1), null, null, point(.44, .9))
    val right = ExerciseSide(point(.6, .3), point(.6, .1), null, null, point(.56, .9))
    val arms = ExerciseGesture(Exercise.ARM_RAISES, config)
    val jacks = ExerciseGesture(Exercise.JUMPING_JACKS, config)
    assertEquals(ExercisePose.ACTIVE, arms.classify(head, left, right))
    assertEquals(ExercisePose.BETWEEN, arms.classify(head, left, right.copy(wrist = point(.6, .45))))
    assertEquals(ExercisePose.BETWEEN, jacks.classify(head, left, right))
    assertEquals(ExercisePose.ACTIVE, jacks.classify(head, left.copy(ankle = point(.3, .9)), right.copy(ankle = point(.7, .9))))
    assertEquals(ExercisePose.MISSING, jacks.classify(head, left, right.copy(ankle = null)))
  }

  @Test fun squatRequiresBendAndKeepsSameSideThroughEachRep() {
    val squat = ExerciseGesture(Exercise.SQUATS, config)
    val stand = ExerciseSide(point(.4, .25), null, point(.4, .48), point(.4, .68), point(.4, .88))
    val down = stand.copy(shoulder = point(.36, .4), hip = point(.32, .62), knee = point(.52, .68))
    val hidden = stand.copy(hip = null)
    assertEquals(ExercisePose.REST, squat.classify(null, stand, hidden))
    assertEquals(ExercisePose.ACTIVE, squat.classify(null, down, hidden))
    assertEquals(ExercisePose.MISSING, squat.classify(null, hidden, stand))
    assertEquals(ExercisePose.REST, squat.classify(null, hidden, stand))
  }
}
