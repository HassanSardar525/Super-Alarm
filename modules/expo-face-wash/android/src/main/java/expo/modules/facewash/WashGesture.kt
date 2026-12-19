package expo.modules.facewash

import kotlin.math.hypot

/** Pure gesture logic; no camera, Android or bridge dependencies. */
data class WashConfig(
  val requiredCycles: Int,
  val inferenceFps: Int,
  val touchThreshold: Double,
  val releaseThreshold: Double,
  val minNearFrames: Int,
  val cooldownMs: Long,
  val minConfidence: Double,
  val debug: Boolean = false,
  val exercise: Exercise? = null
) {
  init {
    require(requiredCycles in 1..10 && inferenceFps in 5..10)
    require(touchThreshold.isFinite() && touchThreshold in 0.1..0.8)
    require(releaseThreshold.isFinite() && releaseThreshold in 0.2..1.5 &&
      releaseThreshold + 1e-9 >= touchThreshold + 0.05)
    require(minNearFrames in 2..10 && cooldownMs in 200L..3000L && minConfidence in 0.5..1.0)
  }
  companion object {
    // TypeScript owns the tuning defaults. Every field is supplied at the bridge boundary.
    fun from(data: Map<String, Any?>) = WashConfig(
      (data["requiredCycles"] as Number).toInt(), (data["inferenceFps"] as Number).toInt(),
      (data["touchThreshold"] as Number).toDouble(), (data["releaseThreshold"] as Number).toDouble(),
      (data["minNearFrames"] as Number).toInt(), (data["cooldownMs"] as Number).toLong(),
      (data["minConfidence"] as Number).toDouble(), data["debug"] == true,
      (data["exercise"] as String?)?.let(Exercise::parse)
    )
  }
}

data class WashPoint(val x: Double, val y: Double, val confidence: Double)
data class WashObservation(
  val nose: WashPoint?, val leftEye: WashPoint?, val rightEye: WashPoint?,
  val leftShoulder: WashPoint?, val rightShoulder: WashPoint?,
  val leftWrist: WashPoint?, val rightWrist: WashPoint?
)
data class WashResult(
  val status: String, val cycles: Int, val faceVisible: Boolean,
  val shouldersVisible: Boolean, val wristVisible: Boolean, val message: String,
  val ratio: Double?, val state: String
)

class WashGesture(val config: WashConfig) {
  var cycles = 0; private set
  private var state = "UNARMED"
  private var nearFrames = 0
  private var wrist = -1
  private var lastCycle = -config.cooldownMs
  private var lastObservation = -1L

  private fun visible(p: WashPoint?) = p != null && p.confidence >= config.minConfidence &&
    p.x.isFinite() && p.y.isFinite() && p.x in 0.0..1.0 && p.y in 0.0..1.0
  private fun resetPartial() { state = "UNARMED"; nearFrames = 0; wrist = -1 }

  fun observe(p: WashObservation, now: Long): WashResult {
    // Missing frames must never join two unrelated movements into a cycle.
    if (lastObservation >= 0 && now - lastObservation > 1000) resetPartial()
    lastObservation = now
    val face = visible(p.nose) && visible(p.leftEye) && visible(p.rightEye)
    val shoulders = visible(p.leftShoulder) && visible(p.rightShoulder)
    val wrists = listOf(p.leftWrist, p.rightWrist)
    val hands = wrists.any { visible(it) }
    fun result(status: String, message: String, ratio: Double? = null) = WashResult(
      status, cycles, face, shoulders, hands, message, ratio, state
    )
    if (cycles >= config.requiredCycles) return result("success", "Face washing motion detected")
    if (!face || !shoulders || !hands) {
      resetPartial()
      return result("no_pose", when {
        !face -> "Position your face in the frame in good lighting"
        !shoulders -> "Keep both shoulders visible"
        else -> "Show at least one hand"
      })
    }
    // Convert normalized points to square pixel coordinates before constructing them.
    val width = hypot(p.leftShoulder!!.x - p.rightShoulder!!.x, p.leftShoulder.y - p.rightShoulder.y)
    if (width < 0.08 || width > 0.85) {
      resetPartial()
      return result("no_pose", if (width > 0.85) "Move a little farther from the camera" else "Face the camera with your shoulders visible")
    }
    val fx = (p.nose!!.x + p.leftEye!!.x + p.rightEye!!.x) / 3
    val fy = (p.nose.y + p.leftEye.y + p.rightEye.y) / 3
    fun ratio(index: Int): Double {
      val hand = wrists[index]
      return if (visible(hand)) hypot(hand!!.x - fx, hand.y - fy) / width else Double.POSITIVE_INFINITY
    }
    if (wrist == -1) wrist = if (ratio(0) <= ratio(1)) 0 else 1
    if (!visible(wrists[wrist])) {
      resetPartial()
      return result("no_pose", "Keep the same hand visible throughout each motion")
    }
    val distance = ratio(wrist)
    when (state) {
      "UNARMED" -> if (distance >= config.releaseThreshold) state = "FAR"
      "FAR" -> {
        if (distance <= config.touchThreshold) {
          nearFrames++
          if (nearFrames >= config.minNearFrames) state = "NEAR"
        } else nearFrames = 0
      }
      "NEAR" -> if (distance >= config.releaseThreshold) {
        if (now - lastCycle >= config.cooldownMs) {
          cycles++
          lastCycle = now
          resetPartial()
          return result(if (cycles >= config.requiredCycles) "success" else "motion_detected", "Motion detected ✓", distance)
        }
        resetPartial()
      }
    }
    return result(if (state == "NEAR") "hand_near" else "ready", when (state) {
      "NEAR" -> "Good — move your hand away"
      "UNARMED" -> "Move your hand away from your face to begin"
      else -> "Bring your hand closer to your face"
    }, distance)
  }
}
