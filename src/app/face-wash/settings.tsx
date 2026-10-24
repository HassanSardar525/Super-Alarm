import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { Card, Header, Screen, styles } from '@/components/common';
import { reportError, useApp } from '@/store/AppProvider';
import { showNotice } from '@/services/notices';
import {
  FACE_WASH_DEFAULTS,
  FACE_WASH_LIMITS,
  FACE_WASH_THRESHOLD_GAP,
  isFaceWashValidated,
  type FaceWashConfig,
} from '@/features/face-wash/config';

const controls = [
  {
    key: 'requiredCycles',
    label: 'Required motions',
    description: 'How many complete hand-to-face-and-away motions finish the challenge.',
    format: (value: number) => String(value),
  },
  {
    key: 'inferenceFps',
    label: 'Inference FPS',
    description: 'Camera checks each second. Lower values use less battery and processing power.',
    format: (value: number) => `${value} FPS`,
  },
  {
    key: 'touchThreshold',
    label: 'Touch threshold',
    description:
      'How close your hand must get to your face, relative to shoulder width. Lower values require a closer approach.',
    format: (value: number) => value.toFixed(2),
  },
  {
    key: 'releaseThreshold',
    label: 'Release threshold',
    description:
      'How far your hand must move away to complete a motion. Always at least 0.05 above the touch threshold.',
    format: (value: number) => value.toFixed(2),
  },
  {
    key: 'minNearFrames',
    label: 'Minimum near frames',
    description:
      'Consecutive camera checks with your hand near your face. Higher values require a longer pause.',
    format: (value: number) => String(value),
  },
  {
    key: 'cooldownMs',
    label: 'Cooldown',
    description:
      'Minimum time between accepted motions. Helps prevent one movement from counting twice.',
    format: (value: number) => `${(value / 1000).toFixed(1)}s`,
  },
] satisfies {
  key: keyof FaceWashConfig;
  label: string;
  description: string;
  format(value: number): string;
}[];

export default function FaceWashSettings() {
  const app = useApp(),
    theme = useTheme();
  const [saving, setSaving] = useState(false);
  const save = async (config: FaceWashConfig, resetting = false) => {
    setSaving(true);
    try {
      await app.setFaceWashConfig(config);
      if (resetting) showNotice({ message: 'Detection settings reset', icon: 'restore' });
    } catch (error) {
      reportError(error);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen scroll>
      <Header
        title="Face Wash Detection"
        back
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      />
      <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 23 }}>
        Tune the washing motions that work for you. Changes apply to your next test and all Face
        Wash alarms. Test detection after adjusting these settings.
      </Text>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.primary }}>
        {saving ? 'Saving…' : 'Saved on this device'}
      </Text>
      {controls.map(({ key, label, description, format }) => {
        const value = app.faceWashConfig[key];
        const limits = FACE_WASH_LIMITS[key];
        const min =
          key === 'releaseThreshold'
            ? Math.max(limits.min, app.faceWashConfig.touchThreshold + FACE_WASH_THRESHOLD_GAP)
            : limits.min;
        const max =
          key === 'touchThreshold'
            ? Math.min(limits.max, app.faceWashConfig.releaseThreshold - FACE_WASH_THRESHOLD_GAP)
            : limits.max;
        const adjust = (direction: number) => {
          const next = Number(
            Math.min(max, Math.max(min, value + direction * limits.step)).toFixed(2),
          );
          void save({ ...app.faceWashConfig, [key]: next });
        };
        return (
          <Card key={key}>
            <Text variant="titleMedium">{label}</Text>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <IconButton
                icon="minus"
                mode="outlined"
                accessibilityLabel={`Decrease ${label}`}
                disabled={saving || value <= min + 0.00001}
                onPress={() => adjust(-1)}
              />
              <Text
                variant="headlineSmall"
                testID={`face-wash-value-${key}`}
                style={{ color: theme.colors.primary, fontVariant: ['tabular-nums'] }}
              >
                {format(value)}
              </Text>
              <IconButton
                icon="plus"
                mode="outlined"
                accessibilityLabel={`Increase ${label}`}
                disabled={saving || value >= max - 0.00001}
                onPress={() => adjust(1)}
              />
            </View>
            <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
              {description}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
              Range: {format(Number(min.toFixed(2)))} – {format(Number(max.toFixed(2)))}
            </Text>
          </Card>
        );
      })}
      <Button
        mode="outlined"
        icon="restore"
        disabled={saving}
        onPress={() => {
          void save({ ...FACE_WASH_DEFAULTS }, true);
        }}
      >
        Reset to Defaults
      </Button>
      <Button
        mode="contained"
        icon="camera-outline"
        disabled={saving}
        onPress={() => router.push({ pathname: '/face-wash/guide', params: { mode: 'test' } })}
      >
        {isFaceWashValidated(app.faceWashCapability) ? 'Test Again' : 'Test Detection'}
      </Button>
      <Button icon="book-open-outline" onPress={() => router.push('/face-wash/guide')}>
        View Guide
      </Button>
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, lineHeight: 20 }}>
        Detection checks motion, not water. Camera footage stays on your phone and is never saved or
        uploaded.
      </Text>
    </Screen>
  );
}
