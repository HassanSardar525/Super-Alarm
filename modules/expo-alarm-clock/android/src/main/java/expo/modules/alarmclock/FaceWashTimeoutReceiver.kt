package expo.modules.alarmclock

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class FaceWashTimeoutReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("alarmId") ?: return
    val occurrence = intent.getStringExtra("occurrenceId") ?: return
    val token = intent.getStringExtra("token") ?: return
    val attempts = FaceWashAttempts(context)
    synchronized(AlarmTests.lock) {
      val current = attempts.current() ?: return
      if (current.matches(id, occurrence, token) && attempts.expire()) attempts.notifyPlayback()
    }
  }
}
