import type { ExpoConfig } from 'expo/config';

const compact = process.env.EAS_BUILD_PROFILE === 'preview-arm64';

const config: ExpoConfig = {
  name: 'Super Alarm',
  slug: 'super-alarm',
  owner: 'hassansardardev',
  extra: { eas: { projectId: '1bad7aac-851f-4a1d-b6fb-08752c7610ab' } },
  version: '1.0.0',
  scheme: 'superalarm',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'com.superalarm.clock',
    allowBackup: false,
    permissions: ['android.permission.CAMERA'],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      ...(['production', 'preview', 'preview-arm64'].includes(process.env.EAS_BUILD_PROFILE ?? '')
        ? ['android.permission.INTERNET']
        : []),
    ],
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#121316' },
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/adaptive-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: '#f6f8f5',
        dark: { backgroundColor: '#121316' },
      },
    ],
    'expo-asset',
    [
      'expo-camera',
      {
        cameraPermission:
          'Scan QR codes and barcodes, and detect wake-up challenge movements on this device. Camera footage is never saved or uploaded.',
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission: false,
        recordAudioAndroid: false,
        enableBackgroundPlayback: false,
        enableBackgroundRecording: false,
      },
    ],
    './plugins/with-alarm-clock',
    ...(compact ? ['./plugins/with-compact-apk'] : []),
  ],
  experiments: { typedRoutes: true },
};
export default config;
