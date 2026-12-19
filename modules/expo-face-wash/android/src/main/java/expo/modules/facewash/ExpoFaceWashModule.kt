package expo.modules.facewash

import android.os.Handler
import android.os.Looper
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Collections
import java.util.WeakHashMap

class ExpoFaceWashModule : Module() {
  private val views = Collections.newSetFromMap(WeakHashMap<FaceWashView, Boolean>())
  private fun cameraAvailable(): Boolean {
    val manager = appContext.reactContext?.getSystemService(android.content.Context.CAMERA_SERVICE)
      as? android.hardware.camera2.CameraManager
    return try { manager?.cameraIdList?.isNotEmpty() == true } catch (_: Exception) { false }
  }
  private fun releaseViews() {
    Handler(Looper.getMainLooper()).post { views.toList().forEach { it.stop() } }
  }
  override fun definition() = ModuleDefinition {
    Name("ExpoFaceWash")
    AsyncFunction("isSupported") { cameraAvailable() }
    AsyncFunction("runCapabilityCheck") {
      val camera = cameraAvailable()
      val model = try {
        PoseDetection.getClient(PoseDetectorOptions.Builder()
          .setDetectorMode(PoseDetectorOptions.STREAM_MODE).build()).close()
        true
      } catch (_: Exception) { false }
      // Creating a client is only a preflight; a successful camera test is still mandatory.
      mapOf("cameraAvailable" to camera, "modelAvailable" to model, "supported" to (camera && model), "exerciseSupported" to true)
    }
    OnActivityEntersBackground { releaseViews() }
    OnActivityDestroys { releaseViews() }
    OnDestroy { releaseViews() }
    View(FaceWashView::class) {
      Events("onStatus")
      Prop("config") { view: FaceWashView, config: Map<String, Any?> ->
        views.add(view)
        view.configure(config)
      }
      OnViewDidUpdateProps { view: FaceWashView -> view.startIfReady() }
      OnViewDestroys { view: FaceWashView -> view.stop(); views.remove(view) }
    }
  }
}
