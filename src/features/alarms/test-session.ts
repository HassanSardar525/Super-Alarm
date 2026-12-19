import type { Alarm, SavedQR } from '../../types';
import {
  normalizeFaceWashConfig,
  validateFaceWashConfig,
  type FaceWashConfig,
} from '../face-wash/config';
import { exerciseReps, readExercise } from '../face-wash/challenges';
import { nativeConfig } from './native-config';

export const ALARM_TEST_KEY = 'alarmTestSession';
export const ALARM_TEST_DURATION_MS = 120000;
export type AlarmTestSession = {
  id: string;
  sourceAlarmId: string;
  alarm: Alarm;
  codes: SavedQR[];
  faceWashConfig: FaceWashConfig;
  triggerAt: number;
  expiresAt: number;
};
export function createAlarmTest(
  id: string,
  source: Alarm,
  codes: SavedQR[],
  config: FaceWashConfig,
  now: number,
  seconds = 3,
): AlarmTestSession {
  if (
    !id.startsWith('test:') ||
    id.length > 200 ||
    !Number.isInteger(seconds) ||
    seconds < 3 ||
    seconds > 30
  )
    throw new Error('Invalid alarm test.');
  if (source.faceWashEnabled && !source.qrRequired)
    throw new Error('Face Wash requires an assigned QR code or barcode.');
  const assigned = codes.filter((code) => source.qrIds.includes(code.id));
  if (source.qrRequired && (!assigned.length || assigned.length !== source.qrIds.length))
    throw new Error('Assign valid QR codes or barcodes before testing this alarm.');
  const faceWashConfig = normalizeFaceWashConfig(config);
  const triggerAt = now + seconds * 1000;
  return {
    id,
    sourceAlarmId: source.id,
    alarm: {
      ...source,
      id,
      enabled: true,
      gradualVolume: source.gradualVolume ?? false,
      repeatDays: [],
      snoozeEnabled: false,
      qrIds: [...source.qrIds],
      faceWashRequiredCycles: faceWashConfig.requiredCycles,
    },
    codes: assigned.map((code) => ({ ...code })),
    faceWashConfig,
    triggerAt,
    expiresAt: triggerAt + ALARM_TEST_DURATION_MS,
  };
}
export function readAlarmTest(value: unknown): AlarmTestSession | null {
  if (!value || typeof value !== 'object') return null;
  const session = value as AlarmTestSession;
  try {
    if (
      typeof session.id !== 'string' ||
      !session.id.startsWith('test:') ||
      session.id.length > 200 ||
      !session.sourceAlarmId ||
      session.alarm?.id !== session.id ||
      !Array.isArray(session.codes) ||
      !Array.isArray(session.alarm.qrIds) ||
      !Array.isArray(session.alarm.repeatDays) ||
      session.alarm.repeatDays.length ||
      session.alarm.snoozeEnabled ||
      (session.alarm.faceWashEnabled && !session.alarm.qrRequired) ||
      (session.alarm.exercise !== undefined &&
        (!readExercise(session.alarm.exercise) ||
          !session.alarm.faceWashEnabled ||
          session.alarm.exerciseReps !==
            exerciseReps(session.alarm.exercise, session.alarm.exerciseReps))) ||
      !Number.isFinite(session.triggerAt) ||
      session.expiresAt !== session.triggerAt + ALARM_TEST_DURATION_MS ||
      session.codes.some((code) => !code?.id || typeof code.payloadHash !== 'string') ||
      (session.alarm.qrRequired &&
        (!session.codes.length ||
          session.alarm.qrIds.some((id) => !session.codes.some((code) => code.id === id))))
    )
      return null;
    validateFaceWashConfig(session.faceWashConfig);
    return {
      ...session,
      alarm: { ...session.alarm, gradualVolume: session.alarm.gradualVolume ?? false },
    };
  } catch {
    return null;
  }
}
export function resolveActiveAlarm(
  id: string | null,
  alarms: Alarm[],
  session: AlarmTestSession | null,
) {
  return session?.id === id ? session.alarm : alarms.find((alarm) => alarm.id === id);
}
export function assertTestIdentity(session: AlarmTestSession | null, expectedId: string) {
  if (!session || session.id !== expectedId || !expectedId.startsWith('test:'))
    throw new Error('This test is no longer active.');
}
export function testNativeConfig(session: AlarmTestSession) {
  return {
    ...nativeConfig(session.alarm, session.triggerAt),
    isTest: true,
    testExpiresAt: session.expiresAt,
  };
}
