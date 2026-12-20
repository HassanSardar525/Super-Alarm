# Alarm sounds, barcode tags, and Face Wash setup

## Alarm sounds

Each alarm has an **Alarm sound → Change** control. In the Android native app it opens the phone's alarm-tone picker, including sound previews and **System default**. Silent is hidden; an OEM picker returning a null/silent selection is treated as cancellation. Cancelling does not update the draft. Save the alarm to persist the selection. Changing one alarm does not change the phone's global alarm tone or other alarms.

SQLite migration 4 adds nullable `ringtone_uri` and `ringtone_name` (default `System default`) to alarms. Existing alarms retain their previous system-default behavior. `Alarm.ringtoneUri` / `ringtoneName` are passed through repository reads, writes, updates, rollback and deletion Undo. `NativeAlarmConfig.ringtoneUri` is saved in the native alarm JSON. Old native JSON without the field continues to work. Native snoozes, recurrence, reboot/time-change restoration and developer test alarms retain the selection through existing config copies. Timer sound remains system default.

`ExpoAlarmClock.pickAlarmTone(existingUri)` returns `{ uri, name }`, with `uri: null` for System default; a null result means cancellation. Missing picker/activity, overlapping requests and unreadable titles produce a handled error. No broad storage permission or audio-file importer is added. Phone picker controls follow the phone's system theme; in-app controls follow the app theme. Expo Go/web/iOS explain that ringtone selection requires an Android native build. An older installed native build without this method also leaves Change disabled.

Native MediaPlayer tries the selected URI, then the system alarm URI, then the bundled `super_alarm_fallback.wav` resource. Synchronous errors, asynchronous preparation/playback errors, and a ten-second preparation timeout advance to the next candidate. Stop/switch cancels pending attempts and ignores old callbacks. The fallback retains the current challenge mute state, vibration and audio focus. If every source fails, the alarm stays active and displays an attention notification; it never silently dismisses itself. Sound still depends on the phone's alarm volume and audio hardware.

## QR & Barcodes

The existing code library now accepts QR, EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF-14 and Codabar. Users can scan, name, assign, rename and delete tags, including deletion Undo and the existing restriction on deleting assigned codes. Library entries display their format.

Migration 4 adds `saved_qr.format`, defaulting existing entries to `qr`. Existing table names, route paths, payload hashes and alarm assignments remain compatible. Only the name, SHA-256 hash, format, identifier and timestamp are stored. Raw payloads and photos are never stored or uploaded. Scanned payloads are hashed exactly, including whitespace and leading zeros; no cross-format numeric conversion is performed. Identical payloads are duplicates even when encoded in a different format. A saved but unassigned tag cannot dismiss an alarm.

Both registration and alarm dismissal use the same scanner configuration. Closing/backgrounding the scanner releases its preview. A valid assigned QR or barcode advances a Face Wash alarm to the washing stage with a silent 20-second deadline; standard scan-only alarms stop through their existing occurrence-scoped dismissal path.

## Face Wash guide

Every OFF → ON attempt opens the guide, even for a previously validated phone. It explains scanning an assigned code first, safe dry phone placement, front-camera framing, lighting, and complete hand-to-face-to-away motions. The illustration is a themed SVG with an accessibility description; no camera is mounted on this page.

The guide offers **Enable Face Wash** only for an editor enable attempt with valid capability and camera permission. It rechecks permission on confirmation and on return to the editor. Otherwise, **Test Detection** launches the existing real capability test. The guide is replaced by the test route, so finishing or cancelling returns to the original editor/Settings without an extra guide page in the back stack. Cancelling an enable attempt preserves the previous challenge selection and alarm draft. All Test Detection/Test Again entry points show the guide first; Settings also exposes **View Guide**.

See [Face Wash Detection](FACE_WASH_DETECTION.md) for the camera lifecycle and dismissal/audio guarantees.

## Device checks

On Android, choose different tones on two alarms, cancel/reopen the picker, restart the app, delete a selected tone, verify audible fallback, snooze/repeat/reboot; register both a product barcode and QR, reject an unassigned tag, then dismiss with an assigned tag; enable Face Wash repeatedly, cancel the guide/test, complete a test and verify draft retention. Repeat guide navigation in light/dark themes and confirm the front camera starts only in the test/challenge.

References: [Expo SDK 57 Camera](https://docs.expo.dev/versions/v57.0.0/sdk/camera/), [Expo Modules API](https://docs.expo.dev/modules/module-api/), [Android ringtone picker](https://developer.android.com/reference/android/media/RingtoneManager#ACTION_RINGTONE_PICKER).
