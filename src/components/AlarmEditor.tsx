import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  Button,
  Checkbox,
  Divider,
  IconButton,
  Switch,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { Camera } from 'expo-camera';
import { isFaceWashValidated } from '../features/face-wash/config';
import { consumeFaceWashEnable } from '../features/face-wash/editor';
import { nativeAlarm } from '../native/AlarmClockModule';
import { getCalendars } from 'expo-localization';
import { useApp, reportError } from '../store/AppProvider';
import { Screen, Header, Card, ClockDisplay, DaySelector, Pill, styles } from './common';
import type { Alarm, RepeatDay } from '../types';
import { nextOccurrence, repeatLabel, timeUntil } from '../utils/time';
import { success, tap } from '../services/feedback';

const pendingQRDrafts = new Map<string, Alarm>();
export function AlarmEditor({ existing }: { existing?: Alarm }) {
  const app = useApp(),
    theme = useTheme();
  const draftKey = existing?.id ?? 'new';
  const [draft, setDraft] = useState<Alarm>(
    () =>
      pendingQRDrafts.get(draftKey) ??
      existing ?? {
        id: Crypto.randomUUID(),
        hour: 7,
        minute: 0,
        label: 'Morning',
        enabled: true,
        repeatDays: [1, 2, 3, 4, 5],
        vibrate: true,
        snoozeEnabled: true,
        snoozeMinutes: 5,
        gradualVolume: false,
        ringtoneUri: null,
        ringtoneName: 'System default',
        qrRequired: true,
        qrIds: [],
        faceWashEnabled: false,
        faceWashRequiredCycles: app.faceWashConfig.requiredCycles,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
  );
  useEffect(() => {
    pendingQRDrafts.delete(draftKey);
  }, [draftKey]);
  const [busy, setBusy] = useState(false);
  const [pickingTone, setPickingTone] = useState(false);
  const canPickTone = typeof nativeAlarm?.pickAlarmTone === 'function';
  const change = (patch: Partial<Alarm>) => setDraft((a) => ({ ...a, ...patch }));
  useFocusEffect(
    useCallback(() => {
      let focused = true;
      pendingQRDrafts.delete(draftKey);
      if (consumeFaceWashEnable(draftKey) && isFaceWashValidated(app.faceWashCapability)) {
        void Camera.getCameraPermissionsAsync()
          .then((permission) => {
            if (focused && permission.granted)
              setDraft((value) => ({ ...value, qrRequired: true, faceWashEnabled: true }));
          })
          .catch(reportError);
      }
      return () => {
        focused = false;
      };
    }, [draftKey, app.faceWashCapability]),
  );
  const startFaceWashTest = () => {
    pendingQRDrafts.set(draftKey, draft);
    router.push({ pathname: '/face-wash/guide', params: { editor: draftKey, mode: 'test' } });
  };
  const toggleFaceWash = (enabled: boolean) => {
    if (!enabled) {
      change({ faceWashEnabled: false });
      return;
    }
    pendingQRDrafts.set(draftKey, draft);
    router.push({ pathname: '/face-wash/guide', params: { editor: draftKey, mode: 'enable' } });
  };
  const pickTone = async () => {
    if (!canPickTone || !nativeAlarm || pickingTone) return;
    setPickingTone(true);
    try {
      const tone = await nativeAlarm.pickAlarmTone(draft.ringtoneUri);
      if (tone) change({ ringtoneUri: tone.uri, ringtoneName: tone.name });
    } catch (error) {
      reportError(error);
    } finally {
      setPickingTone(false);
    }
  };
  const setDays = (days: RepeatDay[]) => {
    tap();
    change({ repeatDays: days });
  };
  const pickTime = () => {
    const value = new Date();
    value.setHours(draft.hour, draft.minute, 0, 0);
    DateTimePickerAndroid.open({
      value,
      mode: 'time',
      is24Hour: getCalendars()[0]?.uses24hourClock ?? false,
      onChange: (event, selected) => {
        if (event.type === 'set' && selected)
          change({ hour: selected.getHours(), minute: selected.getMinutes() });
      },
    });
  };
  const save = async () => {
    setBusy(true);
    try {
      if (!draft.label.trim()) throw new Error('Give this alarm a label.');
      await app.saveAlarm({
        ...draft,
        label: draft.label.trim(),
        qrIds: draft.qrRequired ? draft.qrIds : [],
        updatedAt: Date.now(),
      });
      pendingQRDrafts.delete(draftKey);
      success();
      router.replace('/');
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen scroll>
      <Header title={existing ? 'Edit alarm' : 'Create alarm'} back>
        <Button disabled={busy} onPress={() => void save()}>
          Save
        </Button>
      </Header>
      <View style={{ alignItems: 'center' }}>
        <Pill icon="alarm" label={`Rings in ${timeUntil(nextOccurrence(draft))}`} />
      </View>
      <Pressable
        onPress={pickTime}
        accessibilityRole="button"
        accessibilityLabel="Change alarm time"
        accessibilityHint="Opens the Android time picker"
      >
        <Card style={{ alignItems: 'center', paddingVertical: 30 }}>
          <ClockDisplay
            hour={draft.hour}
            minute={draft.minute}
            use24Hour={getCalendars()[0]?.uses24hourClock ?? false}
            size={76}
          />
          <Text style={{ color: theme.colors.primary }}>Tap to change time</Text>
        </Card>
      </Pressable>
      <Card>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View>
            <Text variant="titleMedium">Repeat schedule</Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
              {repeatLabel(draft.repeatDays)}
            </Text>
          </View>
          <IconButton icon="calendar-outline" iconColor={theme.colors.primary} />
        </View>
        <DaySelector days={draft.repeatDays} onChange={setDays} />
        <View style={[styles.row, { flexWrap: 'wrap', gap: 0 }]}>
          {[
            { text: 'Once', days: [] },
            { text: 'Daily', days: [0, 1, 2, 3, 4, 5, 6] },
            { text: 'Weekdays', days: [1, 2, 3, 4, 5] },
            { text: 'Weekend', days: [0, 6] },
          ].map((preset) => (
            <Button
              key={preset.text}
              compact
              onPress={() => setDays(preset.days as RepeatDay[])}
              labelStyle={{ fontSize: 12 }}
            >
              {preset.text}
            </Button>
          ))}
        </View>
      </Card>
      <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
        <View style={{ padding: 20 }}>
          <TextInput
            mode="flat"
            label="Alarm label"
            value={draft.label}
            onChangeText={(label) => change({ label })}
            maxLength={80}
            style={{ backgroundColor: 'transparent' }}
          />
        </View>
        <Divider />
        <View
          style={{
            padding: 20,
            gap: 12,
            backgroundColor: draft.qrRequired ? theme.colors.secondaryContainer : 'transparent',
          }}
        >
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <View style={styles.row}>
              <IconButton
                icon="qrcode-scan"
                iconColor={theme.colors.primary}
                style={{ margin: 0 }}
              />
              <Text variant="titleMedium">Scan to dismiss</Text>
            </View>
            <Switch
              accessibilityLabel="Require QR or barcode to dismiss"
              value={draft.qrRequired}
              onValueChange={(qrRequired) =>
                change({ qrRequired, ...(!qrRequired ? { faceWashEnabled: false } : {}) })
              }
            />
          </View>
          {draft.qrRequired && (
            <>
              <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant }}>
                {draft.faceWashEnabled
                  ? 'Scan any selected code, then complete Face Wash Challenge.'
                  : 'Scan any selected code to stop the alarm.'}
              </Text>
              {app.qrs.map((qr) => (
                <TouchableRipple
                  key={qr.id}
                  accessibilityLabel={qr.name}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: draft.qrIds.includes(qr.id) }}
                  aria-checked={draft.qrIds.includes(qr.id)}
                  onPress={() => {
                    tap();
                    change({
                      qrIds: draft.qrIds.includes(qr.id)
                        ? draft.qrIds.filter((id) => id !== qr.id)
                        : [...draft.qrIds, qr.id],
                    });
                  }}
                  style={{ paddingVertical: 8 }}
                >
                  <View style={[styles.row, { justifyContent: 'space-between' }]}>
                    <Text style={{ flex: 1 }}>{qr.name}</Text>
                    <View
                      pointerEvents="none"
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      aria-hidden
                    >
                      <Checkbox.Android
                        status={draft.qrIds.includes(qr.id) ? 'checked' : 'unchecked'}
                      />
                    </View>
                  </View>
                </TouchableRipple>
              ))}
              <Button
                icon="plus"
                mode="outlined"
                onPress={() => {
                  pendingQRDrafts.set(draftKey, draft);
                  router.push({ pathname: '/qr/add', params: { editor: draftKey } });
                }}
              >
                {app.qrs.length ? 'Add QR or barcode' : 'Save your first code'}
              </Button>
            </>
          )}
        </View>
        <Divider />
        <View style={{ padding: 20, gap: 12 }}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text variant="titleMedium" style={{ flex: 1 }}>
              Face Wash Challenge
            </Text>
            <Switch
              accessibilityLabel="Face Wash Challenge"
              value={draft.faceWashEnabled}
              disabled={!draft.qrRequired || busy}
              onValueChange={(enabled) => {
                toggleFaceWash(enabled);
              }}
            />
          </View>
          <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
            After scanning your assigned QR or barcode, perform a few face-washing motions in front
            of the camera.
            {!draft.qrRequired ? ' Turn on Scan to dismiss first.' : ''}
          </Text>
          <Text>
            {isFaceWashValidated(app.faceWashCapability)
              ? '✓ Tested successfully on this device'
              : 'Test this feature on your device before enabling it.'}
          </Text>
          <Button mode="outlined" icon="camera-outline" onPress={startFaceWashTest}>
            {isFaceWashValidated(app.faceWashCapability) ? 'Test Again' : 'Test Detection'}
          </Button>
        </View>
        <Divider />
        <View style={[styles.row, { padding: 20 }]}>
          <IconButton icon="music-note" style={{ margin: 0 }} />
          <View style={{ flex: 1 }}>
            <Text>Alarm sound</Text>
            <Text style={{ fontSize: 13, color: theme.colors.primary, marginTop: 4 }}>
              {draft.ringtoneName}
            </Text>
            {!canPickTone && (
              <Text style={{ fontSize: 12, marginTop: 6, color: theme.colors.onSurfaceVariant }}>
                Choose phone alarm tones in the Android app. Expo Go, web, and iOS use the preview
                chime.
              </Text>
            )}
          </View>
          <Button
            disabled={!canPickTone || busy || pickingTone}
            loading={pickingTone}
            onPress={() => void pickTone()}
          >
            Change
          </Button>
        </View>
        <Divider />
        <View style={[styles.row, { padding: 20 }]}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text>Gradually increase volume</Text>
            <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant }}>
              Rise from 20% to your alarm-volume level over 30 seconds.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Gradually increase volume"
            value={draft.gradualVolume ?? false}
            onValueChange={(gradualVolume) => change({ gradualVolume })}
          />
        </View>
        <Divider />
        <View style={[styles.row, { padding: 20 }]}>
          <IconButton icon="vibrate" style={{ margin: 0 }} />
          <Text style={{ flex: 1 }}>Vibrate</Text>
          <Switch
            accessibilityLabel="Alarm vibration"
            value={draft.vibrate}
            onValueChange={(vibrate) => change({ vibrate })}
          />
        </View>
        <Divider />
        <View style={{ padding: 20, gap: 8 }}>
          <View style={styles.row}>
            <IconButton icon="alarm-snooze" style={{ margin: 0 }} />
            <Text style={{ flex: 1 }}>Snooze</Text>
            <Switch
              accessibilityLabel="Allow snooze"
              value={draft.snoozeEnabled}
              onValueChange={(snoozeEnabled) => change({ snoozeEnabled })}
            />
          </View>
          {draft.snoozeEnabled && (
            <View style={styles.row}>
              {[5, 10, 15].map((minutes) => (
                <Button
                  key={minutes}
                  mode={draft.snoozeMinutes === minutes ? 'contained-tonal' : 'text'}
                  onPress={() => change({ snoozeMinutes: minutes })}
                >
                  {minutes} min
                </Button>
              ))}
            </View>
          )}
        </View>
      </Card>
      <Button
        icon="alarm-check"
        mode="contained"
        loading={busy}
        disabled={busy}
        onPress={() => void save()}
        contentStyle={{ height: 56 }}
      >
        Save alarm
      </Button>
      {existing && (
        <Button
          icon="trash-can-outline"
          textColor={theme.colors.error}
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void app
              .deleteAlarm(existing.id)
              .then(() => router.replace('/'))
              .catch(reportError)
              .finally(() => setBusy(false));
          }}
        >
          Delete alarm
        </Button>
      )}
      <Text style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
        Your alarms and saved codes stay on this device.
      </Text>
    </Screen>
  );
}
