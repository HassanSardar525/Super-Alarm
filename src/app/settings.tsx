import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button, Divider, IconButton, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { Screen, Header, Card, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { isPreview, nativeAlarm } from '@/native/AlarmClockModule';
import type { ThemeMode } from '@/types';
import { router } from 'expo-router';
import { isFaceWashValidated } from '@/features/face-wash/config';
export default function Settings() {
  const app = useApp(),
    theme = useTheme();
  const [permissions, setPermissions] = useState({
    exact: false,
    full: false,
    notifications: false,
  });
  const [scheduled, setScheduled] = useState<string[]>([]);
  const check = useCallback(async () => {
    if (!nativeAlarm) return;
    const [exact, full, notifications, ids] = await Promise.all([
      nativeAlarm.canScheduleExactAlarms(),
      nativeAlarm.canUseFullScreenIntent(),
      nativeAlarm.notificationsAllowed(),
      nativeAlarm.getScheduledAlarmIds(),
    ]);
    setPermissions({ exact, full, notifications });
    setScheduled(ids);
  }, []);
  useEffect(() => {
    void Promise.resolve().then(check).catch(reportError);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check().catch(reportError);
    });
    return () => sub.remove();
  }, [check]);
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
      <Card>
        <View style={styles.row}>
          <IconButton icon="alarm-check" iconColor={theme.colors.primary} style={{ margin: 0 }} />
          <Text variant="titleMedium">Alarm reliability</Text>
        </View>
        {isPreview ? (
          <>
            <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 23 }}>
              Expo Go cannot load the native alarm engine. Alarm tests ring while this app is open.
              For alarms with the phone locked, install the Android development build.
            </Text>
            <Button mode="outlined" onPress={() => router.push('/alarm/new')}>
              Create a preview alarm
            </Button>
          </>
        ) : (
          <>
            {[
              {
                title: 'Precise alarms',
                text: 'Triggers your alarms at the exact time you choose.',
                allowed: permissions.exact,
                request: () => nativeAlarm!.requestExactAlarmPermission(),
              },
              {
                title: 'Full-screen alarms',
                text: 'Lets the ringing screen appear when your phone is locked. Without it, use the alarm notification.',
                allowed: permissions.full,
                request: () => nativeAlarm!.requestFullScreenIntentPermission(),
              },
              {
                title: 'Notifications',
                text: 'Shows ringing alarms and timer completion. Required before enabling alarms.',
                allowed: permissions.notifications,
                request: () => nativeAlarm!.requestNotificationPermission(),
              },
            ].map((item) => (
              <View key={item.title} style={{ gap: 8 }}>
                <Divider />
                <View style={styles.row}>
                  <Text variant="titleSmall" style={{ flex: 1 }}>
                    {item.title}
                  </Text>
                  <Text style={{ color: item.allowed ? theme.colors.primary : theme.colors.error }}>
                    {item.allowed ? 'Allowed ✓' : 'Needs access'}
                  </Text>
                </View>
                <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 21 }}>
                  {item.text}
                </Text>
                {!item.allowed && (
                  <Button
                    mode="outlined"
                    onPress={() => {
                      void item.request().then(check).catch(reportError);
                    }}
                  >
                    Continue
                  </Button>
                )}
              </View>
            ))}
          </>
        )}
        <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 21, fontSize: 13 }}>
          Some phones, including Redmi and Xiaomi, restrict background activity. If alarms are
          delayed, check your phone’s background activity settings, notification access, and
          full-screen permissions. Force-stopping the app prevents alarms until it is opened again.
        </Text>
      </Card>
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
      {__DEV__ && (
        <Card>
          <Text variant="titleMedium">Developer tests</Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 21 }}>
            {isPreview
              ? 'Keep the app open. Test uses the first saved alarm and its real QR assignments.'
              : 'Test rings a separate occurrence using the first saved alarm’s QR assignments.'}
          </Text>
          <View style={styles.row}>
            {[10, 30].map((seconds) => (
              <Button
                key={seconds}
                mode="contained-tonal"
                disabled={!app.alarms.length}
                onPress={() => {
                  void app
                    .testAlarm(seconds, app.alarms[0].id)
                    .then(() => router.replace('/'))
                    .catch(reportError);
                }}
              >
                Ring in {seconds}s
              </Button>
            ))}
          </View>
          {nativeAlarm && (
            <>
              <Button
                onPress={() => {
                  void check().catch(reportError);
                }}
              >
                Refresh permissions & schedules
              </Button>
              <Text selectable style={{ color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
                Scheduled IDs: {scheduled.join(', ') || 'None'}
              </Text>
            </>
          )}
        </Card>
      )}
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
