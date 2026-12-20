import { useColorScheme, View } from 'react-native';
import {
  Button,
  IconButton,
  Icon,
  TouchableRipple,
  SegmentedButtons,
  Text,
  useTheme,
} from 'react-native-paper';
import { Screen, Header, Card, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { AlarmReadinessCard } from '@/components/AlarmReadinessCard';
import { AlarmTestControls } from '@/components/AlarmTestControls';
import type { ThemeMode } from '@/types';
import { router } from 'expo-router';
import { makeTheme } from '@/theme';
import { PALETTES, readPalette, type Palette } from '@/theme/colors';
import { useSystemColors } from '@/theme/useSystemColors';
import { isFaceWashValidated } from '@/features/face-wash/config';
export default function Settings() {
  const app = useApp(),
    theme = useTheme();
  const systemTones = useSystemColors(useColorScheme());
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
        <View accessibilityRole="radiogroup">
          {Object.entries(PALETTES).map(([id, label]) => {
            const preview = makeTheme(theme.dark, id as Palette, systemTones).colors;
            return (
              <TouchableRipple
                key={id}
                accessibilityRole="radio"
                aria-checked={app.palette === id}
                accessibilityLabel={label}
                onPress={() => void app.setPalette(readPalette(id)).catch(reportError)}
              >
                <View style={[styles.row, { minHeight: 48, paddingHorizontal: 8, gap: 12 }]}>
                  <View
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{
                      width: 30,
                      height: 24,
                      flexDirection: 'row',
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: theme.colors.outline,
                      borderRadius: 8,
                    }}
                  >
                    <View style={{ flex: 1, backgroundColor: preview.primary }} />
                    <View style={{ flex: 1, backgroundColor: preview.primaryContainer }} />
                  </View>
                  <Text style={{ flex: 1 }}>{label}</Text>
                  <Icon
                    source={app.palette === id ? 'radiobox-marked' : 'radiobox-blank'}
                    color={
                      app.palette === id ? theme.colors.primary : theme.colors.onSurfaceVariant
                    }
                    size={22}
                  />
                </View>
              </TouchableRipple>
            );
          })}
        </View>
        <Text style={{ color: theme.colors.onSurfaceVariant }}>
          {systemTones
            ? 'Material You uses your Android wallpaper colors.'
            : 'Material You uses Purple when Android wallpaper colors are unavailable.'}
        </Text>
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
