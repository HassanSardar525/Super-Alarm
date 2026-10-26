package expo.modules.alarmclock

import android.content.Context

/** Test occurrences have their own persisted identity; never cancel a source alarm. */
class AlarmTests(private val context: Context) {
  private val store = AlarmStore(context)
  private fun all() = (store.all() + store.allRinging()).filter { it.isTest }.distinctBy { it.id }
  fun current(): AlarmConfig? = synchronized(lock) { cleanup(); all().firstOrNull() }
  fun start(config: AlarmConfig) = synchronized(lock) {
    cleanup()
    require(config.isTest && config.id.startsWith("test:")) { "Invalid test occurrence" }
    require(config.triggerAt > System.currentTimeMillis() && config.testExpiresAt > System.currentTimeMillis()) { "Test countdown has expired. Try again." }
    check(store.active().isEmpty()) { "Dismiss the ringing alarm or timer before testing." }
    check(all().isEmpty()) { "An alarm test is already pending or running." }
    check(AlarmReadiness(context).notificationsAllowed() && AlarmReadiness(context).channelAllowed()) { "Allow alarm notifications before testing." }
    AlarmScheduler(context).schedule(config)
  }
  fun stop(id: String): Boolean = synchronized(lock) {
    val config = all().firstOrNull { it.id == id } ?: return@synchronized false
    check(config.isTest && config.id.startsWith("test:")) { "Only a test occurrence can be stopped here." }
    AlarmScheduler(context).cancel(id)
    store.clearRinging(id)
    FaceWashAttempts(context).current()
    store.acknowledge(listOf(id))
    true
  }
  fun cleanup(discardAll: Boolean = false) = synchronized(lock) {
    all().filter { discardAll || it.testExpiresAt <= System.currentTimeMillis() }.forEach { stop(it.id) }
  }
  companion object { val lock = Any() }
}
