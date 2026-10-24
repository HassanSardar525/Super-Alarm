import { useEffect } from 'react';
import { Vibration } from 'react-native';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useApp, reportError } from '../store/AppProvider';
export function PreviewAudio() {
  const { activeId, alarms } = useApp();
  const player = useAudioPlayer(require('../../assets/preview-alarm.wav'));
  const vibrate = activeId === '__timer__' || alarms.find((a) => a.id === activeId)?.vibrate;
  useEffect(() => {
    if (!activeId) {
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
  }, [activeId, player, vibrate]);
  return null;
}
