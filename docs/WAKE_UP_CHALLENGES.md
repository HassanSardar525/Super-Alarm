# Wake-up challenges and compact Android APK

Choose **Wake-up Challenge** in the alarm editor after turning on **Scan to dismiss**. Opening a new challenge shows a positioning guide. Complete the on-device detection test, confirm **Enable Feature**, and save the alarm with an assigned QR code or barcode. You can adjust exercise repetitions from 1 to 10. Face Wash uses its existing Settings controls.

| Challenge | Default | Detection | Silent window |
|---|---:|---|---:|
| Face Wash | 3 | Hand moves toward the face and away | 20 seconds |
| Arm Raises | 5 | Both hands go above the head and return below the shoulders | 45 seconds |
| Squats | 5 | Side view shows a bent knee and lowered hips, followed by standing | 45 seconds |
| Jumping Jacks | 10 | Hands go overhead and feet spread, followed by hands down and feet together | 45 seconds |

All four modes use the same bundled ML Kit pose detector offline. The Android view takes landmark measurements from CameraX frames. Kotlin counts full movements with stable positions at each end and resets partial movements after missing landmarks or a frame gap. Only status and progress pass to JavaScript. Camera footage stays on the device and is never saved. Exercise test results are tracked separately by movement and detector version. Each new exercise selection requires a live test. Motion recognition is approximate and depends on framing, lighting and visibility.

The assigned code starts an occurrence-specific silent window. Native Android enforces the deadline even if JavaScript stalls. Expiry, leaving the screen, backgrounding, and camera errors restore ringing and require another scan. Successful completion before expiry dismisses the current occurrence. Emergency Dismiss uses a ten-second hold when enabled for the alarm or unlocked by two confirmed Android camera failures. See [recovery rules](FACE_WASH_DETECTION.md#failsafe-and-recovery). Test alarms use the saved challenge and repetitions from their own snapshot and retain Stop Test and the independent test expiry. Migration 6 keeps existing Face Wash settings and code assignments.

## Build and measure

```powershell
npx eas-cli@latest build --platform android --profile preview-arm64
```

The `preview-arm64` profile uses an Expo config plugin to include only `arm64-v8a` native libraries and enable R8 and resource shrinking. The signed ARM64 APK from commit `5bff315` measured 64,173,139 bytes (64.17 MB). The previous universal build measured 188.77 MB. See [Android build instructions](EAS_APK_BUILD.md) to reproduce the compact profile.

Use `preview` for a universal APK or `production` for a Play Store app bundle.

## Verify

- Run Expo lint, TypeScript, the domain suite, SQLite migration tests, and the five browser QA scripts. The customization suite checks the new exercise guides, cancel behavior, draft preservation and web availability.
- Run Kotlin unit tests for both local modules. Use a generated Android project and run `./gradlew.bat :expo-face-wash:testDebugUnitTest :expo-alarm-clock:testDebugUnitTest :app:assembleRelease`. Generate the project using Expo prebuild and set `EAS_BUILD_PROFILE=preview-arm64` for the compact variant.
- On a physical Android phone, install the signed compact build, check the APK size and retained ABI, and test all four movements in normal and test alarms. Check varied framing, missed or incomplete repetitions, scan order, timeout, lock screen, emergency dismissal, camera cleanup, ringtone, snooze, and reboot.

## Verification results

Expo lint, TypeScript, 51 domain tests, 13 SQLite tests, and five browser suites passed. The 19 Kotlin unit cases ran on the JVM, including the existing wash logic, exercise pose and rep logic, and both native deadline lengths. Expo exported the Android and web JavaScript bundles, resolved both native modules, and produced the expected ARM64 and shrinking settings during config introspection. The Android release compiled on EAS and passed APK signature and archive verification. Redmi installation and movement detection still need device verification.
