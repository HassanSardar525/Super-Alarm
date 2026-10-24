import React from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconButton, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { router } from 'expo-router';
import { radius, spacing } from '../theme';
import { clockParts, DAYS } from '../utils/time';
import type { RepeatDay } from '../types';

export function Screen({
  children,
  scroll = false,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}
    >
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}
export function Header({
  title,
  back = false,
  children,
  onBack,
}: {
  title: string;
  back?: boolean;
  children?: React.ReactNode;
  onBack?: () => void;
}) {
  return (
    <View style={styles.header}>
      {back && (
        <IconButton
          icon="arrow-left"
          accessibilityLabel="Go back"
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        />
      )}
      <Text style={[styles.heading, back && { fontSize: 22 }]}>{title}</Text>
      <View style={styles.row}>{children}</View>
    </View>
  );
}
export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const theme = useTheme<MD3Theme>();
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }, style]}>
      {children}
    </View>
  );
}
export function Pill({ label, icon = 'qrcode-scan' }: { label: string; icon?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: theme.colors.secondaryContainer }]}>
      <IconButton
        icon={icon}
        size={15}
        iconColor={theme.colors.onSecondaryContainer}
        style={{ margin: 0, width: 23, height: 23 }}
      />
      <Text
        numberOfLines={1}
        style={{ color: theme.colors.onSecondaryContainer, fontSize: 12, flexShrink: 1 }}
      >
        {label}
      </Text>
    </View>
  );
}
export function ClockDisplay({
  hour,
  minute,
  use24Hour = false,
  size = 58,
}: {
  hour: number;
  minute: number;
  use24Hour?: boolean;
  size?: number;
}) {
  const { time, period } = clockParts(hour, minute, use24Hour);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 }}>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={{
          fontSize: size,
          fontWeight: '300',
          letterSpacing: -2,
          fontVariant: ['tabular-nums'],
          flexShrink: 1,
        }}
      >
        {time}
      </Text>
      {!!period && <Text style={{ fontSize: 13, fontWeight: '700' }}>{period}</Text>}
    </View>
  );
}
export function DaySelector({
  days,
  onChange,
  compact = false,
}: {
  days: RepeatDay[];
  onChange?: (days: RepeatDay[]) => void;
  compact?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        { gap: compact ? 5 : 4, justifyContent: compact ? 'flex-start' : 'space-between' },
      ]}
    >
      {DAYS.map((day) => {
        const selected = days.includes(day.value);
        return onChange ? (
          <Button
            key={day.value}
            accessibilityLabel={day.name}
            accessibilityState={{ selected }}
            onPress={() =>
              onChange(selected ? days.filter((d) => d !== day.value) : [...days, day.value])
            }
            style={{
              minWidth: 0,
              flex: 1,
              borderRadius: radius.full,
              backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceVariant,
            }}
            contentStyle={{ height: 46 }}
            labelStyle={{
              marginHorizontal: 0,
              color: selected ? theme.colors.onPrimary : theme.colors.onSurfaceVariant,
            }}
          >
            {day.short}
          </Button>
        ) : (
          <View
            key={day.value}
            style={{
              width: 28,
              height: 28,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceVariant,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                color: selected ? theme.colors.onPrimary : theme.colors.onSurfaceVariant,
              }}
            >
              {day.short}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
export function EmptyState({
  title,
  body,
  icon,
  action,
  onPress,
}: {
  title: string;
  body: string;
  icon: string;
  action?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View
        style={{ padding: 16, backgroundColor: theme.colors.secondaryContainer, borderRadius: 32 }}
      >
        <IconButton icon={icon} size={36} iconColor={theme.colors.primary} />
      </View>
      <Text variant="headlineSmall" style={{ marginTop: 24, textAlign: 'center' }}>
        {title}
      </Text>
      <Text
        style={{
          textAlign: 'center',
          lineHeight: 23,
          color: theme.colors.onSurfaceVariant,
          marginVertical: 12,
          maxWidth: 280,
        }}
      >
        {body}
      </Text>
      {action && (
        <Button
          mode="contained"
          onPress={onPress}
          style={{ marginTop: 12 }}
          contentStyle={{ height: 48 }}
        >
          {action}
        </Button>
      )}
    </View>
  );
}
export const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingHorizontal: spacing.md,
  },
  heading: { fontSize: 30, flex: 1, fontWeight: '400' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  bigDigits: {
    fontSize: 68,
    fontWeight: '300',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
