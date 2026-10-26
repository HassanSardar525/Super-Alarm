export const VOLUME_RAMP_MS = 30000;
export function alarmGain(elapsedMs: number, gradual: boolean, silent = false) {
  if (silent) return 0;
  return gradual ? 0.2 + 0.8 * Math.max(0, Math.min(1, elapsedMs / VOLUME_RAMP_MS)) : 1;
}
