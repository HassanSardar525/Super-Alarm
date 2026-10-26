import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useColorScheme, View } from 'react-native';
import { Stack, router, usePathname, ThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { PaperProvider, ActivityIndicator, Text } from 'react-native-paper';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/store/AppProvider';
import { makeTheme } from '@/theme';
import { isPreview } from '@/native/AlarmClockModule';
import { PreviewAudio } from '@/components/PreviewAudio';
import { AppSnackbar } from '@/components/AppSnackbar';

function AppShell() {
  const { ready, error, mode, onboarding, activeId } = useApp();
  const system = useColorScheme(),
    pathname = usePathname();
  const dark = mode === 'system' ? system === 'dark' : mode === 'dark';
  const previousActive = useRef<string | null>(null);
  const theme = useMemo(() => makeTheme(dark), [dark]);
  const navigationTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.onSurface,
        primary: theme.colors.primary,
        border: theme.colors.outlineVariant,
        notification: theme.colors.error,
      },
    };
  }, [dark, theme]);
  useLayoutEffect(() => {
    // Match the native root exposed between animated screens as well as React surfaces.
    void SystemUI.setBackgroundColorAsync(theme.colors.background).catch(console.error);
  }, [theme.colors.background]);
  useEffect(() => {
    if (!ready) return;
    const changedOccurrence = !!previousActive.current && previousActive.current !== activeId;
    previousActive.current = activeId;
    const alarmScreen = [
      '/alarm/ringing',
      '/qr/scan',
      '/alarm/face-wash',
      '/alarm/emergency',
    ].includes(pathname);
    if (activeId && changedOccurrence) {
      router.replace('/alarm/ringing');
      return;
    }
    if (!activeId && alarmScreen) {
      router.replace('/');
      return;
    }
    if (
      activeId &&
      pathname !== '/alarm/ringing' &&
      pathname !== '/qr/scan' &&
      pathname !== '/alarm/face-wash' &&
      pathname !== '/alarm/emergency'
    )
      router.replace('/alarm/ringing');
    else if (!activeId && !onboarding && pathname !== '/onboarding' && pathname !== '/settings')
      router.replace('/onboarding');
  }, [ready, activeId, onboarding, pathname]);
  return (
    <ThemeProvider value={navigationTheme}>
      <PaperProvider theme={theme}>
        <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          {!ready ? (
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 20,
                padding: 24,
                backgroundColor: theme.colors.background,
              }}
            >
              {error ? (
                <>
                  <Text variant="titleLarge">Unable to open local data</Text>
                  <Text>{error}</Text>
                  <Text>
                    Close and reopen the app to try again. Your saved data has not been removed.
                  </Text>
                </>
              ) : (
                <ActivityIndicator />
              )}
            </View>
          ) : (
            <>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: theme.colors.background },
                  animation: 'default',
                }}
              >
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="alarm/ringing" options={{ gestureEnabled: false }} />
                <Stack.Screen name="alarm/emergency" options={{ gestureEnabled: false }} />
                <Stack.Screen name="qr/scan" options={{ gestureEnabled: false }} />
                <Stack.Screen name="alarm/face-wash" options={{ gestureEnabled: false }} />
              </Stack>
              {isPreview && <PreviewAudio />}
            </>
          )}
        </View>
        <AppSnackbar />
      </PaperProvider>
    </ThemeProvider>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
