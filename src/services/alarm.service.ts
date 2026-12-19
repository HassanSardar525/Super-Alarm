import type { Alarm } from '../types';
import { nativeAlarm, nativeConfig } from '../native/AlarmClockModule';
import { removeAlarm, writeAlarm } from '../database/repositories';
import { getState, setState } from '../database';
import { nextOccurrence } from '../utils/time';
import { Camera } from 'expo-camera';
import { nativeFaceWash } from '../native/FaceWashModule';
import { isFaceWashValidated, UNTESTED_FACE_WASH } from '../features/face-wash/config';

import { exerciseValidationKey } from '../features/face-wash/challenges';

export type PreviewSchedule = Record<
  string,
  { target: number; revision: number; snoozed?: boolean }
>;
export async function scheduledTimes(): Promise<Record<string, number>> {
  if (nativeAlarm)
    return Object.fromEntries(
      (await nativeAlarm.getScheduledAlarms()).map((alarm) => [alarm.id, alarm.triggerAt]),
    );
  return Object.fromEntries(
    Object.entries(await getState<PreviewSchedule>('previewSchedule', {})).map(([id, item]) => [
      id,
      item.target,
    ]),
  );
}
export async function schedule(alarm: Alarm, restoredTrigger?: number) {
  const trigger =
    restoredTrigger && restoredTrigger > Date.now() ? restoredTrigger : nextOccurrence(alarm);
  if (nativeAlarm) {
    if (alarm.enabled) {
      if (!(await nativeAlarm.canScheduleExactAlarms()))
        throw new Error(
          'Precise alarm access is unavailable. Open Settings → Alarm reliability before enabling this alarm.',
        );
      if (!(await nativeAlarm.notificationsAllowed()))
        throw new Error(
          'Allow notifications in Settings → Alarm reliability before enabling alarms.',
        );
      await nativeAlarm.scheduleAlarm(nativeConfig(alarm, trigger));
    } else {
      await nativeAlarm.cancelAlarm(alarm.id);
    }
  } else {
    const schedules = await getState<PreviewSchedule>('previewSchedule', {});
    if (alarm.enabled) schedules[alarm.id] = { target: trigger, revision: alarm.updatedAt };
    else delete schedules[alarm.id];
    await setState('previewSchedule', schedules);
  }
}
export async function restoreAlarm(alarm: Alarm, scheduledAt?: number) {
  // This is the original alarm, already configured by the user, including its QR settings.
  // Exact-alarm/notification permissions are still checked by schedule().
  await writeAlarm(alarm);
  try {
    await schedule(alarm, scheduledAt);
  } catch (error) {
    await removeAlarm(alarm.id);
    throw error;
  }
}
export async function saveAlarm(alarm: Alarm, previous?: Alarm) {
  if (alarm.faceWashEnabled) {
    if (
      !nativeFaceWash ||
      !(alarm.exercise
        ? await getState(exerciseValidationKey(alarm.exercise), false)
        : isFaceWashValidated(await getState('faceWashCapability', UNTESTED_FACE_WASH)))
    )
      throw new Error(
        'Complete the selected detection test on this Android device before enabling the feature.',
      );
    if (!(await Camera.getCameraPermissionsAsync()).granted)
      throw new Error('Allow camera access and test detection again before saving.');
  }
  // Commit the validated relationship first, then compensate on a scheduling failure.
  await writeAlarm(alarm);
  try {
    await schedule(alarm);
  } catch (error) {
    if (previous) {
      await writeAlarm(previous);
      await schedule(previous).catch((e) => console.error('Alarm schedule rollback failed', e));
    } else {
      await removeAlarm(alarm.id);
    }
    throw error;
  }
}
export async function deleteAlarm(id: string) {
  if (nativeAlarm) {
    await nativeAlarm.cancelAlarm(id);
  } else {
    const schedules = await getState<PreviewSchedule>('previewSchedule', {});
    delete schedules[id];
    await setState('previewSchedule', schedules);
  }
  await removeAlarm(id);
}
export async function reconcile(alarms: Alarm[]) {
  if (nativeAlarm) {
    await nativeAlarm.rescheduleAll(alarms.filter((a) => a.enabled).map((a) => nativeConfig(a)));
    return;
  }
  const existing = await getState<PreviewSchedule>('previewSchedule', {});
  const schedules: PreviewSchedule = {};
  for (const alarm of alarms.filter((a) => a.enabled)) {
    schedules[alarm.id] =
      existing[alarm.id]?.revision === alarm.updatedAt
        ? existing[alarm.id]
        : { target: nextOccurrence(alarm), revision: alarm.updatedAt };
  }
  await setState('previewSchedule', schedules);
}
