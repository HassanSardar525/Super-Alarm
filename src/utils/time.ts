import type { Alarm, RepeatDay, StopwatchState, TimerState } from '../types';

// Days use the JavaScript convention: Sunday = 0, Monday = 1, Saturday = 6.
export const DAYS: { value: RepeatDay; short: string; name: string }[] = [
  { value: 1, short: 'M', name: 'Monday' },
  { value: 2, short: 'T', name: 'Tuesday' },
  { value: 3, short: 'W', name: 'Wednesday' },
  { value: 4, short: 'T', name: 'Thursday' },
  { value: 5, short: 'F', name: 'Friday' },
  { value: 6, short: 'S', name: 'Saturday' },
  { value: 0, short: 'S', name: 'Sunday' },
];
export function nextOccurrence(
  alarm: Pick<Alarm, 'hour' | 'minute' | 'repeatDays'>,
  now = Date.now(),
): number {
  if (
    !Number.isInteger(alarm.hour) ||
    alarm.hour < 0 ||
    alarm.hour > 23 ||
    !Number.isInteger(alarm.minute) ||
    alarm.minute < 0 ||
    alarm.minute > 59
  )
    throw new Error('Choose a valid alarm time.');
  if (alarm.repeatDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    throw new Error('Invalid repeat day.');
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() + offset);
    candidate.setHours(alarm.hour, alarm.minute, 0, 0);
    if (
      candidate.getTime() > now &&
      (!alarm.repeatDays.length || alarm.repeatDays.includes(candidate.getDay() as RepeatDay))
    )
      return candidate.getTime();
  }
  throw new Error('Unable to calculate next alarm.');
}
export const pad = (value: number) => String(value).padStart(2, '0');
export function clockParts(hour: number, minute: number, use24Hour = false) {
  return {
    time: `${pad(use24Hour ? hour : hour % 12 || 12)}:${pad(minute)}`,
    period: use24Hour ? '' : hour < 12 ? 'AM' : 'PM',
  };
}
export function repeatLabel(days: RepeatDay[]) {
  if (!days.length) return 'One time';
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d as RepeatDay)))
    return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return DAYS.filter((d) => days.includes(d.value))
    .map((d) => d.name.slice(0, 3))
    .join(', ');
}
export function timeUntil(timestamp: number, now = Date.now()) {
  const minutes = Math.max(1, Math.ceil((timestamp - now) / 60000));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}
export function timerRemaining(state: TimerState, now = Date.now()) {
  return Math.max(0, state.targetEnd === null ? state.remaining : state.targetEnd - now);
}
export function pauseTimer(state: TimerState, now = Date.now()): TimerState {
  return { ...state, remaining: timerRemaining(state, now), targetEnd: null };
}
export function resumeTimer(state: TimerState, now = Date.now()): TimerState {
  return { ...state, targetEnd: now + state.remaining, finished: false };
}
export function stopwatchElapsed(state: StopwatchState, now = Date.now()) {
  return state.accumulated + (state.startedAt === null ? 0 : Math.max(0, now - state.startedAt));
}
export function pauseStopwatch(state: StopwatchState, now = Date.now()): StopwatchState {
  return { ...state, accumulated: stopwatchElapsed(state, now), startedAt: null };
}
export function lapStopwatch(state: StopwatchState, now = Date.now()): StopwatchState {
  return { ...state, laps: [...state.laps, stopwatchElapsed(state, now)] };
}
export function durationText(ms: number, centiseconds = false) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(seconds / 3600);
  const result = `${hours ? `${pad(hours)}:` : ''}${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
  return centiseconds ? `${result}.${pad(Math.floor(ms / 10) % 100)}` : result;
}
