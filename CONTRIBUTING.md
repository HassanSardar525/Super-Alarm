# Contributing to Super Alarm

For a new exercise, start with the [challenge guide and agent prompt](docs/ADDING_A_CHALLENGE.md). For alarm delivery or persistence changes, read the [architecture guide](docs/ARCHITECTURE.md). Coding agents should load [AGENTS.md](AGENTS.md).

## Local setup

Use Node.js 24.3+ (24.x), npm and Python 3 for SQLite tests. Install dependencies with `npm ci` and run `npm run web` for a browser preview. Use `npx expo install <package>` for SDK-compatible packages. Keep the lockfile in sync.

For native work, set up a JDK and the Android SDK, connect a phone and run `npx expo run:android`. Use `npm run start:dev` for subsequent JavaScript changes. Rebuild after Kotlin or config plugin edits. For a standalone build, see [EAS setup for forks](docs/EAS_APK_BUILD.md).

## Verification

Run from the project root. Set `python` to your Python 3 interpreter or use `python3` on platforms that provide it.

```sh
npm run check
python tests/database_test.py
```

The check script runs Expo lint, TypeScript, domain tests and icon validation. The database suite executes the app's SQL migrations and upsert against SQLite.

### Browser checks

Install Google Chrome or set `CHROME_PATH` to your browser executable. Export once, then run the suites sequentially. Some use the same local port.

```sh
npx expo export --platform web --output-dir dist/web
npm run test:browser
```

The runner generates synthetic QR codes inside ignored output folders, starts local preview servers and closes them when the tests finish. Run it with ports 8090, 8097 and 8098 free. These checks use real QR and barcode pixels in a simulated camera feed. Native Android audio, background behavior and pose detection require separate checks.

### Native checks

After Expo generates the Android project, run the following from `android/`. On Windows use `.\\gradlew.bat` in place of `./gradlew`.

```sh
./gradlew :expo-face-wash:testDebugUnitTest :expo-alarm-clock:testDebugUnitTest :app:assembleDebug
```

Exercise a saved alarm and **Test alarm now** on a physical phone. Include scan rejection, interruption, expiry, camera release, emergency hold and snooze. Check the [readiness checklist](docs/ALARM_READINESS_AND_TESTING.md#phone-checks) for scheduling changes.

## Submitting changes

Use a focused branch. Explain the user-visible change, how to reproduce it and what you tested. Include light and dark screenshots for UI changes and a migration test for stored data changes. Record outstanding phone checks explicitly. Keep credentials, APKs, generated projects, private tag contents and camera images out of commits.
