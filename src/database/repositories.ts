import { exerciseReps, readExercise } from '../features/face-wash/challenges';
import { db, transaction } from './index';
import type { Alarm, RepeatDay, SavedQR } from '../types';
type AlarmRow = {
  id: string;
  hour: number;
  minute: number;
  label: string;
  enabled: number;
  repeat_days_json: string;
  vibrate: number;
  snooze_enabled: number;
  snooze_minutes: number;
  gradual_volume: number;
  exercise: string | null;
  exercise_reps: number | null;
  ringtone_uri: string | null;
  ringtone_name: string;
  qr_required: number;
  emergency_dismiss_enabled: number;
  face_wash_enabled: number;
  face_wash_required_cycles: number;
  created_at: number;
  updated_at: number;
};
export async function listAlarms(): Promise<Alarm[]> {
  const connection = await db();
  const rows = await connection.getAllAsync<AlarmRow>(
    'SELECT * FROM alarms ORDER BY hour, minute, created_at',
  );
  const joins = await connection.getAllAsync<{ alarm_id: string; qr_id: string }>(
    'SELECT * FROM alarm_qr',
  );
  return rows.map((row) => ({
    id: row.id,
    hour: row.hour,
    minute: row.minute,
    label: row.label,
    enabled: !!row.enabled,
    repeatDays: JSON.parse(row.repeat_days_json) as RepeatDay[],
    vibrate: !!row.vibrate,
    snoozeEnabled: !!row.snooze_enabled,
    snoozeMinutes: row.snooze_minutes,
    gradualVolume: !!row.gradual_volume,
    ringtoneUri: row.ringtone_uri,
    ringtoneName: row.ringtone_name,
    qrRequired: !!row.qr_required,
    emergencyDismissEnabled: !!row.emergency_dismiss_enabled,
    faceWashEnabled: !!row.face_wash_enabled,
    exercise: readExercise(row.exercise),
    exerciseReps: row.exercise_reps ?? undefined,
    faceWashRequiredCycles: row.face_wash_required_cycles,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    qrIds: joins.filter((join) => join.alarm_id === row.id).map((join) => join.qr_id),
  }));
}
export async function writeAlarm(alarm: Alarm) {
  if (alarm.faceWashEnabled && !alarm.qrRequired)
    throw new Error('A wake-up challenge requires an assigned QR code or barcode.');
  if (
    !Number.isInteger(alarm.faceWashRequiredCycles) ||
    alarm.faceWashRequiredCycles < 1 ||
    alarm.faceWashRequiredCycles > 10
  )
    throw new Error('Face Wash requires between 1 and 10 motions.');
  const connection = await db();
  await transaction(connection, async (tx) => {
    if (alarm.qrRequired) {
      if (!alarm.qrIds.length)
        throw new Error('Select at least one QR code or barcode to dismiss this alarm.');
      for (const id of alarm.qrIds) {
        if (!(await tx.getFirstAsync('SELECT id FROM saved_qr WHERE id = ?', id)))
          throw new Error('A selected code no longer exists.');
      }
    }
    await tx.runAsync(
      `INSERT INTO alarms (id,hour,minute,label,enabled,repeat_days_json,vibrate,snooze_enabled,snooze_minutes,qr_required,created_at,updated_at,face_wash_enabled,face_wash_required_cycles,ringtone_uri,ringtone_name,gradual_volume,exercise,exercise_reps,emergency_dismiss_enabled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET hour=excluded.hour,minute=excluded.minute,label=excluded.label,enabled=excluded.enabled,repeat_days_json=excluded.repeat_days_json,vibrate=excluded.vibrate,snooze_enabled=excluded.snooze_enabled,snooze_minutes=excluded.snooze_minutes,qr_required=excluded.qr_required,updated_at=excluded.updated_at,face_wash_enabled=excluded.face_wash_enabled,face_wash_required_cycles=excluded.face_wash_required_cycles,ringtone_uri=excluded.ringtone_uri,ringtone_name=excluded.ringtone_name,gradual_volume=excluded.gradual_volume,exercise_reps=excluded.exercise_reps,exercise=excluded.exercise,emergency_dismiss_enabled=excluded.emergency_dismiss_enabled`,
      alarm.id,
      alarm.hour,
      alarm.minute,
      alarm.label,
      +alarm.enabled,
      JSON.stringify(alarm.repeatDays),
      +alarm.vibrate,
      +alarm.snoozeEnabled,
      alarm.snoozeMinutes,
      +alarm.qrRequired,
      alarm.createdAt,
      alarm.updatedAt,
      +alarm.faceWashEnabled,
      alarm.faceWashRequiredCycles,
      alarm.ringtoneUri ?? null,
      alarm.ringtoneUri ? alarm.ringtoneName : 'System default',
      +(alarm.gradualVolume ?? false),
      alarm.exercise ?? null,
      alarm.exercise ? exerciseReps(alarm.exercise, alarm.exerciseReps) : null,
      +(alarm.emergencyDismissEnabled ?? true),
    );
    await tx.runAsync('DELETE FROM alarm_qr WHERE alarm_id = ?', alarm.id);
    for (const id of alarm.qrIds)
      await tx.runAsync('INSERT INTO alarm_qr VALUES (?,?)', alarm.id, id);
  });
}
export async function removeAlarm(id: string) {
  await (await db()).runAsync('DELETE FROM alarms WHERE id = ?', id);
}
export async function listQRs(): Promise<SavedQR[]> {
  return (await db()).getAllAsync<SavedQR>(
    'SELECT id,name,payload_hash AS payloadHash,format,created_at AS createdAt FROM saved_qr ORDER BY created_at DESC',
  );
}
export async function addQR(qr: SavedQR) {
  await (
    await db()
  ).runAsync(
    'INSERT INTO saved_qr (id,name,payload_hash,created_at,format) VALUES (?,?,?,?,?)',
    qr.id,
    qr.name,
    qr.payloadHash,
    qr.createdAt,
    qr.format,
  );
}
export async function renameQR(id: string, name: string) {
  if (!name.trim()) throw new Error('Enter a name for this code.');
  await (await db()).runAsync('UPDATE saved_qr SET name = ? WHERE id = ?', name.trim(), id);
}
export async function removeQR(id: string) {
  const connection = await db();
  await transaction(connection, async (tx) => {
    const row = await tx.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM alarm_qr WHERE qr_id = ?',
      id,
    );
    if (row?.count)
      throw new Error(
        'This code is used by an alarm. Remove it from those alarms before deleting.',
      );
    await tx.runAsync('DELETE FROM saved_qr WHERE id = ?', id);
  });
}
