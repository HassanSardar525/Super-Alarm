import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Pressable, View } from 'react-native';
import { Button, ProgressBar, Text, useTheme } from 'react-native-paper';
import { Redirect, router, useIsFocused } from 'expo-router';
import { Screen, Header, Card } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { success } from '@/services/feedback';
export default function Emergency() {
  const app = useApp();
  const focused = useIsFocused();
  if (!app.activeId || !app.activeOccurrence || !app.emergencyAvailable)
    return <Redirect href={app.activeId ? '/alarm/ringing' : '/'} />;
  return focused ? (
    <EmergencyHold key={app.activeOccurrence} id={app.activeId} occurrence={app.activeOccurrence} />
  ) : null;
}

function EmergencyHold({ id, occurrence }: { id: string; occurrence: string }) {
  const app = useApp();
  const theme = useTheme();
  const [progress, setProgress] = useState(0),
    [busy, setBusy] = useState(false);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null),
    start = useRef(0);
  const cancel = () => {
    if (interval.current) clearInterval(interval.current);
    interval.current = null;
    start.current = 0;
    setProgress(0);
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') cancel();
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      cancel();
      router.replace('/alarm/ringing');
      return true;
    });
    return () => {
      if (interval.current) clearInterval(interval.current);
      sub.remove();
      back.remove();
    };
  }, []);
  const hold = () => {
    if (busy || interval.current || AppState.currentState !== 'active') return;
    start.current = performance.now();
    interval.current = setInterval(() => {
      if (AppState.currentState !== 'active') {
        cancel();
        return;
      }
      const fraction = Math.min(1, (performance.now() - start.current) / 10000);
      setProgress(fraction);
      if (fraction >= 1) {
        cancel();
        setBusy(true);
        void app
          .stopActive('emergency', id, occurrence)
          .then(() => {
            success();
            router.replace('/');
          })
          .catch(reportError)
          .finally(() => setBusy(false));
      }
    }, 50);
  };
  return (
    <Screen>
      <Header title="Emergency dismiss" />
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Card>
          <Text variant="headlineSmall">
            {app.cameraRecoveryAvailable
              ? 'Camera recovery available'
              : 'Having trouble dismissing?'}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 24 }}>
            Use this if your QR or camera challenge is unavailable. Hold the button continuously for
            10 seconds. Releasing it resets the countdown.
          </Text>
          <ProgressBar progress={progress} color={theme.colors.primary} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hold for ten seconds to dismiss the alarm"
            onPressIn={hold}
            onPressOut={cancel}
            disabled={busy}
            style={{
              padding: 24,
              borderRadius: 24,
              alignItems: 'center',
              backgroundColor: theme.colors.secondaryContainer,
            }}
          >
            <Text style={{ color: theme.colors.onSecondaryContainer, fontWeight: '700' }}>
              {busy
                ? 'Stopping…'
                : progress > 0
                  ? `Keep holding · ${Math.ceil(10 - progress * 10)} seconds`
                  : 'Hold to dismiss'}
            </Text>
          </Pressable>
          <Button
            onPress={() => {
              cancel();
              router.replace('/alarm/ringing');
            }}
          >
            Return to alarm
          </Button>
        </Card>
      </View>
    </Screen>
  );
}
