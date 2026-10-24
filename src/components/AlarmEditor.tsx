import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import {
  Button,
  Checkbox,
  Divider,
  IconButton,
  Switch,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { Camera } from 'expo-camera';
import { isFaceWashValidated } from '../features/face-wash/config';
import { consumeFaceWashEnable } from '../features/face-wash/editor';
import { nativeFaceWash } from '../native/FaceWashModule';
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
  const change = (patch: Partial<Alarm>) => setDraft((a) => ({ ...a, ...patch }));
  useFocusEffect(
    useCallback(() => {
      if (consumeFaceWashEnable(draftKey) && isFaceWashValidated(app.faceWashCapability)) {
        setDraft((value) => ({ ...value, qrRequired: true, faceWashEnabled: true }));
        pendingQRDrafts.delete(draftKey);
      }
    }, [draftKey, app.faceWashCapability]),
  );
  const startFaceWashTest = () => {
    pendingQRDrafts.set(draftKey, draft);
    router.push({ pathname: '/face-wash/test', params: { editor: draftKey } });
  };
  const toggleFaceWash = async (enabled: boolean) => {
    if (!enabled) {
      change({ faceWashEnabled: false });
      return;
    }
    if (
      nativeFaceWash &&
      isFaceWashValidated(app.faceWashCapability) &&
      (await Camera.getCameraPermissionsAsync()).granted
    ) {
      change({ faceWashEnabled: true });
      return;
    }
    Alert.alert(
      'Test Face Wash Detection',
      "Before using this to dismiss alarms, let's make sure it works correctly on your phone. The camera will detect your face and hand movement. No video is saved or uploaded.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Test Detection', onPress: startFaceWashTest },
      ],
    );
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
              <Text variant="titleMedium">QR to dismiss</Text>
            </View>
            <Switch
              accessibilityLabel="Require QR to dismiss"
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
                <Checkbox.Item
                  key={qr.id}
                  label={qr.name}
                  status={draft.qrIds.includes(qr.id) ? 'checked' : 'unchecked'}
                  onPress={() => {
                    tap();
                    change({
                      qrIds: draft.qrIds.includes(qr.id)
                        ? draft.qrIds.filter((id) => id !== qr.id)
                        : [...draft.qrIds, qr.id],
                    });
                  }}
                  style={{ paddingHorizontal: 0 }}
                />
              ))}
              <Button
                icon="plus"
                mode="outlined"
                onPress={() => {
                  pendingQRDrafts.set(draftKey, draft);
                  router.push({ pathname: '/qr/add', params: { editor: draftKey } });
                }}
              >
                {app.qrs.length ? 'Add another QR code' : 'Save your first QR code'}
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
                void toggleFaceWash(enabled).catch(reportError);
              }}
            />
          </View>
          <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
            After scanning your QR, perform a few face-washing motions in front of the camera.
            {!draft.qrRequired ? ' Turn on QR to dismiss first.' : ''}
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
          <View>
            <Text>Alarm sound</Text>
            <Text style={{ fontSize: 13, color: theme.colors.primary, marginTop: 4 }}>
              System default alarm · preview chime in Expo Go
            </Text>
          </View>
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
        Your alarms and QR codes stay on this device.
      </Text>
    </Screen>
  );
}
