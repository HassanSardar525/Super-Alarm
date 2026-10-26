import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useCameraPermissions } from 'expo-camera';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { Card, Header, Screen, styles } from './common';
import { FaceWashCamera, nativeFaceWash } from '../native/FaceWashModule';
import {
  faceWashSessionConfig,
  type FaceWashEvent,
  type FaceWashConfig,
} from '../features/face-wash/config';
import { messageOf, useApp } from '../store/AppProvider';
import { nativeAlarm } from '../native/AlarmClockModule';

class CameraBoundary extends Component<
  { children: ReactNode; onError(): void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error('Face Wash camera view failed', error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function FaceWashSession({
  alarm = false,
  onSuccess,
  onCancel,
  onEmergency,
  alarmId,
  savedConfig,
  onStopTest,
}: {
  alarm?: boolean;
  onSuccess(): Promise<void>;
  onCancel(): void;
  onEmergency?: () => void;
  alarmId?: string;
  savedConfig?: FaceWashConfig;
  onStopTest?: () => Promise<void>;
}) {
  const theme = useTheme();
  const app = useApp();
  // Freeze settings for this attempt; changes apply to the next test/challenge.
  const [config] = useState(() =>
    faceWashSessionConfig(savedConfig ?? app.faceWashConfig, __DEV__),
  );
  const [stoppingTest, setStoppingTest] = useState(false);
  const { requiredCycles } = config;
  const focused = useIsFocused();
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [attempt, setAttempt] = useState(1);
  const [event, setEvent] = useState<FaceWashEvent | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [help, setHelp] = useState(false);
  const [preflight, setPreflight] = useState(false);
  const completed = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      if (state === 'active')
        void refreshPermission().catch(() => setError('Camera access could not be checked.'));
    });
    return () => sub.remove();
  }, [refreshPermission]);
  useEffect(() => {
    if (!focused || !foreground || done) return;
    let cancelled = false;
    const timeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        setError('Face Wash Detection startup timed out. Try again or use emergency dismissal.');
      }
    }, 12000);
    void (async () => {
      try {
        if (!nativeFaceWash || !FaceWashCamera)
          throw new Error(
            'Face Wash requires the Android development or standalone build. It is unavailable in Expo Go, iOS and web.',
          );
        const capability = await nativeFaceWash.runCapabilityCheck();
        if (!capability.supported)
          throw new Error('Camera or Face Wash Detection is unavailable on this device.');
        if (!cancelled) setPreflight(true);
      } catch (e) {
        if (!cancelled) setError(messageOf(e));
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [attempt, focused, foreground, done]);
  const running = focused && foreground && permission?.granted && preflight && !done && !error;
  useEffect(() => {
    const engine = nativeAlarm;
    if (!running || !alarmId || !engine || typeof engine.setFaceWashQuiet !== 'function') return;
    const quiet = () => {
      void engine
        .setFaceWashQuiet(alarmId, true)
        .catch((e) => console.error('Challenge audio gain unavailable', e));
    };
    quiet();
    const renewal = setInterval(quiet, 4000);
    return () => {
      clearInterval(renewal);
      void engine
        .setFaceWashQuiet(alarmId, false)
        .catch((e) => console.error('Challenge audio restore unavailable', e));
    };
  }, [running, alarmId]);
  useEffect(() => {
    if (!running) return;
    // Also guards a native bridge/view that never sends its first event.
    const startup = setTimeout(() => {
      setError('Camera or detection startup timed out. Try again or use emergency dismissal.');
    }, 15000);
    if (event && event.status !== 'initializing') clearTimeout(startup);
    return () => clearTimeout(startup);
  }, [running, event]);
  useEffect(() => {
    if (!focused || done) return;
    const timer = setTimeout(() => setHelp(true), 30000);
    return () => clearTimeout(timer);
  }, [attempt, focused, done]);
  const succeed = async () => {
    if (completed.current) return;
    completed.current = true;
    setDone(true); // Unmount the camera before any persistence or alarm stop work.
    try {
      await onSuccess();
    } catch (e) {
      setError(messageOf(e));
      completed.current = false;
    }
  };
  const retry = () => {
    setEvent(null);
    setError('');
    setDone(false);
    setPreflight(false);
    completed.current = false;
    setAttempt((value) => value + 1);
  };
  const permissionDenied = permission && !permission.granted;
  return (
    <Screen scroll>
      <Header title={alarm ? 'Face Wash Challenge' : 'Face Wash Test'} />
      {onStopTest && (
        <>
          <Text style={{ color: theme.colors.primary }}>Test alarm</Text>
          <Button
            mode="outlined"
            disabled={stoppingTest}
            loading={stoppingTest}
            onPress={() => {
              setStoppingTest(true);
              setDone(true); // Release the preview and audio-gain lease before stopping native playback.
              void onStopTest()
                .catch((e) => {
                  setError(messageOf(e));
                  setDone(false);
                })
                .finally(() => setStoppingTest(false));
            }}
          >
            Stop Test
          </Button>
        </>
      )}
      {alarm && (
        <Button mode="outlined" icon="lifebuoy" onPress={onEmergency}>
          Emergency Dismiss
        </Button>
      )}
      <Text variant="headlineSmall">
        {alarm
          ? 'Good. Now wash your face.'
          : `Try ${requiredCycles} washing ${requiredCycles === 1 ? 'motion' : 'motions'}`}
      </Text>
      <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 23 }}>
        Position your phone so your face, shoulders and hands are visible. Bring a hand to your
        face, pause briefly, then move it away.
      </Text>
      {!!error || permissionDenied ? (
        <Card>
          <Text variant="titleLarge">
            {permissionDenied ? 'Camera Access Required' : 'Face Wash Detection Unavailable'}
          </Text>
          <Text>
            {permissionDenied ? 'Face Wash Challenge cannot run without camera access.' : error}
          </Text>
          {permissionDenied && (
            <Button
              mode="contained"
              onPress={() => {
                if (permission.canAskAgain)
                  void requestPermission().catch((e) => setError(messageOf(e)));
                else void Linking.openSettings().catch((e) => setError(messageOf(e)));
              }}
            >
              {permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
            </Button>
          )}
          {!permissionDenied && attempt < 2 && (
            <Button mode="outlined" onPress={retry}>
              Try Again
            </Button>
          )}
          {!permissionDenied && attempt >= 2 && (
            <Text>
              Detection stopped after two attempts.{' '}
              {alarm
                ? 'Use emergency dismissal, then test again in Settings.'
                : 'Cancel and test again after checking your camera.'}
            </Text>
          )}
        </Card>
      ) : (
        <View
          style={{
            height: 340,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: theme.colors.surfaceVariant,
          }}
        >
          {running && FaceWashCamera ? (
            <CameraBoundary
              key={`${attempt}-${foreground}`}
              onError={() => setError('Camera preview could not load.')}
            >
              <FaceWashCamera
                config={config}
                style={{ flex: 1 }}
                onStatus={({ nativeEvent }) => {
                  if (!running || AppState.currentState !== 'active' || completed.current) return;
                  setEvent(nativeEvent);
                  if (nativeEvent.status === 'error') setError(nativeEvent.message);
                  if (nativeEvent.status === 'success') void succeed();
                }}
              />
            </CameraBoundary>
          ) : (
            <Text style={{ padding: 24 }}>
              {done ? 'Face washing motion detected ✓' : 'Preparing camera…'}
            </Text>
          )}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 24,
              alignSelf: 'center',
              width: 110,
              height: 140,
              borderRadius: 64,
              borderWidth: 2,
              borderColor: theme.colors.primary,
            }}
          />
        </View>
      )}
      <Card>
        <View style={[styles.row, { justifyContent: 'space-around', flexWrap: 'wrap' }]}>
          {(
            [
              ['Face', event?.faceVisible],
              ['Shoulders', event?.shouldersVisible],
              ['Hand', event?.wristVisible],
            ] as const
          ).map(([label, visible]) => (
            <View key={label} style={styles.row}>
              <Icon
                source={visible ? 'check-circle' : 'circle-outline'}
                color={visible ? theme.colors.primary : theme.colors.onSurfaceVariant}
                size={18}
              />
              <Text>{label}</Text>
            </View>
          ))}
        </View>
        <Text accessibilityLiveRegion="polite" style={{ textAlign: 'center', lineHeight: 23 }}>
          {error
            ? 'You can retry or use emergency dismissal.'
            : (event?.message ?? 'Position your face and upper body in the frame')}
        </Text>
        <Text variant="headlineMedium" style={{ textAlign: 'center', color: theme.colors.primary }}>
          {Array.from({ length: requiredCycles }, (_, i) =>
            i < (event?.cycles ?? 0) ? '●' : '○',
          ).join('  ')}
        </Text>
        <Text style={{ textAlign: 'center' }}>
          {event?.cycles ?? 0} / {requiredCycles} motions detected
        </Text>
      </Card>
      {help && !done && (
        <Card>
          <Text variant="titleMedium">Having trouble?</Text>
          <Text>
            Keep your face, both shoulders and at least one hand visible. Move slightly farther back
            and use a bright room.
          </Text>
          <Button onPress={() => setHelp(false)}>Continue Trying</Button>
        </Card>
      )}
      {__DEV__ && event?.debug && (
        <Card>
          <Text variant="titleSmall">Face Wash Debug</Text>
          <Text
            selectable
          >{`Inference: ${event.debug.fps.toFixed(1)} FPS\nFace: ${event.debug.faceConfidence.toFixed(2)} · Left wrist: ${event.debug.leftWristConfidence.toFixed(2)} · Right wrist: ${event.debug.rightWristConfidence.toFixed(2)}\nDistance: ${event.debug.ratio?.toFixed(2) ?? '—'} · ${event.debug.state}\nCycles: ${event.cycles}/${requiredCycles}`}</Text>
        </Card>
      )}
      <Button onPress={onCancel}>{alarm ? 'Return to alarm' : 'Cancel'}</Button>
      <Text style={{ fontSize: 12, lineHeight: 20, color: theme.colors.onSurfaceVariant }}>
        Face Wash Detection runs entirely on your device. Camera footage is not saved or uploaded.
        This checks motion; it does not detect water.
      </Text>
    </Screen>
  );
}
