package expo.modules.alarmclock

import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

data class AlarmConfig(
  val id: String, val triggerAt: Long, val hour: Int, val minute: Int, val label: String,
  val repeatDays: List<Int>, val vibrate: Boolean, val snoozeEnabled: Boolean,
  val snoozeMinutes: Int, val kind: String, val revision: Long, val snoozed: Boolean = false,
  val ringtoneUri: String? = null, val isTest: Boolean = false, val testExpiresAt: Long = 0,
  val gradualVolume: Boolean = false, val faceWashEnabled: Boolean = false,
  val occurrenceId: String = "", val exercise: String? = null,
  val qrRequired: Boolean = faceWashEnabled, val emergencyDismissEnabled: Boolean = true
) {
  fun json(): JSONObject = JSONObject().put("id", id).put("triggerAt", triggerAt).put("hour", hour)
    .put("minute", minute).put("label", label).put("repeatDays", JSONArray(repeatDays))
    .put("vibrate", vibrate).put("snoozeEnabled", snoozeEnabled).put("snoozeMinutes", snoozeMinutes)
    .put("kind", kind).put("revision", revision).put("snoozed", snoozed)
    .put("ringtoneUri", ringtoneUri ?: JSONObject.NULL)
    .put("isTest", isTest).put("testExpiresAt", testExpiresAt)
    .put("gradualVolume", gradualVolume).put("faceWashEnabled", faceWashEnabled)
    .put("qrRequired", qrRequired).put("emergencyDismissEnabled", emergencyDismissEnabled)
    .put("occurrenceId", occurrenceId).put("exercise", exercise ?: JSONObject.NULL)

  fun next(now: Long = System.currentTimeMillis()): Long {
    for (offset in 0..7) {
      val date = Calendar.getInstance().apply {
        timeInMillis = now; add(Calendar.DAY_OF_YEAR, offset)
        set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
      }
      val day = date.get(Calendar.DAY_OF_WEEK) - 1
      if (date.timeInMillis > now && (repeatDays.isEmpty() || day in repeatDays)) return date.timeInMillis
    }
    error("Unable to calculate alarm occurrence")
  }

  companion object {
    fun fromJson(data: JSONObject): AlarmConfig {
      val days = data.getJSONArray("repeatDays")
      val config = AlarmConfig(data.getString("id"), data.getLong("triggerAt"), data.getInt("hour"),
        data.getInt("minute"), data.getString("label"), (0 until days.length()).map { days.getInt(it) },
        data.getBoolean("vibrate"), data.getBoolean("snoozeEnabled"), data.getInt("snoozeMinutes"),
        data.getString("kind"), data.getLong("revision"), data.optBoolean("snoozed", false),
        if (data.isNull("ringtoneUri")) null else data.optString("ringtoneUri").takeIf { it.isNotBlank() },
        data.optBoolean("isTest", false), data.optLong("testExpiresAt", 0),
        data.optBoolean("gradualVolume", false), data.optBoolean("faceWashEnabled", false),
        data.optString("occurrenceId", ""),
        if (data.isNull("exercise")) null else data.getString("exercise"),
        data.optBoolean("qrRequired", data.optBoolean("faceWashEnabled")),
        data.optBoolean("emergencyDismissEnabled", true))
      require(config.exercise == null || (config.faceWashEnabled && config.kind == "alarm" &&
        config.exercise in listOf("arm_raises", "squats", "jumping_jacks"))) { "Invalid wake-up challenge" }
      require(config.id.isNotBlank() && config.id.length <= 200) { "Invalid alarm ID" }
      require(config.hour in 0..23 && config.minute in 0..59) { "Invalid alarm time" }
      require(config.repeatDays.all { it in 0..6 }) { "Invalid repeat day" }
      require(config.snoozeMinutes in 1..60) { "Invalid snooze duration" }
      require(config.kind == "alarm" || config.kind == "timer") { "Invalid alarm kind" }
      require(config.triggerAt > 0) { "Invalid trigger timestamp" }
      if (config.isTest) {
        require(config.id.startsWith("test:") && config.kind == "alarm" && config.repeatDays.isEmpty() && !config.snoozeEnabled && !config.snoozed) { "Invalid test alarm" }
        require(config.testExpiresAt == config.triggerAt + 120000L) { "Invalid test expiry" }
      }
      return config
    }
  }
}
