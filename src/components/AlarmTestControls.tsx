import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import { ScrollView } from 'react-native';
import { Card } from './common';
import { useApp, reportError } from '../store/AppProvider';
import { nativeAlarm } from '../native/AlarmClockModule';
import { clockParts } from '../utils/time';
import { useTick } from '../hooks/useTick';

export function AlarmTestControls() {
  const app = useApp(),
    { colors } = useTheme(),
    now = useTick(250, app.testSession !== null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false);
  const selected = app.alarms.find((alarm) => alarm.id === selectedId) ?? app.alarms[0];
  const session = app.testSession;
  const nativeSupported = !nativeAlarm || typeof nativeAlarm.startTestAlarm === 'function';
  const label = (alarm: typeof selected) => {
    const parts = clockParts(alarm.hour, alarm.minute, false);
    return `${alarm.label} · ${parts.time} ${parts.period}`;
  };
  const start = async (seconds = 3) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await app.testAlarm(seconds, selected.id);
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <Text variant="titleMedium">Test your alarm</Text>
      <Text style={{ color: colors.onSurfaceVariant, lineHeight: 22 }}>
        Try the saved sound, vibration, and scan/Face Wash challenges. Your saved alarm and its
        schedule stay unchanged. Tests stop automatically after two minutes; snooze is disabled.
      </Text>
      {!nativeAlarm && (
        <Text style={{ color: colors.onSurfaceVariant, lineHeight: 22 }}>
          Foreground preview only: keep this app open. Uses the preview chime. Native background
          alarms and Face Wash need an Android build.
        </Text>
      )}
      {!nativeSupported && (
        <Text>Install the updated Android build to use isolated alarm tests.</Text>
      )}
      {session ? (
        <>
          <Text variant="titleSmall" accessibilityLiveRegion="polite" testID="alarm-test-countdown">
            {session.triggerAt > now
              ? `Test starts in ${Math.ceil((session.triggerAt - now) / 1000)}s`
              : 'Test alarm is starting…'}
          </Text>
          <Text>{session.alarm.label}</Text>
          <Button
            mode="outlined"
            disabled={busy}
            onPress={() => {
              setBusy(true);
              void app
                .stopTest(session.id)
                .catch(reportError)
                .finally(() => setBusy(false));
            }}
          >
            Cancel test
          </Button>
        </>
      ) : !selected ? (
        <Button mode="outlined" onPress={() => router.push('/alarm/new')}>
          Create alarm
        </Button>
      ) : (
        <>
          <Button
            icon="chevron-down"
            mode="outlined"
            accessibilityLabel="Choose alarm to test"
            disabled={busy}
            onPress={() => setMenu(true)}
          >
            {label(selected)}
          </Button>
          <Portal>
            <Dialog visible={menu} onDismiss={() => setMenu(false)}>
              <Dialog.Title>Choose alarm to test</Dialog.Title>
              <Dialog.ScrollArea>
                <ScrollView style={{ maxHeight: 320 }}>
                  {app.alarms.map((alarm) => (
                    <Button
                      key={alarm.id}
                      icon={alarm.id === selected.id ? 'check-circle-outline' : 'alarm'}
                      mode={alarm.id === selected.id ? 'contained-tonal' : 'text'}
                      style={{ marginVertical: 6 }}
                      onPress={() => {
                        setSelectedId(alarm.id);
                        setMenu(false);
                      }}
                    >
                      {label(alarm)}
                    </Button>
                  ))}
                </ScrollView>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={() => setMenu(false)}>Cancel</Button>
              </Dialog.Actions>
            </Dialog>
          </Portal>
          <Button
            icon="alarm-check"
            mode="contained"
            loading={busy}
            disabled={busy || !!app.activeId || !nativeSupported}
            onPress={() => void start()}
          >
            Test alarm now
          </Button>
          {__DEV__ && (
            <Button
              disabled={busy || !!app.activeId || !nativeSupported}
              onPress={() => void start(10)}
            >
              Ring in 10s
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
