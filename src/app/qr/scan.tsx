import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { Button } from 'react-native-paper';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { QRScanner } from '@/components/QRScanner';
import { useApp } from '@/store/AppProvider';
import { matchingQR } from '@/utils/qr';
import { StopAlarmTest } from '@/components/StopAlarmTest';
export default function DismissScanner() {
  const app = useApp(),
    completed = useRef(false);
  const scannerSession = useRef<{ occurrence: string; id: string } | null>(null);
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
      key={app.activeOccurrence ?? app.activeId}
      accessory={
        <>
          <StopAlarmTest expectedId={app.activeId} />
          {app.emergencyAvailable && (
            <Button mode="contained-tonal" onPress={() => router.replace('/alarm/emergency')}>
              Emergency Dismiss
            </Button>
          )}
        </>
      }
      onCameraFailure={() => {
        if (!app.activeId || !app.activeOccurrence) return;
        if (scannerSession.current?.occurrence !== app.activeOccurrence) {
          scannerSession.current = { occurrence: app.activeOccurrence, id: Crypto.randomUUID() };
        }
        void app
          .recordCameraFailure(app.activeId, app.activeOccurrence, scannerSession.current.id, null)
          .catch(console.error);
      }}
      locked
      description={`Scan ${names || 'an assigned QR code or barcode'} ${alarm?.faceWashEnabled ? 'to start your wake-up challenge' : 'to stop your alarm'}.`}
      onClose={() => router.replace('/alarm/ringing')}
      onDetected={detected}
    />
  );
}
