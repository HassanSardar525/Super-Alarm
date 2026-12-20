import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, Linking, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { useIsFocused } from 'expo-router';
import { Screen, EmptyState, Header } from './common';
import { hashPayload } from '../services/qr.service';
import { failure, success } from '../services/feedback';
import { messageOf } from '../store/AppProvider';
import { SCANNABLE_CODE_TYPES, isCodeFormat, type CodeFormat } from '../utils/qr';

export function QRScanner({
  onDetected,
  onClose,
  description,
  locked = false,
  accessory,
  onCameraFailure,
}: {
  onDetected: (hash: string, format: CodeFormat) => Promise<void>;
  onClose: () => void;
  description: string;
  locked?: boolean;
  accessory?: ReactNode;
  onCameraFailure?: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false),
    [status, setStatus] = useState<'scanning' | 'success' | 'error'>('scanning'),
    [error, setError] = useState('');
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const processing = useRef(false),
    mounted = useRef(true),
    delay = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useIsFocused(),
    [line] = useState(() => new Animated.Value(0)),
    theme = useTheme();
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => {
      mounted.current = false;
      sub.remove();
      if (delay.current) clearTimeout(delay.current);
    };
  }, []);
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(line, { toValue: 1, duration: 1700, useNativeDriver: true }),
        Animated.timing(line, { toValue: 0, duration: 1700, useNativeDriver: true }),
      ]),
    );
    if (focused && foreground && status === 'scanning') animation.start();
    return () => animation.stop();
  }, [line, focused, foreground, status]);
  const scan = useCallback(
    async ({ data, type }: BarcodeScanningResult) => {
      if (processing.current || !focused || !foreground) return;
      if (!isCodeFormat(type)) return;
      processing.current = true;
      try {
        const hash = await hashPayload(data);
        if (!mounted.current) return;
        await onDetected(hash, type);
        if (mounted.current) {
          success();
          setStatus('success');
        }
      } catch (err) {
        if (!mounted.current) return;
        failure();
        setError(messageOf(err));
        setStatus('error');
        delay.current = setTimeout(() => {
          if (mounted.current) {
            setStatus('scanning');
            processing.current = false;
          }
        }, 1800);
      }
    },
    [focused, foreground, onDetected],
  );
  if (!permission)
    return (
      <Screen>
        {accessory}
        <Header title="Scan code" back />
        <EmptyState icon="camera-outline" title="Preparing camera" body="Checking camera access…" />
      </Screen>
    );
  if (!permission.granted)
    return (
      <Screen>
        {accessory}
        <Header title="Scan code">
          <IconButton
            icon="close"
            accessibilityLabel={locked ? 'Return to ringing alarm' : 'Close scanner'}
            onPress={onClose}
          />
        </Header>
        <EmptyState
          icon="camera-outline"
          title="Camera access"
          body="Camera access is used to scan QR codes and barcodes. Photos and code contents are never saved."
          action={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
          onPress={() => {
            if (permission.canAskAgain) void requestPermission();
            else void Linking.openSettings();
          }}
        />
      </Screen>
    );
  return (
    <View style={{ flex: 1, backgroundColor: '#0c0d10' }}>
      {focused && foreground && status !== 'success' && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: [...SCANNABLE_CODE_TYPES] }}
          onBarcodeScanned={
            status === 'scanning'
              ? (event) => {
                  void scan(event);
                }
              : undefined
          }
          onMountError={(event) => {
            if (focused && foreground && AppState.currentState === 'active') onCameraFailure?.();
            setError(event.message);
            setStatus('error');
          }}
        />
      )}
      <Screen style={{ backgroundColor: 'transparent' }}>
        {accessory}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 12,
            backgroundColor: '#00000066',
          }}
        >
          <IconButton
            icon="close"
            iconColor="white"
            accessibilityLabel={locked ? 'Return to ringing alarm' : 'Close scanner'}
            onPress={onClose}
          />
          <Text style={{ flex: 1, textAlign: 'center', color: 'white', fontSize: 22 }}>
            Scan code
          </Text>
          <IconButton
            icon={torch ? 'flash' : 'flash-off'}
            iconColor="white"
            accessibilityLabel={torch ? 'Turn flashlight off' : 'Turn flashlight on'}
            onPress={() => setTorch((value) => !value)}
          />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View
            style={{
              width: 260,
              height: 260,
              borderWidth: 3,
              borderColor: status === 'error' ? theme.colors.error : theme.colors.primary,
              borderRadius: 24,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: status === 'success' ? '#183b29' : 'transparent',
            }}
          >
            {status === 'success' ? (
              <IconButton icon="check-circle-outline" size={72} iconColor={theme.colors.primary} />
            ) : (
              <Animated.View
                style={{
                  height: 2,
                  backgroundColor: theme.colors.primary,
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  top: 18,
                  transform: [
                    { translateY: line.interpolate({ inputRange: [0, 1], outputRange: [0, 216] }) },
                  ],
                }}
              />
            )}
          </View>
          <View
            accessibilityLiveRegion="polite"
            style={{
              backgroundColor: '#121316dd',
              borderRadius: 20,
              padding: 20,
              marginTop: 32,
              width: '100%',
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                color: status === 'error' ? theme.colors.error : '#e2e2e6',
                fontSize: 18,
                fontWeight: '600',
                textAlign: 'center',
              }}
            >
              {status === 'success'
                ? 'Code recognized ✓'
                : status === 'error'
                  ? 'Wrong or unavailable code'
                  : 'Align QR or barcode inside the frame'}
            </Text>
            <Text style={{ color: '#c4c7c5', marginTop: 10, textAlign: 'center', lineHeight: 22 }}>
              {status === 'error' ? error : description}
            </Text>
          </View>
        </View>
        {locked && (
          <Text style={{ color: '#c4c7c5', textAlign: 'center', marginBottom: 24 }}>
            Your alarm stays audible while you complete dismissal.
          </Text>
        )}
      </Screen>
    </View>
  );
}
