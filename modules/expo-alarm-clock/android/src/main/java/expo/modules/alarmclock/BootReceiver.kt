package expo.modules.alarmclock

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      if (intent.action == Intent.ACTION_BOOT_COMPLETED) { // Never start playback from boot; restore future alarms only.
        val store = AlarmStore(context)
        store.active().forEach { store.clearRinging(it) }; store.setActive(emptyList())
      }
      AlarmScheduler(context).restore(intent.action == Intent.ACTION_TIME_CHANGED || intent.action == Intent.ACTION_TIMEZONE_CHANGED)
    } catch (error: Exception) { Log.e("SuperAlarm", "Alarm restoration failed", error); AlarmPlaybackService.showFailure(context, "restore", "Alarm schedules could not be restored. Open the app to check precise alarm access.") }
  }
}
