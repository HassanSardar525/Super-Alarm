import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { router } from 'expo-router';
import { FaceWashSession } from '@/components/FaceWashSession';
import { useApp } from '@/store/AppProvider';

export default function FaceWashChallenge() {
  const app = useApp();
  const id = app.activeId;
  const alarm = app.activeAlarm;
  const eligible = !!id && !!alarm?.faceWashEnabled && app.dismissStage === 'face_wash_required';
  useEffect(() => {
    if (!eligible) router.replace(id ? '/alarm/ringing' : '/');
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.replace('/alarm/ringing');
      return true;
    });
    return () => sub.remove();
  }, [eligible, id]);
  if (!eligible) return null;
  return (
    <FaceWashSession
      key={id}
      alarm
      alarmId={id}
      savedConfig={app.activeFaceWashConfig}
      onStopTest={
        app.isActiveTest
          ? async () => {
              await app.stopTest(id);
              router.replace('/settings');
            }
          : undefined
      }
      onCancel={() => router.replace('/alarm/ringing')}
      onEmergency={() => router.replace('/alarm/emergency')}
      onSuccess={async () => {
        await app.stopActive('face_wash', id);
        router.replace('/');
      }}
    />
  );
}
