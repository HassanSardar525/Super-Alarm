![Super Alarm — Scan a code. Get moving. An Android alarm with wake-up challenges that work offline.](docs/images/super-alarm.png)

# Super Alarm

Put a barcode on the coffee tin or a QR code on the bathroom mirror. When the alarm rings, walk over and scan it. Want another reason to stay up? Add a few squats, arm raises, jumping jacks, or face-washing motions.

**[Build for Android](docs/EAS_APK_BUILD.md) · [Add a challenge with your agent](docs/ADDING_A_CHALLENGE.md) · [Contribute](CONTRIBUTING.md) · [MIT license](LICENSE)**

| Set a routine | Choose a code | Learn the movement |
|:---:|:---:|:---:|
| ![Alarm set for 7 AM on weekdays, linked to the soap bottle](docs/images/alarm.png) | ![Saved mirror QR and soap bottle barcode](docs/images/library.png) | ![Side-on squat illustration and camera positioning guide](docs/images/squats.png) |

*Screens from the web preview. Android builds provide motion detection, phone ringtones and background alarms.*

## Try your first alarm

1. Open **QR & Barcodes** and scan something you can reach in the morning. Give it a recognizable name.
2. Create an alarm, select the code, and choose a **Wake-up Challenge**. Choose **None** for scan-only dismissal. You can also turn off scanning for a standard alarm.
3. Follow the positioning guide and pass the camera test. Save the alarm, then open **Settings → Test alarm now** to try the complete routine without changing your schedule.

| Challenge | What counts as one rep | Default | Time after scanning |
|---|---|---:|---:|
| Face Wash | Move a hand to your face and away | 3 | 20 sec |
| Arm Raises | Raise both hands overhead and lower them | 5 | 45 sec |
| Squats | Lower your hips and stand up, viewed from the side | 5 | 45 sec |
| Jumping Jacks | Spread your feet with hands overhead, then return | 10 | 45 sec |

Sound and vibration pause as soon as the assigned code matches. If time runs out or you leave the challenge, the alarm rings again and requires a fresh scan. **Allow emergency dismissal** is an opt-in setting for new alarms. Android also offers the ten-second hold after two confirmed camera failures in the same alarm occurrence.

## What runs on your phone

- **Private by design.** The Android app runs pose detection offline using CameraX and ML Kit. Camera frames stay in memory. Saved tags contain a name, format and hash of the scanned text, so you can match a code without storing the original text.
- **A different routine for each alarm.** Choose a ringtone, repeat days, vibration, a 30-second volume rise and a 5-, 10- or 15-minute snooze. A timer and stopwatch are also included.
- **Check before bedtime.** Open **Settings → Alarm reliability** to review permissions, alarm volume and battery restrictions. Test a locked-screen alarm on your own phone. Delivery depends on Android and manufacturer settings.

In **Settings → Appearance**, choose a color palette and keep light, dark or system mode. Mint is the default. Material You follows Android’s wallpaper colors when available and uses Purple on other devices.

## Run from source

Use Node.js 24.3+ (24.x) and npm. From the repository root, start a browser preview with these commands.

```sh
npm ci
npm run web
```

For the full Android experience, connect an Android device with USB debugging enabled and set up the Android SDK and JDK. Then run `npx expo run:android`. For a standalone APK without a local Android toolchain, follow the [EAS build guide](docs/EAS_APK_BUILD.md).

The signed ARM64 test build at `5bff315` measured **64.17 MB**. The universal APK supports additional processor types. Expo Go with SDK 57 and the browser support foreground previews. Rebuild the Android app after native changes.

## Build your own challenge

Have an idea like a seated knee lift or a push-up? Start with the [copyable agent prompt and worked example](docs/ADDING_A_CHALLENGE.md). It covers camera positioning, counting rules, database upgrades and how to test a contribution.

| For more detail | Guide |
|---|---|
| How the app schedules and restores alarms | [Architecture and permissions](docs/ARCHITECTURE.md) |
| Camera setup, motion rules and tuning | [Wake-up challenges](docs/WAKE_UP_CHALLENGES.md) · [Face Wash](docs/FACE_WASH_DETECTION.md) |
| Sounds, codes and timing | [Customization](docs/ALARM_CUSTOMIZATION.md) · [Snooze and volume](docs/GRADUAL_VOLUME_AND_WASH_TIMEOUT.md) |
| Test alarms and repair options | [Alarm readiness](docs/ALARM_READINESS_AND_TESTING.md) |
| Local development and pull requests | [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) |
