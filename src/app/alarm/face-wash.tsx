import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { FaceWashSession } from '@/components/FaceWashSession';
import { exerciseReps } from '@/features/face-wash/challenges';
import { useApp } from '@/store/AppProvider';

export default function FaceWashChallenge() {
  const app = useApp();
  const focused = useIsFocused();
  const id = app.activeId;
  const alarm = app.activeAlarm;
  const [attempt] = useState(app.activeWashAttempt);
  const eligible =
    !!id &&
    !!alarm?.faceWashEnabled &&
    app.dismissStage === 'face_wash_required' &&
    !!attempt &&
    app.activeWashAttempt?.token === attempt.token;
  useEffect(() => {
    if (!eligible && focused) router.replace(id ? '/qr/scan' : '/');
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.replace('/alarm/ringing');
      return true;
    });
    return () => sub.remove();
  }, [eligible, id, focused]);
  if (!eligible) return null;
  return (
    <FaceWashSession
      key={attempt?.token}
      alarm
      washAttempt={attempt ?? undefined}
      onAbort={async () => {
        if (attempt) await app.abortWash(attempt);
      }}
      exercise={attempt.exercise}
      savedConfig={
        attempt.exercise
          ? {
              ...app.activeFaceWashConfig,
              requiredCycles: exerciseReps(attempt.exercise, attempt.exerciseReps),
            }
          : app.activeFaceWashConfig
      }
      onStopTest={
        app.isActiveTest
          ? async () => {
              await app.stopTest(id);
              router.replace('/settings');
            }
          : undefined
      }
      onCancel={() => router.replace('/alarm/ringing')}
      onCameraFailure={async () => {
        await app.recordCameraFailure(attempt.alarmId, attempt.occurrenceId, null, attempt.token);
      }}
      onEmergency={app.emergencyAvailable ? () => router.replace('/alarm/emergency') : undefined}
      onSuccess={async () => {
        if (!attempt) throw new Error('Scan your assigned code again.');
        await app.completeWash(attempt);
        router.replace('/');
      }}
    />
  );
}
