package expo.modules.alarmclock

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class AlarmStore(context: Context) {
  private val preferences = context.getSharedPreferences("super_alarm_native", Context.MODE_PRIVATE)
  fun all(): List<AlarmConfig> = preferences.all.filterKeys { it.startsWith("alarm:") }.values.map { AlarmConfig.fromJson(JSONObject(it as String)) }
  fun get(id: String): AlarmConfig? = preferences.getString("alarm:$id", null)?.let { AlarmConfig.fromJson(JSONObject(it)) }
  fun put(config: AlarmConfig) { check(preferences.edit().putString("alarm:${config.id}", config.json().toString()).commit()) { "Unable to persist alarm schedule" } }
  fun remove(id: String) { check(preferences.edit().remove("alarm:$id").commit()) { "Unable to remove alarm schedule" } }
  fun active(): List<String> { val array = JSONArray(preferences.getString("active", "[]")); return (0 until array.length()).map { array.getString(it) } }
  fun setActive(ids: List<String>) { preferences.edit().putString("active", JSONArray(ids).toString()).commit() }
  fun consumed(): Set<String> = preferences.getStringSet("consumed", emptySet())!!.toSet()
  fun markConsumed(id: String) { preferences.edit().putStringSet("consumed", consumed() + id).commit() }
  fun acknowledge(ids: List<String>) { preferences.edit().putStringSet("consumed", consumed() - ids.toSet()).commit() }
  fun putRinging(config: AlarmConfig) { preferences.edit().putString("ringing:${config.id}", config.json().toString()).commit() }
  fun ringing(id: String): AlarmConfig? = preferences.getString("ringing:$id", null)?.let { AlarmConfig.fromJson(JSONObject(it)) }
  fun clearRinging(id: String) { preferences.edit().remove("ringing:$id").commit() }
  fun allRinging(): List<AlarmConfig> = preferences.all.filterKeys { it.startsWith("ringing:") }.values.map { AlarmConfig.fromJson(JSONObject(it as String)) }
}
