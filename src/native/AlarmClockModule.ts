import { requireOptionalNativeModule } from 'expo';
import type { SystemTones } from '../theme/colors';
import { Platform } from 'react-native';
import type { NativeAlarmConfig } from '../features/alarms/native-config';
import type { AlarmReadiness } from '../features/alarms/readiness';
import type { FaceWashAttempt, FaceWashRuntime } from '../features/face-wash/attempt';
export {
  nativeConfig,
  timerConfig,
  type NativeAlarmConfig,
} from '../features/alarms/native-config';

type AlarmModule = {
  getAlarmReadiness(): Promise<AlarmReadiness>;
  openAlarmSettings(
    target: 'sound' | 'background' | 'battery' | 'power' | 'channel',
  ): Promise<void>;
  startTestAlarm(config: NativeAlarmConfig): Promise<void>;
  stopTestAlarm(id: string): Promise<void>;
  getTestAlarm(): Promise<{ id: string; triggerAt: number; testExpiresAt: number } | null>;
  pickAlarmTone(existingUri: string | null): Promise<{ uri: string | null; name: string } | null>;
  scheduleAlarm(config: NativeAlarmConfig): Promise<void>;
  cancelAlarm(id: string): Promise<void>;
  stopAlarm(id: string, occurrence: string, method: 'normal' | 'qr' | 'emergency'): Promise<void>;
  recordCameraFailure?(
    id: string,
    occurrence: string,
    scanner: string | null,
    wash: string | null,
  ): Promise<void>;
  getSystemColors?(): Promise<SystemTones | null>;
  getFaceWashState(): Promise<FaceWashRuntime | null>;
  beginFaceWashAttempt(id: string, occurrenceId: string, token: string): Promise<FaceWashAttempt>;
  completeFaceWashAttempt(id: string, occurrenceId: string, token: string): Promise<void>;
  abortFaceWashAttempt(id: string, occurrenceId: string, token: string): Promise<boolean>;
  snoozeAlarm(id: string, minutes: number): Promise<void>;
  rescheduleAll(alarms: NativeAlarmConfig[]): Promise<void>;
  canScheduleExactAlarms(): Promise<boolean>;
  requestExactAlarmPermission(): Promise<void>;
  canUseFullScreenIntent(): Promise<boolean>;
  requestFullScreenIntentPermission(): Promise<void>;
  notificationsAllowed(): Promise<boolean>;
  requestNotificationPermission(): Promise<void>;
  getActiveAlarm(): Promise<string | null>;
  getConsumedAlarmIds(): Promise<string[]>;
  acknowledgeConsumed(ids: string[]): Promise<void>;
  getScheduledAlarmIds(): Promise<string[]>;
  getScheduledAlarms(): Promise<{ id: string; triggerAt: number }[]>;
  addListener(
    event: 'onAlarmChanged',
    listener: (event: { id: string | null }) => void,
  ): { remove(): void };
};
export const nativeAlarm =
  Platform.OS === 'android' ? requireOptionalNativeModule<AlarmModule>('ExpoAlarmClock') : null;
export const isPreview = nativeAlarm === null;
