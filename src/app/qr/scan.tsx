import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { router } from 'expo-router';
import { QRScanner } from '@/components/QRScanner';
import { useApp } from '@/store/AppProvider';
import { matchingQR } from '@/utils/qr';
import { StopAlarmTest } from '@/components/StopAlarmTest';
export default function DismissScanner() {
  const app = useApp(),
    completed = useRef(false);
  const alarm = app.activeAlarm;
  const names = app.activeCodes
    .filter((q) => alarm?.qrIds.includes(q.id))
    .map((q) => q.name)
    .join(' or ');
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.replace('/alarm/ringing');
      return true;
    });
    return () => sub.remove();
  }, []);
  const detected = useCallback(
    async (hash: string) => {
      if (completed.current) return;
      if (!alarm || !matchingQR(hash, alarm.qrIds, app.activeCodes))
        throw new Error(
          `This code cannot stop this alarm. Scan ${names || 'an assigned QR code or barcode'}.`,
        );
      if (!app.activeId) return;
      const stage = await app.verifyActiveQR(hash, app.activeId, app.activeOccurrence);
      completed.current = true;
      router.replace(stage === 'face_wash_required' ? '/alarm/face-wash' : '/');
    },
    [alarm, app, names],
  );
  return (
    <QRScanner
      key={app.activeId}
      accessory={<StopAlarmTest expectedId={app.activeId} />}
      locked
      description={`Scan ${names || 'an assigned QR code or barcode'} ${alarm?.faceWashEnabled ? 'to start your wake-up challenge' : 'to stop your alarm'}.`}
      onClose={() => router.replace('/alarm/ringing')}
      onDetected={detected}
    />
  );
}
