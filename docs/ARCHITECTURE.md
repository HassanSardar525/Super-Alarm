# Architecture

```text
src/app/                     Expo Router routes
  (tabs)/                    Alarm, Timer, Stopwatch
  alarm/                     Create/edit, ringing, emergency hold and timed movements
  face-wash/                 Movement guides, capability tests and Face Wash settings
  qr/                        Library, add/name, dismissal scanner
  onboarding.tsx             Two-step first-use flow
  settings.tsx               Theme, permissions, reliability and test alarms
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
| `alarms` | ID, time, label, enabled, repeat days, vibration/snooze, QR-required flag, challenge, rep count, gradual volume and ringtone and timestamps |
| `saved_qr` | ID, name, format, unique SHA-256 payload hash and creation timestamp |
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

The native mirror lets alarms restore without opening React Native. Repeat days use **0 = Sunday … 6 = Saturday**. Both TypeScript and Kotlin calculate from calendar dates and selected local clock time, rather than adding 24 hours across daylight-saving transitions. Native recurring alarms schedule their next occurrence at firing, independent of JS. Single occurrences are marked consumed and disabled in SQLite when JS next runs. Native schedule reconciliation preserves matching revisions, including pending snoozes. JS serializes mutations and compensates failed scheduling with the previous database configuration. Cancellation precedes database deletion; Undo can restore the saved alarm and its previous future trigger.

The foreground service posts an ongoing high-importance `CATEGORY_ALARM` notification with a full-screen intent when allowed. The main activity can display over the lock screen. `getActiveAlarm()` handles a cold start; events and foreground checks handle an already-running app. A QR-required alarm has no normal Dismiss button. Closing the scanner or using Back does not stop playback. A matching code dismisses a scan-only alarm or starts the silent window for a movement challenge. Snooze creates a native future occurrence; the per-alarm emergency switch and occurrence-based camera recovery control access to the ten-second hold. A bounded handoff wake lock bridges the receiver to prepared audio, then MediaPlayer manages its playback wake lock. Vibration uses `VibrationAttributes.USAGE_ALARM` on Android 13+ with older-API fallbacks; PendingIntent background launch opt-in uses the Android 16 constants when available.

The app does not change the user's alarm/media volume, bypass DND, dismiss the Android keyguard, or request battery-optimization exemption. Set an audible system alarm ringtone and alarm volume. OS permission state, notification channel settings, OEM background restrictions and force-stop behavior still matter.

## Android permissions

| Permission | Reason |
|---|---|
| `CAMERA` | QR scanning and on-device movement challenges; footage is never saved or uploaded |
| `USE_EXACT_ALARM` | Core alarm-clock scheduling on Android 13+ |
| `SCHEDULE_EXACT_ALARM` with `maxSdkVersion=32` | Exact alarm access on Android 12/12L |
| `USE_FULL_SCREEN_INTENT` | Ringing UI when permitted; Android 14+ setting is checked |
| `POST_NOTIFICATIONS` | Explicit permission flow and alarm/timer controls |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Audio continues without React Native |
| `VIBRATE` | Optional alarm vibration |
| `WAKE_LOCK` | MediaPlayer playback wake lock and bounded wash-window wake lock, released on cleanup |
| `RECEIVE_BOOT_COMPLETED` | Restore future alarms after reboot |
| `MODIFY_AUDIO_SETTINGS` | Normal permission supplied by Expo audio dependencies; no forced volume |

Microphone, storage and overlay permissions are blocked. Android backup is disabled to keep QR hashes/device schedules local. `INTERNET` is needed by development builds for Metro and is blocked in EAS `preview`/`preview-arm64`/`production` standalone profiles. There is no backend, network API, analytics, cloud storage or authentication in the app.

Exact access and notification permission are checked before enabling a native alarm. Full-screen denial degrades to notification controls. Rejected scheduling is reported; permission revocation must not prevent opening Settings to repair access. Camera denial offers retry or Android Settings.
