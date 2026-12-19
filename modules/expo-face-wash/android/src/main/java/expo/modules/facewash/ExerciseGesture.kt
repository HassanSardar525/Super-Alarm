package expo.modules.facewash

import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.hypot

enum class Exercise(val id: String) {
  ARM_RAISES("arm_raises"), SQUATS("squats"), JUMPING_JACKS("jumping_jacks");

  companion object {
    fun parse(id: String) = values().first { it.id == id }
  }
}

data class ExerciseSide(
  val shoulder: WashPoint?, val wrist: WashPoint?,
  val hip: WashPoint?, val knee: WashPoint?, val ankle: WashPoint?
)
enum class ExercisePose { REST, ACTIVE, BETWEEN, MISSING }

class ExerciseGesture(private val exercise: Exercise, private val config: WashConfig) {
  var cycles = 0; private set
  private var phase = ExercisePose.MISSING
  private var candidate = ExercisePose.MISSING
  private var frames = 0
  private var lastFrame: Long? = null
  private var lastRep: Long? = null

  // Both ends of a repetition must be stable. Starting in the active pose never counts.
  fun observe(pose: ExercisePose, now: Long) {
    if (cycles >= config.requiredCycles) return
    if (pose == ExercisePose.MISSING || lastFrame?.let { now - it > 1000 } == true) {
      phase = ExercisePose.MISSING
      candidate = ExercisePose.MISSING
      frames = 0
    }
    lastFrame = now
    if (candidate != pose) {
      candidate = pose
      frames = 0
    }
    if (++frames != 2) return
    if (pose == ExercisePose.REST) {
      if (phase == ExercisePose.ACTIVE && lastRep?.let { now - it >= 350 } != false) {
        cycles++
        lastRep = now
      }
      phase = ExercisePose.REST
    } else if (pose == ExercisePose.ACTIVE && phase == ExercisePose.REST) {
      phase = ExercisePose.ACTIVE
    }
  }

  private fun visible(point: WashPoint?) = point?.takeIf {
    it.confidence >= config.minConfidence && it.x in 0.0..1.0 && it.y in 0.0..1.0
  }

  // A side-on squat may hide one leg. Keep the same visible side for the whole rep.
  private var squatSide: Int? = null

  fun classify(nose: WashPoint?, left: ExerciseSide, right: ExerciseSide): ExercisePose {
    if (exercise == Exercise.SQUATS) {
      val poses = listOf(squat(left), squat(right))
      val side = squatSide ?: poses.indexOf(ExercisePose.REST).takeIf { it >= 0 }
      val pose = side?.let { poses[it] } ?: if (poses.all { it == ExercisePose.MISSING })
        ExercisePose.MISSING else ExercisePose.BETWEEN
      squatSide = side?.takeUnless { pose == ExercisePose.MISSING }
      return pose
    }
    val head = visible(nose) ?: return ExercisePose.MISSING
    val ls = visible(left.shoulder) ?: return ExercisePose.MISSING
    val rs = visible(right.shoulder) ?: return ExercisePose.MISSING
    val lw = visible(left.wrist) ?: return ExercisePose.MISSING
    val rw = visible(right.wrist) ?: return ExercisePose.MISSING
    val width = hypot(ls.x - rs.x, ls.y - rs.y)
    // Full-body framing for jacks naturally produces smaller shoulders in the image.
    if (width !in 0.06..0.65) return ExercisePose.MISSING
    val down = lw.y > ls.y + width * 0.25 && rw.y > rs.y + width * 0.25
    val up = lw.y < head.y - width * 0.12 && rw.y < head.y - width * 0.12
    if (exercise == Exercise.ARM_RAISES) return ends(down, up)
    val la = visible(left.ankle) ?: return ExercisePose.MISSING
    val ra = visible(right.ankle) ?: return ExercisePose.MISSING
    val feet = abs(la.x - ra.x) / width
    return ends(down && feet <= 0.8, up && feet >= 1.45)
  }

  private fun squat(side: ExerciseSide): ExercisePose {
    val shoulder = visible(side.shoulder) ?: return ExercisePose.MISSING
    val hip = visible(side.hip) ?: return ExercisePose.MISSING
    val knee = visible(side.knee) ?: return ExercisePose.MISSING
    val ankle = visible(side.ankle) ?: return ExercisePose.MISSING
    val thighX = hip.x - knee.x
    val thighY = hip.y - knee.y
    val shinX = ankle.x - knee.x
    val shinY = ankle.y - knee.y
    val thigh = hypot(thighX, thighY)
    val shin = hypot(shinX, shinY)
    if (thigh < 0.045 || shin < 0.045 || shoulder.y >= hip.y) return ExercisePose.MISSING
    val cos = (thighX * shinX + thighY * shinY) / (thigh * shin)
    val angle = Math.toDegrees(acos(cos.coerceIn(-1.0, 1.0)))
    return ends(angle >= 155 && knee.y - hip.y >= thigh * 0.75,
      angle <= 115 && knee.y - hip.y <= thigh * 0.65)
  }

  private fun ends(rest: Boolean, active: Boolean) = when {
    rest -> ExercisePose.REST
    active -> ExercisePose.ACTIVE
    else -> ExercisePose.BETWEEN
  }

  fun result(pose: ExercisePose): WashResult {
    val complete = cycles >= config.requiredCycles
    val visible = pose != ExercisePose.MISSING
    val status = when {
      complete -> "success"
      visible -> "tracking"
      else -> "no_pose"
    }
    val message = when {
      complete -> "Required repetitions detected"
      !visible && exercise == Exercise.ARM_RAISES -> "Keep your head, shoulders and both hands in view"
      !visible -> "Move back until the required joints and feet are visible"
      phase == ExercisePose.ACTIVE -> "Return to the starting position"
      phase != ExercisePose.REST -> "Show the starting position"
      exercise == Exercise.ARM_RAISES -> "Raise both hands overhead"
      exercise == Exercise.SQUATS -> "Bend your knees and lower your hips"
      else -> "Open your feet and raise both hands"
    }
    return WashResult(status, cycles, visible, visible, visible, message, null, phase.name)
  }
}
