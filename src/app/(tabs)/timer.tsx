import { useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { Screen, Header, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { durationText, pauseTimer, resumeTimer, timerRemaining } from '@/utils/time';
import { useTick } from '@/hooks/useTick';
import { tap } from '@/services/feedback';
import { isPreview } from '@/native/AlarmClockModule';
export default function TimerScreen() {
  const { timer, setTimer } = useApp(),
    theme = useTheme(),
    now = useTick(200, timer.targetEnd !== null);
  const [hours, setHours] = useState('0'),
    [minutes, setMinutes] = useState('5'),
    [seconds, setSeconds] = useState('0'),
    [busy, setBusy] = useState(false);
  const remaining = timerRemaining(timer, now),
    running = timer.targetEnd !== null;
  const active = running || timer.remaining !== timer.duration || timer.finished;
  const save = (state: typeof timer) => {
    tap();
    setBusy(true);
    void setTimer(state)
      .catch(reportError)
      .finally(() => setBusy(false));
  };
  const start = () => {
    const duration =
      (Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0)) * 1000;
    if (!Number.isFinite(duration) || duration <= 0 || duration > 359999000) {
      reportError(
        new Error('Choose a timer between 1 second and 99 hours, 59 minutes, 59 seconds.'),
      );
      return;
    }
    save({ duration, remaining: duration, targetEnd: Date.now() + duration, finished: false });
  };
  const adjust = (delta: number) => {
    const duration = Math.max(
      1000,
      Math.min(
        359999000,
        (Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0)) * 1000 +
          delta,
      ),
    );
    setHours(String(Math.floor(duration / 3600000)));
    setMinutes(String(Math.floor(duration / 60000) % 60));
    setSeconds(String(Math.floor(duration / 1000) % 60));
    tap();
  };
  return (
    <Screen>
      <Header title="Timer" />
      <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 32 }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <IconButton icon="timer-sand" size={28} iconColor={theme.colors.primary} />
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.bigDigits}>
            {active
              ? durationText(remaining)
              : `${String(hours || 0).padStart(2, '0')}:${String(minutes || 0).padStart(2, '0')}:${String(seconds || 0).padStart(2, '0')}`}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant }}>
            {timer.finished || (active && remaining === 0)
              ? 'Time is up'
              : running
                ? 'A little time for yourself'
                : active
                  ? 'Paused'
                  : 'Make time for what matters'}
          </Text>
        </View>
        {!active && (
          <>
            <View style={[styles.row, { justifyContent: 'center' }]}>
              {[
                { label: 'Hours', value: hours, change: setHours, max: 99 },
                { label: 'Minutes', value: minutes, change: setMinutes, max: 59 },
                { label: 'Seconds', value: seconds, change: setSeconds, max: 59 },
              ].map((field) => (
                <TextInput
                  key={field.label}
                  accessibilityLabel={field.label}
                  label={field.label}
                  mode="outlined"
                  value={field.value}
                  keyboardType="number-pad"
                  maxLength={2}
                  onChangeText={(value) =>
                    field.change(
                      value.replace(/\D/g, '')
                        ? String(Math.min(field.max, Number(value.replace(/\D/g, ''))))
                        : '',
                    )
                  }
                  style={{ flex: 1, textAlign: 'center' }}
                />
              ))}
            </View>
            <View style={[styles.row, { justifyContent: 'center' }]}>
              {[
                { label: '−5 min', value: -300000 },
                { label: '+1 min', value: 60000 },
                { label: '+5 min', value: 300000 },
              ].map((item) => (
                <Button
                  key={item.label}
                  mode="contained-tonal"
                  disabled={busy}
                  onPress={() => adjust(item.value)}
                >
                  {item.label}
                </Button>
              ))}
            </View>
          </>
        )}
        <View style={{ gap: 12 }}>
          <Button
            mode="contained"
            icon={running ? 'pause' : 'play'}
            disabled={busy}
            loading={busy}
            contentStyle={{ height: 58 }}
            onPress={() =>
              !active || timer.finished || remaining === 0
                ? start()
                : save(running ? pauseTimer(timer) : resumeTimer(timer))
            }
          >
            {running && remaining > 0 ? 'Pause' : active && remaining > 0 ? 'Resume' : 'Start'}
          </Button>
          {active && (
            <View style={styles.row}>
              <Button
                style={{ flex: 1 }}
                disabled={busy}
                mode="contained-tonal"
                onPress={() =>
                  save({
                    ...timer,
                    remaining: timerRemaining(timer) + 60000,
                    targetEnd: running ? timer.targetEnd! + 60000 : null,
                    finished: false,
                  })
                }
              >
                +1:00
              </Button>
              <Button
                style={{ flex: 1 }}
                disabled={busy}
                onPress={() =>
                  save({ ...timer, remaining: timer.duration, targetEnd: null, finished: false })
                }
              >
                Reset
              </Button>
            </View>
          )}
        </View>
        {isPreview && (
          <Text
            style={{
              textAlign: 'center',
              fontSize: 12,
              color: theme.colors.onSurfaceVariant,
              lineHeight: 18,
            }}
          >
            The countdown survives backgrounding. In Expo Go, the finish sound plays when this app
            is open. An Android build also rings in the background.
          </Text>
        )}
      </View>
    </Screen>
  );
}
