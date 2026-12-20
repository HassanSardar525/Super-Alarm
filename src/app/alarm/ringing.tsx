import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { Screen, ClockDisplay, Pill } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { useTick } from '@/hooks/useTick';
import { StopAlarmTest } from '@/components/StopAlarmTest';
export default function Ringing() {
  const app = useApp(),
    theme = useTheme(),
    now = useTick();
  const [busy, setBusy] = useState(false);
  const alarm = app.activeAlarm;
  const timer = app.activeId === '__timer__';
  const washRequired = app.dismissStage === 'face_wash_required';
  const names = app.activeCodes
    .filter((q) => alarm?.qrIds.includes(q.id))
    .map((q) => q.name)
    .join(' or ');
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);
  const act = (action: () => Promise<void>) => {
    setBusy(true);
    void action()
      .then(() => router.replace('/'))
      .catch(reportError)
      .finally(() => setBusy(false));
  };
  return (
    <Screen>
      <StopAlarmTest expectedId={app.activeId} />
      {app.emergencyAvailable && (
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12 }}>
          <IconButton
            icon="dots-vertical"
            accessibilityLabel="Emergency dismissal"
            onPress={() => router.push('/alarm/emergency')}
          />
        </View>
      )}
      <View
        style={{ flex: 1, padding: 28, justifyContent: 'center', alignItems: 'center', gap: 18 }}
      >
        <IconButton
          icon={timer ? 'timer-sand-complete' : 'alarm'}
          size={50}
          iconColor={theme.colors.primary}
          style={{
            backgroundColor: theme.colors.secondaryContainer,
            width: 96,
            height: 96,
            borderRadius: 48,
          }}
        />
        <ClockDisplay
          hour={new Date(now).getHours()}
          minute={new Date(now).getMinutes()}
          size={86}
        />
        <Text variant="headlineSmall" style={{ textAlign: 'center' }}>
          {timer ? 'Timer finished' : (alarm?.label ?? 'Alarm ringing')}
        </Text>
        <Text style={{ color: theme.colors.onSurfaceVariant }}>
          {new Date(now).toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </Text>
        {!!alarm?.qrRequired && (
          <>
            <View style={{ marginTop: 28 }}>
              <Pill label="SCAN REQUIRED" />
            </View>
            <Text
              style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant, lineHeight: 24 }}
            >
              Scan {names || 'your assigned QR'} to start your day.
            </Text>
          </>
        )}
      </View>
      <View style={{ padding: 24, paddingBottom: 40, gap: 12 }}>
        <Button
          mode="contained"
          icon={washRequired ? 'camera-outline' : alarm?.qrRequired ? 'qrcode-scan' : 'check'}
          contentStyle={{ height: 60 }}
          loading={busy}
          disabled={busy || !app.activeOccurrence}
          onPress={() =>
            washRequired
              ? router.push('/alarm/face-wash')
              : alarm?.qrRequired
                ? router.push('/qr/scan')
                : act(() =>
                    app.stopActive('normal', app.activeId ?? undefined, app.activeOccurrence),
                  )
          }
        >
          {washRequired
            ? 'Continue wake-up challenge'
            : alarm?.qrRequired
              ? alarm.faceWashEnabled
                ? 'Scan code to continue'
                : 'Scan code to stop'
              : timer
                ? 'Stop timer'
                : 'Dismiss alarm'}
        </Button>
        {alarm?.snoozeEnabled && (
          <Button
            disabled={busy}
            contentStyle={{ height: 48 }}
            onPress={() => act(app.snoozeActive)}
          >
            Snooze {alarm.snoozeMinutes} min
          </Button>
        )}
      </View>
    </Screen>
  );
}
