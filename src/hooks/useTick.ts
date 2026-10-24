import { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { AppState } from 'react-native';
export function useTick(interval = 1000, enabled = true) {
  const focused = useIsFocused();
  const [now, setNow] = useState(() => Date.now());
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      setNow(Date.now());
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!focused || !foreground || !enabled) return;
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [focused, foreground, enabled, interval]);
  return now;
}
