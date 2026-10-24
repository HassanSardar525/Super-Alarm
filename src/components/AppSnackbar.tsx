import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, Platform, View } from 'react-native';
import { usePathname } from 'expo-router';
import { Icon, Portal, Snackbar, Text, useTheme } from 'react-native-paper';
import { notices, reportError } from '../services/notices';

export function AppSnackbar() {
  const { current, visible } = useSyncExternalStore(
    notices.subscribe,
    notices.getSnapshot,
    notices.getSnapshot,
  );
  const theme = useTheme();
  const pathname = usePathname();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [timeout, setTimeoutInfo] = useState<{ id: number; duration: number } | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    const duration =
      Platform.OS === 'android'
        ? AccessibilityInfo.getRecommendedTimeoutMillis(current.duration).catch(
            () => current.duration,
          )
        : Promise.resolve(current.duration);
    void duration.then((value) => {
      if (!cancelled) setTimeoutInfo({ id: current.id, duration: value });
    });
    return () => {
      cancelled = true;
    };
  }, [current]);
  useEffect(() => {
    if (!current || visible) return;
    // Keep the outgoing text mounted for Paper's native fade/slide exit animation.
    const exit = setTimeout(() => notices.finishExit(current.id), 120 * theme.animation.scale);
    return () => clearTimeout(exit);
  }, [current, visible, theme.animation.scale]);
  if (!current) return null;
  const tabbed = pathname === '/' || pathname === '/timer' || pathname === '/stopwatch';
  const hasFab = pathname === '/' || pathname === '/qr';
  const color = current.kind === 'error' ? theme.colors.error : theme.colors.primary;
  return (
    <Portal>
      <Snackbar
        key={current.id}
        visible={visible && foreground && timeout?.id === current.id}
        duration={timeout?.id === current.id ? timeout.duration : current.duration}
        onDismiss={() => notices.dismiss(current.id)}
        onIconPress={() => notices.dismiss(current.id)}
        icon="close"
        iconAccessibilityLabel="Dismiss message"
        action={
          current.action
            ? {
                label: current.action.label,
                textColor: theme.colors.primary,
                accessibilityLabel: current.action.label,
                onPress: () => {
                  const action = notices.takeAction(current.id);
                  if (action) void Promise.resolve().then(action).catch(reportError);
                },
              }
            : undefined
        }
        wrapperStyle={{ bottom: (tabbed ? 84 : 0) + (hasFab ? 80 : 0), paddingHorizontal: 8 }}
        style={{
          borderRadius: 20,
          backgroundColor: theme.colors.elevation.level3,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
        }}
        theme={{
          colors: {
            inverseOnSurface: theme.colors.onSurface,
            inversePrimary: theme.colors.primary,
          },
        }}
        testID="app-snackbar"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon
            source={
              current.icon ??
              (current.kind === 'error'
                ? 'alert-circle-outline'
                : current.kind === 'info'
                  ? 'information-outline'
                  : 'check-circle-outline')
            }
            size={20}
            color={color}
          />
          <Text style={{ color: theme.colors.onSurface, lineHeight: 22, flexShrink: 1 }}>
            {current.message}
          </Text>
        </View>
      </Snackbar>
    </Portal>
  );
}
