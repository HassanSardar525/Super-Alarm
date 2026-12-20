# Add a wake-up challenge

Start by describing what the front camera can see. A useful request says where to place the phone, which body parts matter, and when to count one repetition. This guide covers movements that fit the existing 45-second exercise window. Face Wash has its own gestures and a 20-second window.

## Copy this into your coding agent

Replace the bracketed fields. The defaults describe a possible push-up challenge.

```text
Add [Push-ups] as an optional wake-up challenge in Super Alarm.
Stable ID [push_ups]. Default [3] reps. Use the existing 1–10 rep control.
Phone setup [steady, side-on, with shoulder, elbow, wrist and hip in frame].
Start [arms extended in a plank]. Active [bend the elbow and lower the shoulder].
Count once [return to the starting position on the same side].
Ignore [holding still, head nods, one-frame dips, partial bends, lost joints
and switching sides mid-rep]. Explain how to get back into frame.

Read AGENTS.md, CONTRIBUTING.md, docs/ADDING_A_CHALLENGE.md and
docs/FACE_WASH_DETECTION.md first. Inspect the current source and migrations.
Implement the feature end to end, including the editor, illustrated guide,
mandatory live test, per-alarm storage, native schedule and test snapshots,
Kotlin classifier, prompts and progress. Reuse CameraX and the bundled ML Kit
model. Process frames on-device and pass only progress/status to JavaScript.
Append a migration that upgrades existing databases and preserves alarm IDs,
code assignments, constraints and triggers. Test upgrades and clean installs.

Preserve assigned-code matching, the fixed 45-second native window, occurrence
and attempt identity, timeout/rescan, camera cleanup, ten-second emergency
hold, and Stop Test. Add positive and negative tests, update the guides and
run the contributor checks. Report files changed, test results, assumptions
and device checks still needed. Leave publishing and cloud builds to me.
```

A movement that needs sound, equipment recognition, or a continuous hold may require a different detector or completion rule. Ask the agent to explain that change before implementing it.

## Worked example — push-ups

Push-ups are a proposed extension. The current exercises are Arm Raises, Squats and Jumping Jacks. For a push-up, start with the side-view logic used for Squats. Add the elbow landmarks to the camera adapter. Use the same visible side through a rep. Compare the angle at the elbow and shoulder height relative to the wrist, scaled by arm length. Check that the hip stays roughly aligned with the torso. Calibrate thresholds on real phones.

| Camera observation | Expected behavior |
|---|---|
| App starts with elbows bent | Wait for the extended starting pose |
| Stable extended arms → bent arms → extended arms | Count one rep |
| User holds the lower position or nods | Count zero additional reps |
| Wrist leaves the frame, then the other arm straightens | Discard the partial rep and prompt for framing |
| A completed rep arrives at the deadline | Reject it and require a fresh scan |

## Implementation map

1. **Catalog and setup.** Add a stable lowercase ID to [EXERCISES](../src/features/face-wash/challenges.ts). Supply a label, default reps, framing and movement instructions. The [editor](../src/components/AlarmEditor.tsx) generates its choices from this object. Add both poses in [the guide illustration](../src/components/FaceWashGuideIllustration.tsx). Check the [guide](../src/app/face-wash/guide.tsx), [test](../src/app/face-wash/test.tsx) and [session](../src/components/FaceWashSession.tsx). Verify Cancel preserves the draft and a different exercise cannot inherit validation. Version the validation key when changing recognition rules.
2. **Detector.** Add the matching ID to the Kotlin enum in [ExerciseGesture.kt](../modules/expo-face-wash/android/src/main/java/expo/modules/facewash/ExerciseGesture.kt). Branch explicitly in classification and prompts. The final branch currently assumes jumping jacks. Reuse the stable REST → ACTIVE → REST counter. Report MISSING when required joints lose confidence. Extend [FaceWashView.kt](../modules/expo-face-wash/android/src/main/java/expo/modules/facewash/FaceWashView.kt) only when extra landmarks are needed. Keep the same coordinate scale on both axes.
3. **Existing installations.** Migration 6 hardcodes allowed exercise IDs in a SQLite CHECK. Editing it alone leaves installed databases unable to save new IDs. Append a migration in [database/index.ts](../src/database/index.ts). For a table rebuild, preserve the alarm–code join rows before dropping the old parent because the foreign key cascades deletes. Recreate constraints, indexes and both QR triggers, restore assignments, then run `PRAGMA foreign_key_check`. Verify upgrade and fresh creation with [database_test.py](../tests/database_test.py). Check the [repository upsert](../src/database/repositories.ts) and paths for undo and rollback.
4. **Scheduling.** Update the native exercise allowlist in [AlarmConfig.kt](../modules/expo-alarm-clock/android/src/main/java/expo/modules/alarmclock/AlarmConfig.kt). The historical `faceWashEnabled` flag gates every camera challenge. With that flag set, an absent exercise means Face Wash. Check [native serialization](../src/features/alarms/native-config.ts), [isolated test snapshots](../src/features/alarms/test-session.ts) and [active attempts](../src/store/AppProvider.tsx). Never let an unknown exercise silently use a different detector.
5. **Alarm lifecycle.** [FaceWashAttempts.kt](../modules/expo-alarm-clock/android/src/main/java/expo/modules/alarmclock/FaceWashAttempts.kt) owns the deadline, starting at the assigned scan. Keep this token and deadline through camera startup. Repeated scans cannot extend it. Clear partial progress on timeout, Back, background, camera loss or snooze. Only the matching occurrence can complete. Keep standalone validation untimed and diagnostic alarms limited to two minutes.

## Evidence for a pull request

- Add synthetic landmark tests in [ExerciseGestureTest.kt](../modules/expo-face-wash/android/src/test/java/expo/modules/facewash/ExerciseGestureTest.kt). Exercise both the geometry and the counter, including low confidence, long frame gaps, jitter, and held poses.
- Test the new ID through a saved alarm, snooze, repeat, reboot and isolated alarm snapshot. Check that a scan-only alarm, Face Wash, existing exercises and disabled alarms survive migration.
- Extend [browser guide checks](../scripts/customization-qa.cjs) and follow [the verification commands](../CONTRIBUTING.md#verification). Record Android model, version, lighting, actual reps and counted reps. A simple example is “5 complete, 2 half reps, counter showed 5”. Include a guide screenshot with sample data. Keep camera footage private.
- Update [the challenge table](WAKE_UP_CHALLENGES.md) and [README](../README.md).
