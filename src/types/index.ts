export type RepeatDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Alarm = {
  id: string;
  hour: number;
  minute: number;
  label: string;
  enabled: boolean;
  repeatDays: RepeatDay[];
  vibrate: boolean;
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  gradualVolume: boolean;
  ringtoneUri: string | null;
  ringtoneName: string;
  qrRequired: boolean;
  qrIds: string[];
  faceWashEnabled: boolean;
  faceWashRequiredCycles: number;
  createdAt: number;
  updatedAt: number;
};
export type SavedQR = {
  id: string;
  name: string;
  payloadHash: string;
  format: string;
  createdAt: number;
};
export type AlarmQR = { alarmId: string; qrId: string };
export type TimerState = {
  duration: number;
  remaining: number;
  targetEnd: number | null;
  finished: boolean;
};
export type StopwatchState = { startedAt: number | null; accumulated: number; laps: number[] };
export type ThemeMode = 'system' | 'light' | 'dark';
export const INITIAL_TIMER: TimerState = {
  duration: 300000,
  remaining: 300000,
  targetEnd: null,
  finished: false,
};
export const INITIAL_STOPWATCH: StopwatchState = { startedAt: null, accumulated: 0, laps: [] };
