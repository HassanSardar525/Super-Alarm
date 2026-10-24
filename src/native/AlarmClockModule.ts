import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { Alarm } from '../types';
import { nextOccurrence } from '../utils/time';

export type NativeAlarmConfig = {
  id: string;
  triggerAt: number;
  hour: number;
  minute: number;
  label: string;
  repeatDays: number[];
  vibrate: boolean;
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  kind: 'alarm' | 'timer';
  revision: number;
};
type AlarmModule = {
  scheduleAlarm(config: NativeAlarmConfig): Promise<void>;
  cancelAlarm(id: string): Promise<void>;
  stopAlarm(id: string): Promise<void>;
  setFaceWashQuiet(id: string, quiet: boolean): Promise<void>;
  snoozeAlarm(id: string, minutes: number): Promise<void>;
  rescheduleAll(alarms: NativeAlarmConfig[]): Promise<void>;
  canScheduleExactAlarms(): Promise<boolean>;
  requestExactAlarmPermission(): Promise<void>;
  canUseFullScreenIntent(): Promise<boolean>;
  requestFullScreenIntentPermission(): Promise<void>;
  notificationsAllowed(): Promise<boolean>;
  requestNotificationPermission(): Promise<void>;
  getActiveAlarm(): Promise<string | null>;
  getConsumedAlarmIds(): Promise<string[]>;
  acknowledgeConsumed(ids: string[]): Promise<void>;
  getScheduledAlarmIds(): Promise<string[]>;
  getScheduledAlarms(): Promise<{ id: string; triggerAt: number }[]>;
  addListener(
    event: 'onAlarmChanged',
    listener: (event: { id: string | null }) => void,
  ): { remove(): void };
};
export const nativeAlarm =
  Platform.OS === 'android' ? requireOptionalNativeModule<AlarmModule>('ExpoAlarmClock') : null;
export const isPreview = nativeAlarm === null;
export function nativeConfig(alarm: Alarm, triggerAt = nextOccurrence(alarm)): NativeAlarmConfig {
  return {
    id: alarm.id,
    triggerAt,
    hour: alarm.hour,
    minute: alarm.minute,
    label: alarm.label,
    repeatDays: alarm.repeatDays,
    vibrate: alarm.vibrate,
    snoozeEnabled: alarm.snoozeEnabled,
    snoozeMinutes: alarm.snoozeMinutes,
    kind: 'alarm',
    revision: alarm.updatedAt,
  };
}
export function timerConfig(triggerAt: number): NativeAlarmConfig {
  return {
    id: '__timer__',
    triggerAt,
    hour: 0,
    minute: 0,
    label: 'Timer finished',
    repeatDays: [],
    vibrate: true,
    snoozeEnabled: false,
    snoozeMinutes: 5,
    kind: 'timer',
    revision: triggerAt,
  };
}
