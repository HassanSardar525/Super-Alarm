import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { nativeAlarm } from '../native/AlarmClockModule';
import type { SystemTones } from './colors';

export function useSystemColors(scheme: string | null | undefined) {
  const [tones, setTones] = useState<SystemTones | null | undefined>(
    nativeAlarm?.getSystemColors ? undefined : null,
  );
  useEffect(() => {
    let mounted = true;
    let sequence = 0;
    const refresh = async () => {
      const request = ++sequence;
      try {
        const colors = await nativeAlarm?.getSystemColors?.();
        if (mounted && request === sequence) setTones(colors ?? null);
      } catch {
        if (mounted && request === sequence) setTones(null);
      }
    };
    // The Android bridge normally answers immediately. Keep startup usable if it stalls.
    const deadline = setTimeout(() => {
      if (mounted) setTones((current) => (current === undefined ? null : current));
    }, 1000);
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      mounted = false;
      clearTimeout(deadline);
      subscription.remove();
    };
  }, [scheme]);
  return tones;
}
