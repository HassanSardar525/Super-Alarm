import type { Alarm } from '../../types';
import { nextOccurrence } from '../../utils/time';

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
  ringtoneUri: string | null;
  gradualVolume: boolean;
  faceWashEnabled: boolean;
  exercise?: Alarm['exercise'];
  kind: 'alarm' | 'timer';
  revision: number;
  isTest?: boolean;
  testExpiresAt?: number;
};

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
    ringtoneUri: alarm.ringtoneUri ?? null,
    gradualVolume: alarm.gradualVolume ?? false,
    faceWashEnabled: alarm.faceWashEnabled,
    ...(alarm.exercise ? { exercise: alarm.exercise } : {}),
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
    ringtoneUri: null,
    gradualVolume: false,
    faceWashEnabled: false,
    kind: 'timer',
    revision: triggerAt,
  };
}
