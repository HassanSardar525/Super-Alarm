This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Wake-up challenges

Read [the extension guide](docs/ADDING_A_CHALLENGE.md) before adding a movement. Treat the TypeScript catalog, SQLite checks, Kotlin detector and alarm configuration as a single persisted contract. Use [the contributor checks](CONTRIBUTING.md) and include a version-6 upgrade test. The on-device camera test must succeed for the chosen movement before enabling it.

## Face Wash Challenge

- Read `docs/FACE_WASH_DETECTION.md` before changing dismissal, detection or camera ownership. The Android implementation lives in this repository. Python is for local tests only.
- Android pose processing lives in `modules/expo-face-wash/` using CameraX and ML Kit's bundled base STREAM_MODE detector. Send progress events, never frames, across the bridge; save/upload no camera data.
- Preserve test-before-enable, QR → Face Wash ordering, occurrence-scoped dismissal guards, confidence/dwell/hysteresis checks, throttled inference and resource cleanup on success/error/blur/background.
- Tuning defaults/ranges are centralized in `src/features/face-wash/config.ts` and editable in Settings. Persist `faceWashConfig` in `app_state`; tests and alarm sessions must both snapshot these saved values, including the required-motion count. Release must stay at least 0.05 above touch. Bump the model/gesture validation version after material behavior changes.
- Never permanently stop a Face Wash alarm on QR success alone. Pause sound and vibration for a fixed native window (20 seconds for Face Wash, 45 for exercises). Restore ringing on interruption or timeout and require a fresh scan. Preserve the optional continuous ten-second emergency hold and occurrence-scoped camera failure recovery.
- Migration 3 preserves existing alarms and defaults this feature OFF. Extend migrations without wiping data. Run domain/SQLite tests alongside lint/typecheck, and run native gesture tests/build plus physical-device checks before claiming release readiness.
