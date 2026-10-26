package expo.modules.alarmclock

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.VibrationAttributes
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log

class AlarmPlaybackService : Service() {
  private var player: MediaPlayer? = null
  private var vibrator: Vibrator? = null
  private var focus: AudioFocusRequest? = null
  private var playingId: String? = null
  private val gainHandler = Handler(Looper.getMainLooper())
  private val soundHandler = Handler(Looper.getMainLooper())
  private val testHandler = Handler(Looper.getMainLooper())
  private var playerGain = 1f
  private val restoreGain = Runnable { setPlayerGain(1f) }
  private lateinit var store: AlarmStore
  override fun onCreate() { super.onCreate(); store = AlarmStore(this); createChannel(this) }
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    AlarmTests(this).cleanup()
    val id = intent?.getStringExtra("alarmId")
    if (intent?.action == FACE_WASH_GAIN) {
      // A short renewable lease: a stalled or terminated JS process cannot leave audio quiet.
      if (id == playingId && store.active().firstOrNull() == id) {
        gainHandler.removeCallbacks(restoreGain)
        val quiet = intent.getBooleanExtra("quiet", false)
        setPlayerGain(if (quiet) 0.25f else 1f)
        if (quiet) gainHandler.postDelayed(restoreGain, 12000)
      }
      // If the service was recreated, fall through to normal audio restoration/stop logic.
      if (playingId != null) return START_STICKY
    }
    when (intent?.action) {
      RING -> synchronized(AlarmTests.lock) {
        val config = id?.let { store.get(it) }
        if (config?.isTest == true && store.active().any { store.ringing(it)?.isTest != true }) {
          // Real alarms/timers always take priority over a diagnostic occurrence.
          AlarmTests(this).stop(config.id)
        } else if (config != null) {
          if (!config.isTest) store.allRinging().filter { it.isTest }.forEach { AlarmTests(this).stop(it.id) }
          store.putRinging(config)
          store.setActive((store.active() + config.id).distinct())
          if (config.repeatDays.isNotEmpty()) {
            try { AlarmScheduler(this).schedule(config.copy(triggerAt = config.next(), snoozed = false)) }
            catch (error: Exception) { Log.e("SuperAlarm", "Next recurrence could not be scheduled", error) }
          }
          else { store.remove(config.id); if (!config.isTest) store.markConsumed(config.id) }
        }
      }
      STOP -> { if (id != null) { store.setActive(store.active().filter { it != id }); store.clearRinging(id) } }
      SNOOZE -> {
        val config = id?.let { store.ringing(it) }
        if (config != null && config.snoozeEnabled) {
          val minutes = intent.getIntExtra("minutes", config.snoozeMinutes)
          require(minutes in 1..60)
          AlarmScheduler(this).schedule(config.copy(triggerAt = System.currentTimeMillis() + minutes * 60000L, snoozed = true))
          store.acknowledge(listOf(config.id))
          store.setActive(store.active().filter { it != config.id }); store.clearRinging(config.id)
        }
      }
    }
    testHandler.removeCallbacksAndMessages(null)
    for (test in store.allRinging().filter { it.isTest }) {
      val testId = test.id
      testHandler.postDelayed({
        // The manager verifies the persisted test flag and removes only this ID.
        AlarmTests(this).stop(testId)
      }, (test.testExpiresAt - System.currentTimeMillis()).coerceAtLeast(0))
    }
    val active = store.active().firstOrNull()
    if (active == null) { releaseAudio(); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); changed(null); return START_NOT_STICKY }
    val config = store.ringing(active)
    if (config == null) { store.setActive(store.active().filter { it != active }); stopSelf(); return START_NOT_STICKY }
    val notification = notification(this, config.id, if (config.isTest) "Test alarm · ${config.label}" else config.label,
      if (config.isTest) "Diagnostic alarm. Open to complete the challenge or stop the test." else "Tap to scan your assigned QR or barcode, or open alarm controls.")
    if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NOTIFICATION_ID, notification)
    if (playingId != active) { releaseAudio(); playingId = active; play(config) }
    changed(active)
    return START_STICKY
  }
  private fun changed(id: String?) { sendBroadcast(Intent(CHANGED).setPackage(packageName).putExtra("alarmId", id)) }
  private fun play(config: AlarmConfig) {
    val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    val audioManager = getSystemService(AudioManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(attributes).setOnAudioFocusChangeListener { }.build()
      audioManager.requestAudioFocus(focus!!)
    }
    val sources = listOfNotNull(
      config.ringtoneUri?.let { Uri.parse(it) },
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
      Uri.parse("android.resource://$packageName/${R.raw.super_alarm_fallback}")
    ).distinct()
    startSound(config.id, sources, attributes)
    if (config.vibrate) {
      vibrator = if (Build.VERSION.SDK_INT >= 31) getSystemService(VibratorManager::class.java).defaultVibrator else getSystemService(Vibrator::class.java)
      if (Build.VERSION.SDK_INT >= 33) vibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 500, 400, 500, 1500), 0), VibrationAttributes.Builder().setUsage(VibrationAttributes.USAGE_ALARM).build())
      else if (Build.VERSION.SDK_INT >= 26) { @Suppress("DEPRECATION") vibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 500, 400, 500, 1500), 0), attributes) }
      else { @Suppress("DEPRECATION") vibrator?.vibrate(longArrayOf(0, 500, 400, 500, 1500), 0) }
    }
  }
  private fun startSound(id: String, sources: List<Uri>, attributes: AudioAttributes, index: Int = 0) {
    if (playingId != id) return
    if (index >= sources.size) {
      AlarmReceiver.releaseHandoff()
      showFailure(this, id, "Alarm audio could not start. Check your alarm volume and selected sound.")
      return
    }
    val candidate = try { MediaPlayer() }
    catch (error: Exception) {
      Log.e("SuperAlarm", "Audio player unavailable", error)
      AlarmReceiver.releaseHandoff()
      showFailure(this, id, "Alarm audio could not start. Check your phone's audio settings.")
      return
    }
    player = candidate
    val next = Runnable {
      if (player === candidate && playingId == id) {
        soundHandler.removeCallbacksAndMessages(null)
        player = null
        candidate.release()
        startSound(id, sources, attributes, index + 1)
      }
    }
    try {
      candidate.setAudioAttributes(attributes)
      candidate.setDataSource(this, sources[index])
      candidate.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
      candidate.isLooping = true
      candidate.setVolume(playerGain, playerGain)
      candidate.setOnPreparedListener {
        if (player === it && playingId == id) {
          soundHandler.removeCallbacks(next)
          try { it.start(); AlarmReceiver.releaseHandoff() }
          catch (error: Exception) { next.run() }
        }
      }
      candidate.setOnErrorListener { _, _, _ -> next.run(); true }
      // A broken provider must not leave an alarm preparing forever.
      soundHandler.postDelayed(next, 10000)
      candidate.prepareAsync()
    } catch (error: Exception) {
      Log.w("SuperAlarm", "Trying the next alarm sound", error)
      next.run()
    }
  }
  private fun releaseAudio() {
    soundHandler.removeCallbacksAndMessages(null)
    gainHandler.removeCallbacks(restoreGain)
    playerGain = 1f
    player?.release(); player = null; vibrator?.cancel(); vibrator = null; playingId = null
    if (Build.VERSION.SDK_INT >= 26) focus?.let { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
    focus = null
  }
  private fun setPlayerGain(gain: Float) {
    playerGain = gain
    try { player?.setVolume(gain, gain) }
    catch (error: IllegalStateException) { Log.w("SuperAlarm", "Could not adjust challenge sound", error) }
  }
  override fun onDestroy() { testHandler.removeCallbacksAndMessages(null); releaseAudio(); AlarmReceiver.releaseHandoff(); super.onDestroy() }
  companion object {
    const val RING = "expo.modules.alarmclock.RING"
    const val STOP = "expo.modules.alarmclock.STOP"
    const val SNOOZE = "expo.modules.alarmclock.SNOOZE"
    const val CHANGED = "expo.modules.alarmclock.CHANGED"
    const val FACE_WASH_GAIN = "expo.modules.alarmclock.FACE_WASH_GAIN"
    private const val CHANNEL = "super-alarm-ringing-v1"
    private const val NOTIFICATION_ID = 7100
    private fun createChannel(context: Context) {
      if (Build.VERSION.SDK_INT >= 26) context.getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, "Ringing alarms", NotificationManager.IMPORTANCE_HIGH).apply {
          description = "Alarm controls and timer completion"; setSound(null, null); enableVibration(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
    }
    private fun notification(context: Context, id: String, title: String, text: String): Notification {
      createChannel(context)
      val screen = AlarmScheduler(context).screen(id)
      val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else { @Suppress("DEPRECATION") Notification.Builder(context) }
      builder.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title).setContentText(text)
        .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true).setContentIntent(screen)
      if (Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()) builder.setFullScreenIntent(screen, true)
      if (Build.VERSION.SDK_INT < 26) { @Suppress("DEPRECATION") builder.setPriority(Notification.PRIORITY_MAX) }
      return builder.build()
    }
    fun showFailure(context: Context, id: String, message: String) {
      context.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification(context, id, "Super Alarm needs attention", message))
    }
  }
}
