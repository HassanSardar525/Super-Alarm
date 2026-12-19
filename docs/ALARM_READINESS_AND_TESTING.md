# Alarm readiness and isolated test alarms

Test alarms also snapshot the selected wake-up exercise and repetition count. See [Wake-up challenges](WAKE_UP_CHALLENGES.md).


## Checkpoint and scope

The completed ringtone/barcode/Face Wash guide work was committed first as `9780c70`. This work is on `codex/alarm-readiness-test`. Prototype/design folders remain local and untouched. Generated native projects, credentials, and build outputs are excluded. No EAS build is submitted by this task.

## Settings → Alarm reliability

Readiness appears only in Settings. The native Android module reads exact-alarm access, app notification permission, the ringing notification channel and group, full-screen access, alarm-stream volume and mute, app background restriction, battery optimization, and Battery Saver. Camera permission is checked when an enabled saved alarm requires scanning or Face Wash. Each native query fails independently to `null`; the UI never turns a failed query into a passed check.

The four statuses are **Needs attention**, **Review recommended**, **Checks passed**, and **Unavailable**. Missing exact-alarm/notification/channel/camera access or zero/muted alarm volume needs attention. Full-screen access, background restrictions, battery optimization and Battery Saver are advisory. Without full-screen access the alarm notification remains the entry point. The summary prioritizes required failures, then unavailable results, then advisories, then passed checks. Positive volume readings show their percentage of the alarm stream's maximum, not the media stream.

Checks refresh on screen focus, app foreground/return from Android settings, and **Check again**. In-flight or failed refreshes clear old successful values. Repair buttons use existing permission requests or standard Android sound, channel, app-details, battery-optimization and Battery Saver screens, with app-details/general Settings fallbacks where supported. The app never changes system volume or battery settings automatically and adds no direct battery-exemption request permission. Manufacturer restrictions and force-stop remain explicit limitations.

`ExpoAlarmClock.getAlarmReadiness()` returns a typed `AlarmReadiness` snapshot. `openAlarmSettings(target)` supports `sound`, `channel`, `background`, `battery` and `power`. Older installed native builds without these methods, Expo Go, web and iOS show **Unavailable** with an explanation; they never pretend to inspect Android settings.

## Test alarm now

Settings provides an alarm-selection dialog and a production-visible **Test alarm now** button. A saved alarm may be disabled and still be tested. With no saved alarms, **Create alarm** opens the editor. Tests start after three seconds; **Cancel test** cancels the countdown. The development-only ten-second shortcut uses the same isolated implementation.

Each test gets a new `test:<UUID>` occurrence. It snapshots the source alarm's ringtone, vibration, assigned code hashes/names/formats, and current saved Face Wash tuning/required motions. Test repeat days are empty and snooze is disabled. Saved alarms, their enabled flags, timestamps, assignments, native schedules and recurrence times are not edited by test startup/completion. The old preview path that enabled/rescheduled the source alarm is removed.

On Android the test uses the normal scheduler → receiver → foreground playback service, including ringtone fallback, alarm audio attributes, vibration and notification. Exact-alarm and notification/channel access are checked at startup. Missing access or scheduling errors are handled; partial test state is compensated without touching another alarm. A real alarm or timer always takes priority over a test. Starting another test while one is pending/ringing or another alarm/timer is ringing is rejected in JavaScript and again natively.

The ringing UI and notification identify **Test alarm**. The normal QR/barcode → Face Wash dismissal flow remains available, with audio continuing after code success for a Face Wash alarm. **Stop Test** is available on ringing, scanner (including permission failures), Face Wash (including failures), and emergency screens. Face Wash stopping releases the native preview and gain lease; ordinary blur/unmount cleanup applies throughout. This cancellation operation verifies the exact test ID and native test flag and cannot stop a real alarm. Ordinary alarms still require their normal challenge/emergency dismissal.

## Persistence, expiry, recovery

One `alarmTestSession` snapshot is stored in the existing SQLite `app_state` table; no schema migration is necessary. It is persisted before scheduling. If scheduling fails, only that test is cancelled before the snapshot is cleared. A failed cancellation retains recovery information. Invalid snapshots and orphaned native tests are cleared/cancelled on reconciliation.

Native alarm JSON adds `isTest` (default false) and `testExpiresAt` (default zero). Existing ordinary alarm JSON remains compatible. Tests must have an isolated ID, no repeat/snooze, and expiry exactly two minutes after their trigger. `startTestAlarm(config)`, `getTestAlarm()`, and `stopTestAlarm(id)` own this lifecycle. Start/cancel and receiver activation share a lock to prevent a cancelled countdown from resurrecting during delivery.

The foreground service expires tests through a native handler even without JavaScript. On service recreation it checks the persisted deadline before playback. Tests never enter the ordinary consumed-alarm list. Cold app restart restores an unexpired session and its snapshot; expired sessions clean up. Reboot, package-update restoration and clock/time-zone changes discard diagnostic tests. A stopped/expired test's late callbacks retain its expected ID, so they cannot dismiss the next real occurrence.

Expo Go/web/iOS run an explicitly labeled **foreground preview** using the existing preview chime. It preserves saved alarms and uses the same code matching/dismissal guards and test expiry, but cannot validate Android permissions, background delivery, selected phone ringtones or native Face Wash. App startup/foreground checks clean expired preview sessions. A snapshot never bypasses the Face Wash capability test required when saving/enabling the source feature.

## Commands and validation

- `git add --update` plus the explicit prior-feature file list, `git diff --cached --check`, and `git commit` saved the customization checkpoint; `git switch -c codex/alarm-readiness-test` isolated this feature.
- `npx prettier --write` on changed source/QA files applies existing project formatting.
- `npx expo lint` and `npx tsc --noEmit` check lint and TypeScript errors.
- `npm test` checks readiness classification, muted/invalid volume results, isolated snapshots, test-ID guards, startup rollback and recovery, plus existing domain regressions.
- `python tests/database_test.py` runs actual SQLite migration/repository tests to confirm existing alarms and assignments are preserved.
- `npx expo export --platform web --output-dir dist/readiness-web` creates the release-mode bundle used by browser checks. `node scripts/readiness-qa.cjs` exercises the public test button, cancellation, disabled-source preservation, restart/expiry, real QR pixels, wrong-code rejection, scanner cancellation, real-alarm priority and light/dark Settings. Camera hardware is substituted with a canvas stream; detection results are not mocked.
- `node scripts/face-wash-settings-qa.cjs dist/readiness-web` and `node scripts/customization-qa.cjs dist/readiness-web` check existing settings, guide, scanning, persistence and themed Back behavior after integration.
- Android JavaScript export and local Expo module autolinking verify bundling/discovery. They do not compile Kotlin or produce an APK. `node scripts/check-icons.cjs` validates Material icon names.

Expo CLI runs with the existing Codex Node 24 runtime prepended to the process-local PATH where needed; the system Node installation is unchanged. All test/export artifacts stay in ignored `dist/` or existing preview directories.

Implementation checks passed: 47 domain tests, 11 SQLite tests, the readiness/testing browser suite, both existing customization/Face Wash settings browser suites, web and Android JavaScript exports, Material icon validation, and discovery of both local Android modules. These browser checks use the release bundle, so the public test button is verified outside `__DEV__`.

## Android verification still required

This machine has no Java, Gradle, Android SDK/ADB or physical phone connected. Native compilation, gesture unit tests, and phone behavior remain unverified. Build an updated APK/development build before checking:

1. Deny/revoke each permission, disable the alarm notification channel/group, mute/set alarm volume to zero, and change battery/background settings. Verify statuses, repair destinations, failure handling and foreground refresh; test at least one Xiaomi/Redmi-class phone.
2. Test an enabled and a disabled source alarm with distinct ringtone/vibration settings. Confirm the source's saved state and next occurrence remain unchanged after cancellation, completion, expiry, restart and reboot.
3. Test correct/wrong/unassigned QR/barcodes, QR → Face Wash ordering, camera denial/errors, backgrounding, audio-gain restoration and Stop Test at every stage. Confirm ordinary alarms retain their challenge guards and continuous ten-second emergency hold.
4. Cancel during receiver delivery, double-tap startup, restart/kill JavaScript while ringing, allow expiry with the phone locked, change the clock, and let a real alarm/timer arrive during a test. Test callbacks/expiry must never stop the real occurrence.
5. Verify successful native compilation/gesture unit cases and standard alarm, snooze, repeat, timer, notification and reboot regressions before release readiness is claimed.

References: [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/), [Expo Modules API](https://docs.expo.dev/modules/module-api/), [Android AudioManager](https://developer.android.com/reference/android/media/AudioManager), [PowerManager](https://developer.android.com/reference/android/os/PowerManager), [battery settings](https://developer.android.com/reference/android/provider/Settings#ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).
