import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
let database: Promise<SQLiteDatabase> | undefined;
const migrations = [
  `CREATE TABLE alarms (id TEXT PRIMARY KEY, hour INTEGER NOT NULL CHECK(hour BETWEEN 0 AND 23), minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 59), label TEXT NOT NULL, enabled INTEGER NOT NULL, repeat_days_json TEXT NOT NULL, vibrate INTEGER NOT NULL, snooze_enabled INTEGER NOT NULL, snooze_minutes INTEGER NOT NULL, qr_required INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
   CREATE TABLE saved_qr (id TEXT PRIMARY KEY, name TEXT NOT NULL, payload_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL);
   CREATE TABLE alarm_qr (alarm_id TEXT NOT NULL REFERENCES alarms(id) ON DELETE CASCADE, qr_id TEXT NOT NULL REFERENCES saved_qr(id) ON DELETE RESTRICT, PRIMARY KEY(alarm_id, qr_id));
   CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  `CREATE INDEX alarm_qr_qr_id ON alarm_qr(qr_id); CREATE INDEX alarms_enabled ON alarms(enabled);`,
  `ALTER TABLE alarms ADD COLUMN face_wash_enabled INTEGER NOT NULL DEFAULT 0 CHECK(face_wash_enabled IN (0,1));
   ALTER TABLE alarms ADD COLUMN face_wash_required_cycles INTEGER NOT NULL DEFAULT 3 CHECK(face_wash_required_cycles BETWEEN 1 AND 10);
   CREATE TRIGGER alarms_face_wash_insert BEFORE INSERT ON alarms WHEN NEW.face_wash_enabled = 1 AND NEW.qr_required = 0 BEGIN SELECT RAISE(ABORT, 'Face Wash requires QR'); END;
   CREATE TRIGGER alarms_face_wash_update BEFORE UPDATE ON alarms WHEN NEW.face_wash_enabled = 1 AND NEW.qr_required = 0 BEGIN SELECT RAISE(ABORT, 'Face Wash requires QR'); END;`,
  `ALTER TABLE alarms ADD COLUMN ringtone_uri TEXT;
   ALTER TABLE alarms ADD COLUMN ringtone_name TEXT NOT NULL DEFAULT 'System default';
   ALTER TABLE saved_qr ADD COLUMN format TEXT NOT NULL DEFAULT 'qr';`,
  `ALTER TABLE alarms ADD COLUMN gradual_volume INTEGER NOT NULL DEFAULT 0 CHECK(gradual_volume IN (0,1));`,
  `ALTER TABLE alarms ADD COLUMN exercise TEXT CHECK(exercise IS NULL OR (exercise IN ('arm_raises','squats','jumping_jacks') AND face_wash_enabled = 1 AND qr_required = 1));
   ALTER TABLE alarms ADD COLUMN exercise_reps INTEGER CHECK(exercise_reps IS NULL OR (typeof(exercise_reps) = 'integer' AND exercise_reps BETWEEN 1 AND 10 AND exercise IS NOT NULL));`,
  `ALTER TABLE alarms ADD COLUMN emergency_dismiss_enabled INTEGER NOT NULL DEFAULT 1 CHECK(emergency_dismiss_enabled IN (0,1));`,
];
export function db() {
  database ??= (async () => {
    const connection = await openDatabaseAsync('super-alarm.db');
    await connection.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const row = await connection.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    for (let index = row?.user_version ?? 0; index < migrations.length; index++) {
      await transaction(connection, async (tx) => {
        await tx.execAsync(migrations[index]);
        await tx.execAsync(`PRAGMA user_version = ${index + 1}`);
      });
    }
    return connection;
  })();
  return database;
}
export async function transaction(
  connection: SQLiteDatabase,
  action: (tx: SQLiteDatabase) => Promise<void>,
) {
  if (Platform.OS === 'web') await connection.withTransactionAsync(() => action(connection));
  else await connection.withExclusiveTransactionAsync(action);
}
export async function getState<T>(key: string, fallback: T): Promise<T> {
  const row = await (
    await db()
  ).getFirstAsync<{ value: string }>('SELECT value FROM app_state WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    throw new Error(`Saved ${key} data could not be read.`);
  }
}
export async function setState<T>(key: string, value: T) {
  await (
    await db()
  ).runAsync(
    'INSERT OR REPLACE INTO app_state(key,value) VALUES (?,?)',
    key,
    JSON.stringify(value),
  );
}
