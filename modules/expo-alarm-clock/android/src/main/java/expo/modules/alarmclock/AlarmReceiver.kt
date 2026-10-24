package expo.modules.alarmclock

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.util.Log

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("alarmId") ?: return
    val config = AlarmStore(context).get(id) ?: return
    if (config.triggerAt != intent.getLongExtra("triggerAt", -1)) return // Ignore a stale delivery after an edit.
    val service = Intent(context, AlarmPlaybackService::class.java).setAction(AlarmPlaybackService.RING).putExtra("alarmId", id)
    try {
      releaseHandoff()
      handoff = context.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SuperAlarm:handoff").apply { acquire(30000L) }
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(service) else context.startService(service)
    }
    catch (error: Exception) { releaseHandoff(); Log.e("SuperAlarm", "Alarm playback could not start", error); AlarmPlaybackService.showFailure(context, id, "Alarm playback could not start. Open the app to check permissions.") }
  }
  companion object {
    private var handoff: PowerManager.WakeLock? = null
    fun releaseHandoff() { handoff?.let { if (it.isHeld) it.release() }; handoff = null }
  }
}
