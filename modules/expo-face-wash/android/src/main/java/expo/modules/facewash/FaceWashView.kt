package expo.modules.facewash

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import androidx.camera.core.CameraState
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.pose.Pose
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.PoseDetector
import com.google.mlkit.vision.pose.PoseLandmark
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.max

class FaceWashView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true
  private val onStatus by EventDispatcher<Map<String, Any?>>()
  private val main = Handler(Looper.getMainLooper())
  private val preview = PreviewView(context).also {
    it.implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    it.scaleType = PreviewView.ScaleType.FILL_CENTER
    addView(it, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }
  private var config: WashConfig? = null
  private var gesture: WashGesture? = null
  private var exerciseGesture: ExerciseGesture? = null
  private var provider: ProcessCameraProvider? = null
  private var cameraPreview: Preview? = null
  private var analysis: ImageAnalysis? = null
  private var detector: PoseDetector? = null
  private var executor: ExecutorService? = null
  private var cameraState: LiveData<CameraState>? = null
  private var cameraObserver: Observer<CameraState>? = null
  @Volatile private var running = false
  private var terminal = false
  @Volatile private var generation = 0
  private var startedAt = 0L
  private var lastUsable = 0L
  @Volatile private var lastFrame = 0L
  private var lastInference = 0L
  private var results = 0
  private var firstResult = false
  private val watchdog = object : Runnable {
    override fun run() {
      if (!running) return
      val now = SystemClock.elapsedRealtime()
      when {
        !firstResult && now - startedAt > 12000 -> fail("Camera or detection startup timed out")
        firstResult && now - lastFrame > 8000 -> fail("Camera stopped responding")
        firstResult && now - lastUsable > 20000 -> fail("Keep the required body parts in view. Check the lighting and phone position.", technical = false)
      }
      if (running) main.postDelayed(this, 1000)
    }
  }

  fun configure(data: Map<String, Any?>) {
    if (running || terminal) return
    try { config = WashConfig.from(data) }
    catch (e: Exception) { fail("Detection settings are unavailable", e, technical = false) }
  }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); startIfReady() }
  override fun onDetachedFromWindow() { stop(); super.onDetachedFromWindow() }

  fun startIfReady() {
    val settings = config ?: return
    if (!isAttachedToWindow || running || terminal) return
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
      fail("Camera access is required. Open Settings to allow camera access.", technical = false); return
    }
    val owner = appContext.currentActivity as? LifecycleOwner
    if (owner == null) { fail("Camera screen is unavailable"); return }
    running = true
    val session = ++generation
    startedAt = SystemClock.elapsedRealtime()
    lastUsable = startedAt
    lastFrame = startedAt
    preview.scaleType = if (settings.exercise == null) PreviewView.ScaleType.FILL_CENTER
      else PreviewView.ScaleType.FIT_CENTER
    gesture = if (settings.exercise == null) WashGesture(settings) else null
    exerciseGesture = settings.exercise?.let { ExerciseGesture(it, settings) }
    emit("initializing", "Preparing camera…")
    main.postDelayed(watchdog, 1000)
    try {
      detector = PoseDetection.getClient(PoseDetectorOptions.Builder()
        .setDetectorMode(PoseDetectorOptions.STREAM_MODE).build())
      executor = Executors.newSingleThreadExecutor()
      val future = ProcessCameraProvider.getInstance(context)
      future.addListener({
        if (!running || generation != session) return@addListener
        try {
          val cameras = future.get()
          provider = cameras
          val selector = if (cameras.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA))
            CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
          fun resolution(size: Size) = ResolutionSelector.Builder().setResolutionStrategy(
            ResolutionStrategy(size, ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)).build()
          val rotation = display?.rotation ?: android.view.Surface.ROTATION_0
          cameraPreview = Preview.Builder().setTargetRotation(rotation)
            .setResolutionSelector(resolution(Size(640, 480))).build()
            .also { it.setSurfaceProvider(preview.surfaceProvider) }
          analysis = ImageAnalysis.Builder().setTargetRotation(rotation)
            .setResolutionSelector(resolution(Size(480, 360)))
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            .also { it.setAnalyzer(executor!!) { frame -> analyze(frame, session, settings) } }
          val camera = cameras.bindToLifecycle(owner, selector, cameraPreview!!, analysis!!)
          val observer = Observer<CameraState> { state ->
            if (running && generation == session && state.error != null) fail("Camera is unavailable. Close other camera apps and try again.")
          }
          cameraState = camera.cameraInfo.cameraState
          cameraObserver = observer
          cameraState!!.observe(owner, observer)
        } catch (e: Exception) { fail("Camera is unavailable. Close other camera apps and try again.", e) }
      }, ContextCompat.getMainExecutor(context))
    } catch (e: Exception) { fail("Face Wash Detection could not start", e) }
  }

  @androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
  private fun analyze(frame: ImageProxy, session: Int, settings: WashConfig) {
    val now = SystemClock.elapsedRealtime()
    lastFrame = now
    if (!running || generation != session || now - lastInference < 1000L / settings.inferenceFps) {
      frame.close(); return
    }
    lastInference = now
    val image = frame.image
    val model = detector
    if (image == null || model == null) { frame.close(); return }
    try {
      val rotation = frame.imageInfo.rotationDegrees
      val width = if (rotation == 90 || rotation == 270) frame.height else frame.width
      val height = if (rotation == 90 || rotation == 270) frame.width else frame.height
      model.process(InputImage.fromMediaImage(image, rotation))
        .addOnSuccessListener { pose ->
          if (running && generation == session) {
            try { handlePose(pose, width, height, now, settings) }
            catch (e: Exception) { fail("Face Wash Detection was interrupted", e) }
          }
        }
        .addOnFailureListener { e -> if (running && generation == session) fail("Face Wash Detection is unavailable", e) }
        .addOnCompleteListener { frame.close() }
    } catch (e: Exception) {
      frame.close()
      main.post { if (running && generation == session) fail("Face Wash Detection is unavailable", e) }
    }
  }

  private fun handlePose(pose: Pose, width: Int, height: Int, now: Long, settings: WashConfig) {
    firstResult = true
    results++
    val scale = max(width, height).toDouble()
    fun point(type: Int): WashPoint? = pose.getPoseLandmark(type)?.let {
      val p = it.position
      val inside = p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height
      // Equal x/y scale preserves Euclidean distances in non-square camera frames.
      WashPoint(p.x / scale, p.y / scale, if (inside) it.inFrameLikelihood.toDouble() else 0.0)
    }
    val observation = WashObservation(point(PoseLandmark.NOSE), point(PoseLandmark.LEFT_EYE),
      point(PoseLandmark.RIGHT_EYE), point(PoseLandmark.LEFT_SHOULDER), point(PoseLandmark.RIGHT_SHOULDER),
      point(PoseLandmark.LEFT_WRIST), point(PoseLandmark.RIGHT_WRIST))
    val result = exerciseGesture?.let { movement ->
      val left = ExerciseSide(observation.leftShoulder, observation.leftWrist,
        point(PoseLandmark.LEFT_HIP), point(PoseLandmark.LEFT_KNEE), point(PoseLandmark.LEFT_ANKLE))
      val right = ExerciseSide(observation.rightShoulder, observation.rightWrist,
        point(PoseLandmark.RIGHT_HIP), point(PoseLandmark.RIGHT_KNEE), point(PoseLandmark.RIGHT_ANKLE))
      val phase = movement.classify(observation.nose, left, right)
      movement.observe(phase, now)
      movement.result(phase)
    } ?: checkNotNull(gesture).observe(observation, now)
    if (result.status != "no_pose") lastUsable = SystemClock.elapsedRealtime()
    val event = mutableMapOf<String, Any?>(
      "status" to result.status, "cycles" to result.cycles, "requiredCycles" to settings.requiredCycles,
      "faceVisible" to result.faceVisible, "shouldersVisible" to result.shouldersVisible,
      "wristVisible" to result.wristVisible, "message" to result.message)
    if (settings.debug && (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
      event["debug"] = mapOf("fps" to results * 1000.0 / max(1L, SystemClock.elapsedRealtime() - startedAt),
        "faceConfidence" to minOf(observation.nose?.confidence ?: 0.0,
          observation.leftEye?.confidence ?: 0.0, observation.rightEye?.confidence ?: 0.0),
        "leftWristConfidence" to (observation.leftWrist?.confidence ?: 0),
        "rightWristConfidence" to (observation.rightWrist?.confidence ?: 0),
        "ratio" to result.ratio, "state" to result.state)
    }
    if (result.status == "success") stop()
    onStatus(event)
  }

  private fun emit(status: String, message: String, technical: Boolean = false) {
    onStatus(mapOf("status" to status, "cycles" to (exerciseGesture?.cycles ?: gesture?.cycles ?: 0),
      "requiredCycles" to (config?.requiredCycles ?: 3), "faceVisible" to false,
      "shouldersVisible" to false, "wristVisible" to false, "message" to message, "technicalFailure" to technical))
  }
  private fun fail(message: String, error: Exception? = null, technical: Boolean = true) {
    if (terminal) return
    if (error != null) Log.e("FaceWash", message, error)
    emit("error", message, technical)
    stop()
  }
  fun stop() {
    terminal = true
    running = false
    generation++
    main.removeCallbacks(watchdog)
    cameraObserver?.let { cameraState?.removeObserver(it) }
    cameraObserver = null
    cameraState = null
    runCatching { analysis?.clearAnalyzer() }.onFailure { Log.w("FaceWash", "Analyzer cleanup failed", it) }
    // Unbind only our use cases; never touch the QR scanner's camera ownership.
    val cases = listOfNotNull(cameraPreview, analysis).toTypedArray()
    runCatching { if (cases.isNotEmpty()) provider?.unbind(*cases) }
      .onFailure { Log.w("FaceWash", "Camera cleanup failed", it) }
    cameraPreview = null
    analysis = null
    runCatching { detector?.close() }.onFailure { Log.w("FaceWash", "Detector cleanup failed", it) }
    detector = null
    executor?.shutdown()
    executor = null
    provider = null
    keepScreenOn = false
  }
  init { keepScreenOn = true }
}
