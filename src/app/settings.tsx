import { View } from 'react-native';
import { Button, IconButton, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { Screen, Header, Card, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { AlarmReadinessCard } from '@/components/AlarmReadinessCard';
import { AlarmTestControls } from '@/components/AlarmTestControls';
import type { ThemeMode } from '@/types';
import { router } from 'expo-router';
import { isFaceWashValidated } from '@/features/face-wash/config';
export default function Settings() {
  const app = useApp(),
    theme = useTheme();
  return (
    <Screen scroll>
      <Header title="Settings" back />
      <Card>
        <Text variant="titleMedium">Appearance</Text>
        <SegmentedButtons
          value={app.mode}
          onValueChange={(mode) => {
            void app.setMode(mode as ThemeMode).catch(reportError);
          }}
          buttons={[
            { value: 'system', label: 'System', icon: 'theme-light-dark' },
            { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
            { value: 'dark', label: 'Dark', icon: 'weather-night' },
          ]}
        />
      </Card>
      <AlarmReadinessCard />
      <AlarmTestControls />
      <Card>
        <Text variant="titleMedium">Face Wash Detection</Text>
        <Text>
          {isFaceWashValidated(app.faceWashCapability)
            ? '✓ Tested successfully on this device'
            : 'Test detection before enabling Face Wash Challenge for an alarm.'}
        </Text>
        <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 23 }}>
          Detects face-washing motions entirely on your device. Camera footage is not saved or
          uploaded. Requires an Android development or standalone build.
        </Text>
        <Button
          mode="contained-tonal"
          icon="tune"
          onPress={() => router.push('/face-wash/settings')}
        >
          Detection settings
        </Button>
        <Button
          mode="outlined"
          icon="camera-outline"
          onPress={() => router.push({ pathname: '/face-wash/guide', params: { mode: 'test' } })}
        >
          {isFaceWashValidated(app.faceWashCapability) ? 'Test Again' : 'Test Detection'}
        </Button>
        <Button icon="book-open-outline" onPress={() => router.push('/face-wash/guide')}>
          View Guide
        </Button>
      </Card>
      <Card>
        <View style={styles.row}>
          <IconButton icon="shield-lock-outline" style={{ margin: 0 }} />
          <Text variant="titleMedium">Private by design</Text>
        </View>
        <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 23 }}>
          Everything stays on your device. QR and barcode payloads are hashed with SHA-256; camera
          images are never saved. No accounts, ads, analytics, or remote APIs.
        </Text>
        <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant }}>
          Super Alarm · 1.0.0
        </Text>
      </Card>
    </Screen>
  );
}
