# Super Alarm

Settings now includes alarm-readiness checks and an isolated **Test alarm now** flow. See [readiness, test lifecycle, commands and phone checks](docs/ALARM_READINESS_AND_TESTING.md).

Alarm customization now includes per-alarm Android ringtone selection, printed barcode tags alongside QR codes, and a Face Wash positioning guide before enabling. See [behavior, persistence, commands, and device checks](docs/ALARM_CUSTOMIZATION.md).

An Android-first QR alarm clock built with Expo SDK 57, React Native 0.86, strict TypeScript, Expo Router and Material 3 (React Native Paper). The UI follows the supplied Google Stitch exports: charcoal surfaces, mint accents, rounded cards and large, light clock digits. Light, dark and system themes are supported. The original exports remain in `stitch_qr_alarm_app_ui/`.

Optional **Face Wash Challenge** adds three on-device washing motions after a valid QR scan. A successful camera test is required before enabling it; test/retest from the alarm editor or Settings. A correct scan opens a silent 20-second wash window. If incomplete, sound and vibration return and a fresh assigned scan is required. The deadline is enforced natively, even if JavaScript stalls. Each alarm also offers an optional 30-second gradual volume rise. See [snooze, volume and timed wash behavior](docs/GRADUAL_VOLUME_AND_WASH_TIMEOUT.md). This detects motion, not water. The Android native module requires a new development/standalone build and is unavailable in Expo Go. See [Face Wash architecture, tuning, failsafes and device checklist](docs/FACE_WASH_DETECTION.md). Native compilation and physical-device validation remain outstanding on this machine.

Settings → Face Wash Detection → Detection settings lets you adjust required motions, inference FPS, touch/release thresholds, near-frame count and cooldown. Values save locally and apply to both tests and alarms; Reset to Defaults restores 3 motions, 10 FPS, 0.42/0.65 thresholds, 2 near frames and 0.6 seconds cooldown. Navigation, screen and native-root backgrounds share the selected theme during animated Back transitions.

Action results appear in animated Material snackbars that follow the selected theme and survive navigation. Alarm and unused-QR deletions offer Undo; alarm Undo restores its settings, QR assignments and schedule. See [feedback and Undo behavior](docs/FEEDBACK.md).

## Test on your phone now

```powershell
cd 'E:\Projects\Super Alarm'
npm install
npm start
```

Use the current Expo Go Android app supporting SDK 57. Connect your phone and computer to the same Wi-Fi network. Scan the QR shown by Metro with Expo Go's scanner. Allow Node.js on your private network if Windows Firewall asks. VPNs and guest networks with client isolation can prevent connection. The server must stay running. The supplied `preview/expo-go-qr.png` matches the server started during implementation; a different local IP needs a regenerated QR:

```powershell
node scripts/create-preview-qr.cjs exp://YOUR-COMPUTER-IP:8081
```

**Expo Go is not sufficient for the final alarm implementation.** This project deliberately also supports an explicitly labeled Expo Go preview to meet the requested before-APK test. In that preview, the QR library, real camera scans, SHA-256 matching, alarm editing, SQLite persistence, foreground ringing, snooze, emergency hold, timer and stopwatch work. Keep Expo Go open for alarm audio to start. JavaScript cannot wake a terminated or sleeping app. No notification is presented as a reliable native alarm.

In Expo Go, a generated local WAV loops during the active alarm. In Android development/standalone builds, the Kotlin service plays the system default alarm ringtone independently of JavaScript. Do not use the Expo Go preview as your actual overnight wake-up alarm.

### Quick QR test

1. Finish the two short onboarding screens.
2. Open the QR library using the QR icon on the Alarm tab.
3. Scan `preview/bathroom-qr.png` from your computer and name it Bathroom. Save it.
4. Repeat with `preview/kitchen-qr.png`, naming it Kitchen.
5. Create an alarm and select Bathroom and Kitchen; **either** QR can stop the alarm.
6. Open Settings → Developer tests → Ring in 10s. Keep Expo Go open.
7. Scan `preview/wrong-qr.png` first: the alarm continues. Then scan Bathroom or Kitchen: it stops.
8. To test emergency dismissal, open the ringing screen's overflow button and hold continuously for ten seconds. Releasing or backgrounding resets the hold.

Developer controls are hidden when `__DEV__` is false. Test QRs are local generated examples; nothing is seeded into the database and QR success is never simulated.

## Architecture and structure

```text
src/app/                     Expo Router routes
  (tabs)/                    Alarm, Timer, Stopwatch
  alarm/                     Create/edit, ringing, emergency hold
  qr/                        Library, add/name, dismissal scanner
  onboarding.tsx             Two-step first-use flow
  settings.tsx               Theme, permissions, reliability and developer tests
src/
  components/                Common Material components, alarm editor/cards, scanner
  database/                  Versioned SQLite migrations and repositories
  hooks/                     Focus/foreground-scoped visual tick
  native/                    Typed optional Expo alarm bridge
  services/                  Schedule synchronization, hashing, feedback
  store/                     App state, serialized persistence and occurrence routing
  theme/                     Semantic Material colors, spacing, radius, typography
  types/                     Alarm, SavedQR, AlarmQR, TimerState, StopwatchState
  utils/                     Pure clock arithmetic, QR matching, elapsed calculations
modules/expo-alarm-clock/     Local Kotlin Expo Module
modules/expo-face-wash/       CameraX + ML Kit motion challenge and Kotlin gesture tests
plugins/                     Reproducible Android permissions and lock-screen config
tests/                       TypeScript domain tests and actual SQLite constraints
scripts/                     Local preview, QR/image generation and browser QA
eas.json                     Development APK, standalone APK, Play AAB profiles
```

Installed app packages include Expo Router, Camera, SQLite, Crypto, Haptics, Audio, Dev Client, Localization, System UI, Font, Asset, Constants and Linking; React Native Paper, DateTimePicker, safe area context, screens, SVG, Reanimated, Worklets and Expo vector icons. Expo packages were installed with `npx expo install` to select SDK-compatible versions. `package-lock.json` locks exact resolutions. `react-native-web` is available for local browser checks; Android is the supported product target.

## Local database

`super-alarm.db` enables WAL and foreign keys. `PRAGMA user_version` tracks sequential migrations inside exclusive transactions.

| Table | Purpose |
|---|---|
| `alarms` | ID, time, label, enabled, repeat days, vibration/snooze, QR-required flag, Face Wash enabled/cycle count and timestamps |
| `saved_qr` | ID, name, unique SHA-256 payload hash and creation timestamp |
| `alarm_qr` | Composite alarm/QR key; alarm delete cascades, QR delete restricts |
| `app_state` | Onboarding, theme, persisted timer/stopwatch and preview scheduling state |

QR payloads are hashed exactly as scanned, including whitespace. Raw contents and photos are never stored. Duplicate hashes are rejected both before saving and by SQLite's unique constraint. Assignment matching accepts any selected valid library QR. QR-required alarms cannot be saved without at least one existing code. A QR used by any alarm, even a disabled one, must be unassigned before deletion. Alarm time constraints also exist in SQL.

## Native Android alarm engine

The local Expo module is automatically linked from `modules/`. There are no manual manifest steps. The config plugin survives clean prebuilds.

- `AlarmConfig.kt`: validated bridge metadata and local-calendar recurrence calculation.
- `AlarmStore.kt`: committed SharedPreferences mirror of scheduled, ringing and consumed occurrences.
- `AlarmScheduler.kt`: `AlarmManager.setAlarmClock()`, unique ID-based PendingIntents, exact access checks, cancellation, reconciliation and restoration.
- `AlarmReceiver.kt`: private OS alarm receiver; verifies timestamp so stale edited occurrences are ignored and starts the playback foreground service.
- `AlarmPlaybackService.kt`: foreground alarm notification, system ringtone via `MediaPlayer` using `USAGE_ALARM`, optional repeating vibration, audio focus and playback wake lock; releases resources on stop. Simultaneous occurrences queue and continue until each is handled.
- `BootReceiver.kt`: future schedule restoration after boot/package replacement and local-wall-clock recalculation on timezone/time changes. It does not start media playback from a boot broadcast.
- `ExpoAlarmClockModule.kt`: Expo Modules API for scheduling, cancellation, stop, snooze, permissions, scheduled IDs, consumed IDs, active ID and change events.

The native mirror lets alarms restore without opening React Native. Repeat days use **0 = Sunday … 6 = Saturday**. Both TypeScript and Kotlin calculate from calendar dates and selected local clock time, rather than adding 24 hours across daylight-saving transitions. Native recurring alarms schedule their next occurrence at firing, independent of JS. Single occurrences are marked consumed and disabled in SQLite when JS next runs. Native schedule reconciliation preserves matching revisions, including pending snoozes. JS serializes mutations and compensates failed scheduling with the previous database configuration. Cancellation precedes database deletion; deleted alarm IDs are not restored.

The foreground service posts an ongoing high-importance `CATEGORY_ALARM` notification with a full-screen intent when allowed. The main activity can display over the lock screen. `getActiveAlarm()` handles a cold start; events and foreground checks handle an already-running app. A QR-required alarm has no normal Dismiss button. Closing the scanner or using Back does not stop playback. Successful QR matching invokes native stop; snooze creates a native future occurrence; the emergency hold is the deliberate fallback. A bounded handoff wake lock bridges the receiver to prepared audio, then MediaPlayer manages its playback wake lock. Vibration uses `VibrationAttributes.USAGE_ALARM` on Android 13+ with older-API fallbacks; PendingIntent background launch opt-in uses the Android 16 constants when available.

The app does not change the user's alarm/media volume, bypass DND, dismiss the Android keyguard, or request battery-optimization exemption. Set an audible system alarm ringtone and alarm volume. OS permission state, notification channel settings, OEM background restrictions and force-stop behavior still matter.

## Android permissions

| Permission | Reason |
|---|---|
| `CAMERA` | QR scanning and optional on-device Face Wash motions; footage is never saved or uploaded |
| `USE_EXACT_ALARM` | Core alarm-clock scheduling on Android 13+ |
| `SCHEDULE_EXACT_ALARM` with `maxSdkVersion=32` | Exact alarm access on Android 12/12L |
| `USE_FULL_SCREEN_INTENT` | Ringing UI when permitted; Android 14+ setting is checked |
| `POST_NOTIFICATIONS` | Explicit permission flow and alarm/timer controls |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Audio continues without React Native |
| `VIBRATE` | Optional alarm vibration |
| `WAKE_LOCK` | MediaPlayer playback wake lock and bounded wash-window wake lock, released on cleanup |
| `RECEIVE_BOOT_COMPLETED` | Restore future alarms after reboot |
| `MODIFY_AUDIO_SETTINGS` | Normal permission supplied by Expo audio dependencies; no forced volume |

Microphone, storage and overlay permissions are blocked. Android backup is disabled to keep QR hashes/device schedules local. `INTERNET` is needed by development builds for Metro and is blocked in EAS `preview`/`production` standalone profiles. There is no backend, network API, analytics, cloud storage or authentication in the app.

Exact access and notification permission are checked before enabling a native alarm. Full-screen denial degrades to notification controls. Rejected scheduling is reported; permission revocation must not prevent opening Settings to repair access. Camera denial offers retry or Android Settings.

## Native development build

Install Android Studio with SDK/build tools and platform tools; install the JDK supported by the generated Gradle/Android plugin (the SDK 57 generated project uses Gradle 9.3.1; JDK 17+ is required). Set `JAVA_HOME`, `ANDROID_HOME` and your `PATH`, accept SDK licenses and enable USB debugging on your Android phone.

```powershell
npm install
npx expo prebuild --platform android
npx expo run:android --device
```

Subsequent JS sessions:

```powershell
npm run start:dev
```

Native module/plugin changes require another prebuild/native build. An Expo Go QR and a development-client QR open different applications.

### EAS builds

EAS requires your own Expo account/project. There is no fabricated project ID or signed-in account in this repository.

```powershell
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile development
# Standalone APK, no Metro dependency:
npx eas-cli@latest build --platform android --profile preview
# Play Store Android App Bundle:
npx eas-cli@latest build --platform android --profile production
```

## Timer and stopwatch

Timer source of truth is the persisted `targetEnd` timestamp. Pausing captures the remaining duration; resuming creates a new target; adding a minute changes the timestamp. The native Android build schedules completion through the alarm engine so it also finishes without JS. Expo Go accurately recalculates remaining time after backgrounding but does not guarantee a background completion sound. Timer completion uses ordinary Stop controls and never requires a QR.

Stopwatch uses `startedAt` plus accumulated elapsed time; laps store cumulative elapsed. Both persist on user actions. Visual intervals only refresh focused screens while the app is in the foreground and are not elapsed-time sources of truth.

## Verification and known limits

```powershell
npm run typecheck
npm run lint
npm test
python tests/database_test.py
npx expo-doctor
npx expo export --platform android --output-dir dist/android
```

Domain tests cover today/tomorrow/exact-time rollover, Friday/weekend/seven-day/year wrap, DST, invalid times, correct/wrong/unassigned/multiple/deleted QR codes, duplicates, timer pause/resume/background completion, stopwatch elapsed/laps/reset and clock formatting. Python's SQLite tests execute the actual migration SQL and check uniqueness, restricted QR deletion, cascading associations, missing references and invalid times.

Android JavaScript/Hermes export, native prebuild and local-module autolinking can be verified without a phone. **Native Kotlin compilation and the complete Android acceptance scenario have not been verified on the implementation machine: JDK, Android SDK and ADB are absent.** `expo run:android` reports missing SDK/ADB, and direct Gradle reports missing `JAVA_HOME`. Do not interpret JavaScript export or native source generation as proof of native compilation or alarm reliability.

Browser verification also passed onboarding, scanning two actual QR images through a camera stream, naming and saving, assigning both to an alarm, reload persistence, a 10-second foreground alarm, wrong QR rejection, assigned QR dismissal, timer pause/reset, and stopwatch laps. Only the camera hardware was substituted with a video stream of QR pixels; scanner callbacks, hashing, matching, SQLite and alarm actions were the actual app code. This does not prove Android camera behavior or native alarm reliability.

To reproduce the browser check with Google Chrome installed:

```powershell
# Keep npm start running in another terminal.
$env:QA_URL = 'http://127.0.0.1:8081'
node scripts/browser-qa.cjs public
```

Python database tests also execute the actual repository INSERT/UPSERT SQL, guarding against column/parameter mistakes and checking update timestamp behavior. Generated screenshot/export folders are excluded from Metro's watcher.

Physical-device acceptance before release:

- Save Bathroom and Kitchen, assign both to an alarm two minutes away, then lock the phone.
- Verify actual sound, vibration, full-screen/notification behavior and cold-start routing.
- Verify wrong QR continues ringing and either assigned QR immediately stops audio/vibration and removes the notification.
- Test snooze, disabling, deleting and editing with no stale scheduled occurrence.
- Test recurring alarms, phone reboot, changed timezone and DST where available.
- Test background, swiped-away app, Doze and denied/revoked permissions on real devices.
- Check two alarms firing together, emergency hold release/background reset, and camera denial/failure.
- Verify timer completion with the app closed and stopwatch elapsed after background/relaunch.
- Test system light/dark mode, TalkBack, enlarged fonts and a small screen.

Reboot restoration runs after the user first unlocks the device. It reschedules future repeating alarms; an expired one-time alarm or timer is marked consumed rather than sounding unexpectedly after boot. Before-first-unlock Direct Boot is not implemented. Standard Android force-stop prevents alarm delivery until reopening. No iOS alarm-reliability claim is made. The Expo Go preview is not a replacement for physical Android native tests.

Review `npm audit` against the pinned Expo ecosystem before release. Do not apply `npm audit fix --force` blindly: it proposes incompatible Expo/React Native downgrades for some upstream advisories. Keep SDK-compatible dependencies and update when upstream fixes are available.

## Play release preparation

The product's core function is an alarm clock, the qualifying use case for exact/full-screen alarms. Complete any Play Console declarations for exact alarms, full-screen intent and the media playback foreground-service type. Verify the target-SDK and permission requirements at submission time. Add a local-data privacy policy and accurately complete Data Safety; this app does not upload QR payloads or camera images. Full-screen and exact alarm access follow Android/Play rules, with no manufacturer hacks or policy circumvention.

Official references: [Expo SDK 57](https://expo.dev/changelog/sdk-57), [development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Android exact alarms](https://developer.android.com/develop/background-work/services/alarms), [foreground-service exemptions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start), [foreground-service types](https://developer.android.com/develop/background-work/services/fgs/service-types).
