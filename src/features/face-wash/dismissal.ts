import type { AlarmDismissStage } from './config';
export function canEmergencyDismiss(
  alarm: { emergencyDismissEnabled?: boolean } | undefined,
  recoveryAvailable: boolean,
) {
  return !!alarm && (alarm.emergencyDismissEnabled !== false || recoveryAvailable);
}
export type DismissalMethod = 'normal' | 'qr' | 'face_wash' | 'emergency';
export function assertDismissalAllowed(
  alarm:
    | { qrRequired: boolean; faceWashEnabled: boolean; emergencyDismissEnabled?: boolean }
    | undefined,
  method: DismissalMethod,
  stage: AlarmDismissStage,
  recoveryAvailable = false,
) {
  if (method === 'emergency') {
    if (!canEmergencyDismiss(alarm, recoveryAvailable))
      throw new Error('Emergency dismissal is unavailable for this alarm.');
    return;
  }
  if (!alarm?.qrRequired) return;
  if (alarm.faceWashEnabled) {
    if (method !== 'face_wash' || stage !== 'face_wash_required')
      throw new Error('Scan your QR and complete Face Wash Challenge first.');
  } else if (method !== 'qr') throw new Error('Scan your assigned QR first.');
}
