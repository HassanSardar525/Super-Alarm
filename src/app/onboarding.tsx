import { useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { Screen } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { isPreview } from '@/native/AlarmClockModule';
export default function Onboarding() {
  const app = useApp(),
    theme = useTheme(),
    [step, setStep] = useState(0);
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 20 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            padding: 18,
            borderRadius: 40,
            backgroundColor: theme.colors.secondaryContainer,
          }}
        >
          <IconButton
            icon={step ? 'alarm-check' : 'qrcode-scan'}
            size={68}
            iconColor={theme.colors.primary}
          />
        </View>
        <Text
          style={{ color: theme.colors.primary, fontSize: 13, letterSpacing: 2, marginTop: 16 }}
        >
          SUPER ALARM
        </Text>
        <Text style={{ fontSize: 40, lineHeight: 48, fontWeight: '400' }}>
          {step ? 'Wake up.\nOn time.' : 'A better reason\nto get out of bed.'}
        </Text>
        <Text style={{ fontSize: 17, lineHeight: 27, color: theme.colors.onSurfaceVariant }}>
          {step
            ? isPreview
              ? 'You’re using the Expo Go preview. Explore the app, save QR codes or barcodes, and test alarms while the app is open. An Android build is required for locked-screen and background alarms.'
              : 'Allow precise alarms, notifications, and full-screen access so your alarm can ring when your phone is locked.'
            : 'Save a QR code or barcode somewhere away from your bed. When your alarm rings, get up and scan it to start your day.'}
        </Text>
      </View>
      <View style={{ padding: 32, gap: 18 }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
          {[0, 1].map((item) => (
            <View
              key={item}
              style={{
                width: step === item ? 24 : 8,
                height: 6,
                borderRadius: 4,
                backgroundColor: step === item ? theme.colors.primary : theme.colors.outlineVariant,
              }}
            />
          ))}
        </View>
        <Button
          mode="contained"
          contentStyle={{ height: 56 }}
          onPress={() => {
            if (!step) setStep(1);
            else
              void app
                .completeOnboarding()
                .then(() => router.replace(isPreview ? '/' : '/settings'))
                .catch(reportError);
          }}
        >
          {step ? (isPreview ? 'Explore the app' : 'Set up reliable alarms') : 'Get started'}
        </Button>
        <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
          No account. No cloud. Just your morning.
        </Text>
      </View>
    </Screen>
  );
}
