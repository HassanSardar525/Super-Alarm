import { FlatList, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { Screen, Header, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { durationText, lapStopwatch, pauseStopwatch, stopwatchElapsed } from '@/utils/time';
import { INITIAL_STOPWATCH } from '@/types';
import { useTick } from '@/hooks/useTick';
import { tap } from '@/services/feedback';
import { useState } from 'react';
export default function StopwatchScreen() {
  const { stopwatch, setStopwatch } = useApp(),
    theme = useTheme();
  const now = useTick(30, stopwatch.startedAt !== null),
    elapsed = stopwatchElapsed(stopwatch, now),
    running = stopwatch.startedAt !== null;
  const [busy, setBusy] = useState(false);
  const save = (state: typeof stopwatch) => {
    tap();
    setBusy(true);
    void setStopwatch(state)
      .catch(reportError)
      .finally(() => setBusy(false));
  };
  const laps = stopwatch.laps
    .map((total, index) => ({ index, total, duration: total - (stopwatch.laps[index - 1] ?? 0) }))
    .reverse();
  const fastest = laps.length > 1 ? Math.min(...laps.map((lap) => lap.duration)) : null,
    slowest = laps.length > 1 ? Math.max(...laps.map((lap) => lap.duration)) : null;
  return (
    <Screen>
      <Header title="Stopwatch" />
      <FlatList
        contentContainerStyle={{ padding: 24, paddingBottom: 40, flexGrow: 1 }}
        data={laps}
        keyExtractor={(lap) => String(lap.index)}
        ListHeaderComponent={
          <View style={{ gap: 28, marginBottom: 32, paddingTop: 40 }}>
            <View style={{ alignItems: 'center', gap: 10 }}>
              <IconButton icon="timer-outline" size={28} iconColor={theme.colors.primary} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.bigDigits, { fontSize: 62 }]}
              >
                {durationText(elapsed, true)}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant }}>
                {running ? 'Every moment counts' : elapsed ? 'Paused' : 'Ready when you are'}
              </Text>
            </View>
            <Button
              mode="contained"
              icon={running ? 'pause' : 'play'}
              disabled={busy}
              loading={busy}
              contentStyle={{ height: 58 }}
              onPress={() =>
                save(running ? pauseStopwatch(stopwatch) : { ...stopwatch, startedAt: Date.now() })
              }
            >
              {running ? 'Pause' : elapsed ? 'Resume' : 'Start'}
            </Button>
            <View style={styles.row}>
              <Button
                mode="contained-tonal"
                icon="flag-outline"
                style={{ flex: 1 }}
                disabled={!running || busy}
                onPress={() => save(lapStopwatch(stopwatch))}
              >
                Lap
              </Button>
              <Button
                style={{ flex: 1 }}
                disabled={!elapsed || busy || running}
                onPress={() => save(INITIAL_STOPWATCH)}
              >
                Reset
              </Button>
            </View>
            {!!laps.length && (
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <Text style={{ color: theme.colors.onSurfaceVariant }}>Lap</Text>
                <Text style={{ color: theme.colors.onSurfaceVariant }}>Split / total</Text>
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              borderTopColor: theme.colors.outlineVariant,
              borderTopWidth: 1,
              paddingVertical: 16,
            }}
          >
            <View>
              <Text
                style={{
                  color:
                    item.duration === fastest
                      ? theme.colors.primary
                      : item.duration === slowest
                        ? theme.colors.error
                        : theme.colors.onSurface,
                }}
              >
                Lap {String(item.index + 1).padStart(2, '0')}
              </Text>
              {item.duration === fastest && (
                <Text style={{ color: theme.colors.primary, fontSize: 11 }}>Fastest</Text>
              )}
              {item.duration === slowest && (
                <Text style={{ color: theme.colors.error, fontSize: 11 }}>Slowest</Text>
              )}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontVariant: ['tabular-nums'] }}>
                {durationText(item.duration, true)}
              </Text>
              <Text
                style={{
                  fontVariant: ['tabular-nums'],
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 12,
                  marginTop: 4,
                }}
              >
                {durationText(item.total, true)}
              </Text>
            </View>
          </View>
        )}
      />
    </Screen>
  );
}
