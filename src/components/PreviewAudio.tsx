import { useEffect, useRef } from 'react';
import { Vibration } from 'react-native';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { alarmGain } from '../features/alarms/volume';
import { useApp, reportError } from '../store/AppProvider';
export function PreviewAudio() {
  const { activeId, activeAlarm, activeWashAttempt } = useApp();
  const silent = !!activeWashAttempt;
  const startedAt = useRef(0);
  const fullOnRetry = useRef(false);
  useEffect(() => {
    startedAt.current = performance.now();
    fullOnRetry.current = false;
  }, [activeId]);
  const player = useAudioPlayer(require('../../assets/preview-alarm.wav'));
  const vibrate = !silent && (activeId === '__timer__' || activeAlarm?.vibrate);
  useEffect(() => {
    if (!activeId || silent) {
      player.pause();
      if (vibrate) Vibration.cancel();
      return;
    }
    // Expo Audio exposes loop as a mutable property on its native shared object.
    // eslint-disable-next-line react-hooks/immutability
    player.loop = true;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
      .then(() => player.play())
      .catch(reportError);
    if (vibrate) Vibration.vibrate([0, 500, 400, 500, 1500], true);
    return () => {
      player.pause();
      Vibration.cancel();
    };
  }, [activeId, player, vibrate, silent]);
  /* eslint-disable react-hooks/immutability -- expo-audio exposes volume as a mutable SharedObject property. */
  useEffect(() => {
    if (silent) fullOnRetry.current = true;
    const tick = () => {
      player.volume = alarmGain(
        performance.now() - startedAt.current,
        !!activeAlarm?.gradualVolume && !fullOnRetry.current,
        silent,
      );
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [activeId, activeAlarm?.gradualVolume, player, silent]);
  /* eslint-enable react-hooks/immutability */
  return null;
}
