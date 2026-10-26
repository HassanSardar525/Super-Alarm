export const WASH_WINDOW_MS = 20000;
export type FaceWashAttempt = {
  alarmId: string;
  occurrenceId: string;
  token: string;
  remainingMs: number;
  /** JS monotonic deadline sampled when the native begin response arrives. */
  deadlineAt?: number;
};
export type FaceWashRuntime = {
  alarmId: string;
  occurrenceId: string;
  attempt: FaceWashAttempt | null;
};
export function sameWashAttempt(a: FaceWashAttempt | null, b: FaceWashAttempt | null) {
  return (
    !!a &&
    !!b &&
    a.alarmId === b.alarmId &&
    a.occurrenceId === b.occurrenceId &&
    a.token === b.token
  );
}
export function requireWashAttempt(current: FaceWashAttempt | null, expected: FaceWashAttempt) {
  if (!sameWashAttempt(current, expected) || !current || current.remainingMs <= 0)
    throw new Error('Wash time expired. Scan your assigned code again.');
}
export function washSeconds(deadline: number, now: number) {
  return Math.ceil(Math.max(0, Math.min(WASH_WINDOW_MS, deadline - now)) / 1000);
}
