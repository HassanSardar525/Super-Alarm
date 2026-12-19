import { EXERCISES } from '../features/face-wash/challenges';
import { Pressable, View } from 'react-native';
import { IconButton, Switch, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { getCalendars } from 'expo-localization';
import { Card, ClockDisplay, DaySelector, Pill, styles } from './common';
import type { Alarm, SavedQR } from '../types';
import { repeatLabel } from '../utils/time';
import { tap } from '../services/feedback';
export function AlarmListItem({
  alarm,
  qrs,
  onToggle,
  busy,
}: {
  alarm: Alarm;
  qrs: SavedQR[];
  onToggle: () => void;
  busy: boolean;
}) {
  const theme = useTheme();
  const selected = qrs.filter((qr) => alarm.qrIds.includes(qr.id));
  return (
    <Card
      style={{
        backgroundColor: alarm.enabled
          ? theme.colors.surfaceVariant
          : theme.colors.elevation.level1,
        opacity: alarm.enabled ? 1 : 0.66,
        padding: 20,
      }}
    >
      <View style={[styles.row, { alignItems: 'flex-start', justifyContent: 'space-between' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${alarm.label}, ${alarm.hour}:${alarm.minute}`}
          onPress={() => {
            tap();
            router.push({ pathname: '/alarm/[id]', params: { id: alarm.id } });
          }}
          style={{ flex: 1 }}
        >
          <ClockDisplay
            hour={alarm.hour}
            minute={alarm.minute}
            use24Hour={getCalendars()[0]?.uses24hourClock ?? false}
          />
          <Text style={{ fontSize: 16 }}>{alarm.label}</Text>
        </Pressable>
        <Switch
          value={alarm.enabled}
          disabled={busy}
          accessibilityLabel={`${alarm.enabled ? 'Disable' : 'Enable'} ${alarm.label}`}
          onValueChange={onToggle}
          color={theme.colors.primary}
        />
      </View>
      {alarm.repeatDays.length ? (
        <DaySelector days={alarm.repeatDays} compact />
      ) : (
        <Text style={{ color: theme.colors.onSurfaceVariant }}>
          {repeatLabel(alarm.repeatDays)}
        </Text>
      )}
      <View
        style={[
          styles.row,
          {
            borderTopWidth: 1,
            borderTopColor: theme.colors.outlineVariant,
            paddingTop: 12,
            justifyContent: 'space-between',
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Pill
            label={
              alarm.qrRequired
                ? `Scan required: ${selected.map((q) => q.name).join(', ')}${alarm.faceWashEnabled ? ` · ${alarm.exercise ? EXERCISES[alarm.exercise].label : 'Face Wash'}` : ''}`
                : 'Standard alarm'
            }
            icon={alarm.qrRequired ? 'qrcode-scan' : 'bell-outline'}
          />
        </View>
        {alarm.vibrate && (
          <IconButton
            icon="vibrate"
            size={18}
            style={{ margin: 0 }}
            accessibilityLabel="Vibration enabled"
          />
        )}
        <IconButton
          icon="chevron-down"
          size={22}
          style={{ margin: 0 }}
          accessibilityLabel={`Edit ${alarm.label}`}
          onPress={() => router.push({ pathname: '/alarm/[id]', params: { id: alarm.id } })}
        />
      </View>
    </Card>
  );
}
