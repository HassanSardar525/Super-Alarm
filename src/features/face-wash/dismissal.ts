import type { AlarmDismissStage } from './config';
export type DismissalMethod = 'normal' | 'qr' | 'face_wash' | 'emergency';
export function assertDismissalAllowed(
  alarm: { qrRequired: boolean; faceWashEnabled: boolean } | undefined,
  method: DismissalMethod,
  stage: AlarmDismissStage,
) {
  if (method === 'emergency' || !alarm?.qrRequired) return;
  if (alarm.faceWashEnabled) {
    if (method !== 'face_wash' || stage !== 'face_wash_required')
      throw new Error('Scan your QR and complete Face Wash Challenge first.');
  } else if (method !== 'qr') throw new Error('Scan your assigned QR first.');
}
