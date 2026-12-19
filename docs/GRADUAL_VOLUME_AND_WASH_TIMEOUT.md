# Snooze, gradual volume, and timed Face Wash

The same native timeout now also handles the 45-second exercise window. See [Wake-up challenges](WAKE_UP_CHALLENGES.md).


## Branch and checkpoint

Existing readiness/test-alarm work was reviewed and checkpointed as `e520cdddd4feb43b03966dad1c13467ecea33208` before starting `codex/gradual-volume-wash-timeout`. Credentials, generated exports, build outputs, `Face wash detection testing/`, and `stitch_qr_alarm_app_ui/` were excluded. Changes stay within the application workspace. SDK 57 is retained; no EAS build was queued.

## User behavior

- Snooze already existed. Keep its per-alarm switch and 5/10/15-minute choices in the editor, and its button on the ringing screen. Snoozing clears wash progress, schedules a new ringing occurrence and requires the assigned scan again. Diagnostic tests continue to disable snooze.
- **Gradually increase volume** is an optional per-alarm switch, initially OFF. When ON, initial and snoozed ringing rise from 20% playback gain to 100% over 30 seconds. The phone's alarm-stream volume remains the upper limit; system volume and DND are unchanged. Vibration follows the alarm's existing setting.
- A correct assigned QR/barcode starts a fixed **20-second silent Face Wash window**, including camera startup and positioning. Sound and vibration pause temporarily; the alarm remains active. The screen displays seconds remaining and the snapshotted required-motion count.
- Complete the motions before expiry to dismiss. At expiry, restore normal playback gain immediately (without another ramp), restore configured vibration, release the camera, reset progress and require a fresh scan. Repeated scan callbacks cannot renew an active deadline.
- Back, backgrounding, permission failure and camera errors end the silent window early and restore ringing. A new JS runtime or recreated native service also requires a fresh scan. Each explicit rescan can start a new window.
- Emergency dismissal retains the continuous ten-second hold. Stop Test remains available throughout diagnostic ringing, scanning and washing. A diagnostic occurrence still expires independently after two minutes.
- Standalone **Test Detection** remains separate from timed alarm attempts. Its existing capability validation, camera retries and motion rules remain intact. Geometry/model validation has not changed, so its validation version is unchanged.

Expo Go/web retain the explicitly labeled foreground alarm preview and can exercise the volume option. Face Wash requires the updated Android native build. Nothing records or uploads camera frames; this recognizes motions, not water or cleanliness.

## Persistence and native ownership

SQLite migration 5 adds `alarms.gradual_volume INTEGER NOT NULL DEFAULT 0 CHECK(gradual_volume IN (0,1))`. Repository reads/upserts, editor drafts, native JSON and isolated test snapshots carry the flag. Old native JSON and old test snapshots default it to false. Existing records, assigned-code hashes, snooze settings, repeat days and ringtone choices are preserved.

Native scheduling also carries `faceWashEnabled`. Each ringing occurrence gets a native UUID distinct from its saved alarm ID; snoozes/repeats generate fresh occurrence identities. Reconciliation upgrades playback metadata without replacing a native snooze/recurrence trigger timestamp.

Typed module operations are `getFaceWashState()`, `beginFaceWashAttempt(alarmId, occurrenceId, token)`, `completeFaceWashAttempt(...)`, and `abortFaceWashAttempt(...)`. State includes the active occurrence and optional attempt token with remaining milliseconds. The old renewable `setFaceWashQuiet` API is removed. JavaScript verifies assigned hashes before beginning and snapshots saved tuning. Completion uses the dedicated operation rather than a later generic alarm stop.

`FaceWashAttempts` persists one bounded attempt in native private preferences, using `SystemClock.elapsedRealtime()` for its deadline. A 100ms service watchdog, a distinct non-exported AlarmManager timeout receiver, and a bounded partial wake lock support native expiry without JavaScript. Timeout PendingIntents include occurrence/attempt identity and cannot replace source, snooze or repeat schedules. A single shared lock serializes completion, expiry, test cleanup and occurrence mutation. Completion at or after the deadline is rejected; old completions, aborts and timeout deliveries cannot affect a newer attempt.

Silence takes precedence over the volume ramp. An attempted wash marks that occurrence for normal-gain retry, including immediate aborts. The service cancels its vibration during silence and restarts it only when configured. Gain/timeout callbacks and wake locks are cleaned on stop/snooze/expiry; service recreation discards silence and restores ringing. System volume is never changed. Ringtone fallback and audio focus/player cleanup remain in place.

## Commands and verification

| Command | Purpose and result |
| --- | --- |
| `git diff --check`, `git diff`, `git status --short` | Review existing changes and confirm whitespace/scope before checkpointing and at delivery. |
| `git add -- <application paths>`; `git commit -m "Checkpoint alarm readiness and isolated test alarms"` | Preserve the preceding feature work while excluding unrelated folders and build output. |
| `git switch -c codex/gradual-volume-wash-timeout` | Isolate this feature on its own branch. |
| `npx prettier --write <changed JS/TS files>` | Format only the modified JavaScript/TypeScript files. |
| `npx expo lint` | Check lint/React-hook correctness. Passed after correcting hook/ref usage. |
| `npx tsc --noEmit` | Check TypeScript interfaces and call sites. Passed. |
| `npm test` | Run domain tests. All 50 passed, including gain timing, snapshot compatibility and attempt identity. |
| `python tests/database_test.py` | Exercise the actual migration/upsert SQL. All 12 passed, including defaults, constraints, updates and existing-data preservation. No app Python runtime is introduced. |
| `npx expo export --platform web --output-dir dist/gradual-wash-web` | Produce the production browser bundle used by integration checks. Passed. |
| `node scripts/readiness-qa.cjs dist/gradual-wash-web` | Verify default/persisted volume and snooze controls; actual foreground player gain at start/15s/30s; diagnostic countdown/cancel/restart/expiry/isolation; QR matching, camera cleanup, real-alarm preemption and themes. Passed. |
| `node scripts/face-wash-settings-qa.cjs dist/gradual-wash-web` | Verify detection-settings persistence, ranges, reset, test routing and themed Back backgrounds. Passed. |
| `node scripts/customization-qa.cjs dist/gradual-wash-web` | Verify actual QR/EAN-13 pixels, duplicate/assigned matching, guide cancellation, draft preservation and theme navigation. Passed. |
| `node scripts/check-icons.cjs` | Validate Material icon names against the installed glyph set. Passed. |
| `npx expo export --platform android --output-dir dist/gradual-wash-android` | Verify Android JavaScript bundling. Passed; this does **not** compile Kotlin or create an APK. |
| `node node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js resolve --platform android --json` | Confirm discovery of both local Android modules. Passed. |

Direct invocations of the same local CLI scripts with the existing Node 24 runtime were also used because this machine's system `npx` starts Node 20. The runtime is `C:\Users\Optane\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`; examples are `& '<runtime>' node_modules/expo/bin/cli lint` and `& '<runtime>' node_modules/typescript/bin/tsc --noEmit`. No system runtime, dependency or SDK upgrade was performed. Browser checks wait for an alarm's disabled state to finish saving before reloading, avoiding a test race with asynchronous persistence.

## Native and phone checks still required

This machine has no JDK, Android SDK, Gradle cache, Kotlin compiler or ADB. Native compilation and Android execution are **unverified**. Added JUnit cases in `FaceWashWindowTest.kt` cover exact deadline boundaries, stale occurrence/attempt rejection, fresh-attempt completion, ramp bounds and silence precedence; they have not been run here. Existing native gesture tests must also run. After generating the Android project through Expo in a toolchain-enabled environment, run `:expo-alarm-clock:testDebugUnitTest`, `:expo-face-wash:testDebugUnitTest` and `:app:assembleDebug` with the generated Gradle wrapper. Never edit generated native project files by hand.

Install a new Android development/standalone build and check:

1. OFF means normal volume; ON rises over 30 seconds for selected, system-default and fallback tones. Verify snooze, repeated alarms and reboot restoration preserve the option and schedules.
2. An unassigned code never starts silence. A correct QR/barcode pauses both sound and vibration, starts the visible 20-second deadline immediately and retains configured required motions.
3. Complete just before expiry; then try completing at/after expiry. Only timely completion dismisses. Let multiple attempts expire and verify each requires a fresh scan, fresh progress and immediate normal-gain ringing.
4. Exercise Back, app background/lock, denied/revoked camera permission, camera initialization/inference failure, JS stall/restart and native service recreation. Confirm camera cleanup, ringing recovery and no prolonged silent state.
5. Deliver stale success/abort/timeout callbacks after a new attempt, snooze, queued alarm and new same-alarm occurrence. They must not stop or mute the new occurrence. Confirm diagnostic expiry/Stop Test never changes the source alarm or stops a real alarm.
6. Use the emergency hold throughout failure/expiry paths; verify continuous-hold behavior, sound/vibration/focus cleanup and dark/light transitions.

Passing source/browser checks does not establish native alarm reliability. No APK was generated or uploaded by this implementation.
