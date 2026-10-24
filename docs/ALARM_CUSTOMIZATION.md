# Alarm sounds, barcode tags, and Face Wash setup

## Git checkpoint

The existing application was committed as `26a562d` before implementation. New work is on `codex/ringtones-barcodes-wash-guide`. Only project source, assets, configuration, tests, and documentation were included. Local prototype/design folders and ignored credentials/build outputs were not staged.

## Alarm sounds

Each alarm has an **Alarm sound → Change** control. In the Android native app it opens the phone's alarm-tone picker, including sound previews and **System default**. Silent is hidden; an OEM picker returning a null/silent selection is treated as cancellation. Cancelling does not update the draft. Save the alarm to persist the selection. Changing one alarm does not change the phone's global alarm tone or other alarms.

SQLite migration 4 adds nullable `ringtone_uri` and `ringtone_name` (default `System default`) to alarms. Existing alarms retain their previous system-default behavior. `Alarm.ringtoneUri` / `ringtoneName` are passed through repository reads, writes, updates, rollback and deletion Undo. `NativeAlarmConfig.ringtoneUri` is saved in the native alarm JSON. Old native JSON without the field continues to work. Native snoozes, recurrence, reboot/time-change restoration and developer test alarms retain the selection through existing config copies. Timer sound remains system default.

`ExpoAlarmClock.pickAlarmTone(existingUri)` returns `{ uri, name }`, with `uri: null` for System default; a null result means cancellation. Missing picker/activity, overlapping requests and unreadable titles produce a handled error. No broad storage permission or audio-file importer is added. Phone picker controls follow the phone's system theme; in-app controls follow the app theme. Expo Go/web/iOS explain that ringtone selection requires an Android native build. An older installed native build without this method also leaves Change disabled.

Native MediaPlayer tries the selected URI, then the system alarm URI, then the bundled `super_alarm_fallback.wav` resource. Synchronous errors, asynchronous preparation/playback errors, and a ten-second preparation timeout advance to the next candidate. Stop/switch cancels pending attempts and ignores old callbacks. The fallback retains the current Face Wash gain and its restoration lease, vibration and audio focus. If every source fails, the alarm stays active and displays an attention notification; it never silently dismisses itself. Sound still depends on the phone's alarm volume and audio hardware.

## QR & Barcodes

The existing code library now accepts QR, EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF-14 and Codabar. Users can scan, name, assign, rename and delete tags, including deletion Undo and the existing restriction on deleting assigned codes. Library entries display their format.

Migration 4 adds `saved_qr.format`, defaulting existing entries to `qr`. Existing table names, route paths, payload hashes and alarm assignments remain compatible. Only the name, SHA-256 hash, format, identifier and timestamp are stored. Raw payloads and photos are never stored or uploaded. Scanned payloads are hashed exactly, including whitespace and leading zeros; no cross-format numeric conversion is performed. Identical payloads are duplicates even when encoded in a different format. A saved but unassigned tag cannot dismiss an alarm.

Both registration and alarm dismissal use the same scanner configuration. Closing/backgrounding the scanner releases its preview. A valid assigned QR or barcode advances a Face Wash alarm to the washing stage while playback continues; standard scan-only alarms stop through their existing occurrence-scoped dismissal path.

## Face Wash guide

Every OFF → ON attempt opens the guide, even for a previously validated phone. It explains scanning an assigned code first, safe dry phone placement, front-camera framing, lighting, and complete hand-to-face-to-away motions. The illustration is a themed SVG with an accessibility description; no camera is mounted on this page.

The guide offers **Enable Face Wash** only for an editor enable attempt with valid capability and camera permission. It rechecks permission on confirmation and on return to the editor. Otherwise, **Test Detection** launches the existing real capability test. The guide is replaced by the test route, so finishing or cancelling returns to the original editor/Settings without an extra guide page in the back stack. Cancelling an enable attempt leaves the switch off and preserves the alarm draft. All Test Detection/Test Again entry points show the guide first; Settings also exposes **View Guide**.

The detection model, motion algorithm, version, tuning and emergency hold are unchanged. See [Face Wash Detection](FACE_WASH_DETECTION.md) for the camera lifecycle and dismissal/audio guarantees.

## Commands and validation

- `git add --update` plus an explicit source/configuration allowlist staged the existing app; `git diff --cached --stat` and `git diff --cached --check` reviewed that checkpoint.
- `git commit -m "Checkpoint working alarm app and face wash challenge before customization"` saved the baseline; `git switch -c codex/ringtones-barcodes-wash-guide` isolated these features.
- `npx expo lint` and `npx tsc --noEmit` check source quality and types.
- `npm test` exercises domain behavior, native sound payload serialization, barcode assignment matching and one-shot editor return intents.
- `python tests/database_test.py` executes actual migration/repository SQL, including upgrades from versions 2/3, existing Face Wash state, alarm assignments, ringtone updates and cross-format uniqueness.
- `npx prettier --write` on the changed TypeScript/UI/QA files applies the project's existing formatting.
- `npx expo start --offline --port 8099` briefly starts Metro to regenerate Expo Router's ignored route types for the new guide screen. It is stopped after checks.
- `npx expo export --platform web --output-dir dist/customization-web` and `npx expo export --platform android --output-dir dist/customization-android` validate bundling. These produce JavaScript/assets, not an APK or a Kotlin compilation. Expo commands use the existing Codex Node 24 runtime via a process-local PATH adjustment; no system Node installation is changed.
- `node node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js resolve --platform android --json` verifies discovery of both local Android modules; output is saved under ignored `dist/`.
- `node scripts/customization-qa.cjs` decodes actual EAN-13 and QR pixels through the web scanner using a canvas camera stream. It checks registration, duplicates, rename/deletion Undo, persistence, assignments, wrong-code rejection, scheduled alarm dismissal, repeated guide cancellation, test return, draft retention, zero guide camera streams and light/dark rendering. The web decoder uses the installed WASM bytes during QA to avoid a CDN dependency; scan results are not mocked.
- `node scripts/face-wash-settings-qa.cjs dist/customization-web` checks existing detection settings, persistence, bounds, reset and themed Back backgrounds with the new guide flow. `node scripts/check-icons.cjs` validates icon names. Screenshots are local test artifacts; app camera footage is never saved.

Native picker cancellation, fallback playback, lock-screen ringing, snooze, repeat, reboot and native QR/barcode camera behavior require a rebuilt Android app and a physical phone. Java/Gradle/ADB are unavailable on this implementation machine; JavaScript exports/browser checks do not replace native compilation or device validation. No EAS build is submitted by this task.

Implementation checks passed: 41 domain tests, 11 SQLite tests, both browser QA suites, icon validation, local Android module discovery, and web/Android JavaScript exports. Browser tests decode real barcode/QR pixels with substituted camera hardware; they do not validate Android optics or native playback.

Physical checks: choose different tones on two alarms, cancel/reopen the picker, restart the app, delete a selected tone, verify audible fallback, snooze/repeat/reboot; register both a product barcode and QR, reject an unassigned tag, then dismiss with an assigned tag; enable Face Wash repeatedly, cancel the guide/test, complete a test and verify draft retention. Repeat guide navigation in light/dark themes and confirm the front camera starts only in the test/challenge.

References: [Expo SDK 57 Camera](https://docs.expo.dev/versions/v57.0.0/sdk/camera/), [Expo Modules API](https://docs.expo.dev/modules/module-api/), [Android ringtone picker](https://developer.android.com/reference/android/media/RingtoneManager#ACTION_RINGTONE_PICKER).
