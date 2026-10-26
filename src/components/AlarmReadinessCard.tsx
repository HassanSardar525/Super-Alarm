import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { Camera } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { Button, Divider, Icon, Text, useTheme } from 'react-native-paper';
import { Card, styles } from './common';
import { useApp, reportError } from '../store/AppProvider';
import { nativeAlarm } from '../native/AlarmClockModule';
import {
  readinessRows,
  readinessSummary,
  type AlarmReadiness,
  type ReadinessRow,
} from '../features/alarms/readiness';

export function AlarmReadinessCard() {
  const app = useApp(),
    { colors } = useTheme();
  const [data, setData] = useState<AlarmReadiness | null>(null);
  const [camera, setCamera] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [fixing, setFixing] = useState<string | null>(null);
  const generation = useRef(0);
  const needsCamera = app.alarms.some((alarm) => alarm.enabled && alarm.qrRequired);
  const supported = typeof nativeAlarm?.getAlarmReadiness === 'function';
  const check = useCallback(async () => {
    const attempt = ++generation.current;
    setChecking(true);
    // Clear previous successes while querying so a failed refresh cannot show stale green checks.
    setData(null);
    setCamera(null);
    const results = await Promise.allSettled([
      supported ? nativeAlarm!.getAlarmReadiness() : Promise.resolve(null),
      needsCamera
        ? Camera.getCameraPermissionsAsync().then((permission) => permission.granted)
        : Promise.resolve(null),
    ]);
    if (attempt !== generation.current) return;
    setData(results[0].status === 'fulfilled' ? results[0].value : null);
    setCamera(results[1].status === 'fulfilled' ? results[1].value : null);
    setChecking(false);
  }, [supported, needsCamera]);
  useFocusEffect(
    useCallback(() => {
      void check();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void check();
      });
      return () => {
        generation.current++;
        sub.remove();
      };
    }, [check]),
  );
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const rows = readinessRows(data, needsCamera ? camera : 'unused');
  const summary = supported ? readinessSummary(rows) : 'Unavailable';
  const fix = async (row: ReadinessRow) => {
    setFixing(row.key);
    try {
      if (row.action === 'camera') {
        const permission = await Camera.getCameraPermissionsAsync();
        if (permission.canAskAgain) await Camera.requestCameraPermissionsAsync();
        else await Linking.openSettings();
      } else if (nativeAlarm) {
        if (row.action === 'exact') await nativeAlarm.requestExactAlarmPermission();
        else if (row.action === 'notifications') await nativeAlarm.requestNotificationPermission();
        else if (row.action === 'full') await nativeAlarm.requestFullScreenIntentPermission();
        else await nativeAlarm.openAlarmSettings(row.action);
      }
      await check();
    } catch (error) {
      reportError(error);
    } finally {
      setFixing(null);
    }
  };
  return (
    <Card>
      <View style={styles.row}>
        <Icon source="alarm-check" size={28} color={colors.primary} />
        <Text variant="titleMedium" style={{ flex: 1 }}>
          Alarm reliability
        </Text>
      </View>
      <Text variant="titleSmall" accessibilityLiveRegion="polite" testID="readiness-summary">
        {checking ? 'Checking…' : summary}
      </Text>
      {!supported ? (
        <Text style={{ color: colors.onSurfaceVariant, lineHeight: 22 }}>
          Phone readiness checks require the updated Android app. Expo Go, web, and iOS can only run
          a foreground alarm preview.
        </Text>
      ) : (
        rows.map((row) => {
          const passed = row.status === 'Checks passed';
          const color =
            row.status === 'Needs attention'
              ? colors.error
              : passed
                ? colors.primary
                : colors.onSurfaceVariant;
          return (
            <View key={row.key} style={{ gap: 8 }} testID={`readiness-${row.key}`}>
              <Divider />
              <View style={styles.row}>
                <Icon
                  source={
                    passed
                      ? 'check-circle-outline'
                      : row.status === 'Unavailable'
                        ? 'help-circle-outline'
                        : 'alert-circle-outline'
                  }
                  size={20}
                  color={color}
                />
                <Text variant="titleSmall" style={{ flex: 1 }}>
                  {row.title}
                </Text>
              </View>
              <Text style={{ color }} testID={`readiness-status-${row.key}`}>
                {checking ? 'Checking…' : row.status}
              </Text>
              <Text style={{ color: colors.onSurfaceVariant, lineHeight: 21 }}>{row.detail}</Text>
              {(!passed || row.key === 'volume') && (
                <Button
                  mode="outlined"
                  disabled={checking || fixing !== null}
                  loading={fixing === row.key}
                  onPress={() => void fix(row)}
                >
                  {row.actionLabel}
                </Button>
              )}
            </View>
          );
        })
      )}
      <Button
        icon="refresh"
        mode="contained-tonal"
        disabled={checking || fixing !== null}
        onPress={() => void check()}
      >
        Check again
      </Button>
      <Text style={{ fontSize: 12, color: colors.onSurfaceVariant, lineHeight: 20 }}>
        Passing these checks does not guarantee delivery. Redmi, Xiaomi, and other phones may have
        extra battery restrictions. Force-stopping the app prevents alarms until it is reopened.
      </Text>
    </Card>
  );
}
