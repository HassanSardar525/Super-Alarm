import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { FAB, IconButton, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { useApp, reportError } from '@/store/AppProvider';
import { Screen, Header, Card, EmptyState, styles } from '@/components/common';
import { AlarmListItem } from '@/components/AlarmListItem';
import { nextOccurrence, timeUntil } from '@/utils/time';
import { isPreview } from '@/native/AlarmClockModule';
import { useTick } from '@/hooks/useTick';

export default function AlarmsScreen() {
  const app = useApp(),
    theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const now = useTick(60000);
  const upcoming = app.alarms
    .filter((a) => a.enabled)
    .map((a) => ({ alarm: a, at: app.scheduledAt[a.id] ?? nextOccurrence(a, now) }))
    .sort((a, b) => a.at - b.at)[0];
  return (
    <Screen>
      <Header title="Alarm">
        <IconButton
          icon="qrcode"
          accessibilityLabel="QR & Barcodes"
          onPress={() => router.push('/qr')}
        />
        <IconButton
          icon="cog-outline"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
        />
      </Header>
      <FlatList
        data={app.alarms}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100, gap: 14, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {isPreview && (
              <Card style={{ padding: 14, borderRadius: 16 }}>
                <View style={styles.row}>
                  <IconButton
                    icon="flask-outline"
                    size={20}
                    iconColor={theme.colors.primary}
                    style={{ margin: 0 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600' }}>Expo Go preview</Text>
                    <Text
                      style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, lineHeight: 18 }}
                    >
                      Keep this app open to test alarms. Background alarms need an Android build.
                    </Text>
                  </View>
                </View>
              </Card>
            )}
            {upcoming && (
              <Card
                style={{
                  padding: 14,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: theme.colors.outlineVariant,
                }}
              >
                <View style={styles.row}>
                  <IconButton
                    icon="alarm"
                    iconColor={theme.colors.primary}
                    style={{ backgroundColor: theme.colors.secondaryContainer, margin: 0 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text>
                      Upcoming in{' '}
                      <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
                        {timeUntil(upcoming.at, now)}
                      </Text>
                    </Text>
                    <Text
                      style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: 4 }}
                    >
                      {upcoming.alarm.label} ·{' '}
                      {upcoming.alarm.qrRequired ? 'Scan required' : 'Standard alarm'}
                    </Text>
                  </View>
                </View>
              </Card>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="alarm-plus"
            title="No alarms yet"
            body="Create an alarm and make tomorrow morning harder to ignore."
            action="Create alarm"
            onPress={() => router.push('/alarm/new')}
          />
        }
        renderItem={({ item }) => (
          <AlarmListItem
            alarm={item}
            qrs={app.qrs}
            busy={busy === item.id}
            onToggle={() => {
              setBusy(item.id);
              void app
                .saveAlarm({ ...item, enabled: !item.enabled, updatedAt: Date.now() })
                .catch(reportError)
                .finally(() => setBusy(null));
            }}
          />
        )}
      />
      <FAB
        icon="plus"
        accessibilityLabel="Create alarm"
        onPress={() => router.push('/alarm/new')}
        style={{
          position: 'absolute',
          right: 20,
          bottom: 20,
          backgroundColor: theme.colors.primary,
        }}
        color={theme.colors.onPrimary}
      />
    </Screen>
  );
}
