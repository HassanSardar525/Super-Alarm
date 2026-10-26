import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Text, useTheme } from 'react-native-paper';
import { View } from 'react-native';
import { useApp, reportError } from '../store/AppProvider';

export function StopAlarmTest({ expectedId }: { expectedId: string | null }) {
  const app = useApp(),
    { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  if (!app.isActiveTest || !expectedId) return null;
  return (
    <View style={{ padding: 12, gap: 6, backgroundColor: colors.surface }}>
      <Text style={{ color: colors.primary, textAlign: 'center' }}>Test alarm</Text>
      <Button
        mode="outlined"
        loading={busy}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void app
            .stopTest(expectedId)
            .then(() => router.replace('/settings'))
            .catch(reportError)
            .finally(() => setBusy(false));
        }}
      >
        Stop Test
      </Button>
    </View>
  );
}
