import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { NativeAlarmConfig } from '../features/alarms/native-config';
export {
  nativeConfig,
  timerConfig,
  type NativeAlarmConfig,
} from '../features/alarms/native-config';

type AlarmModule = {
  pickAlarmTone(existingUri: string | null): Promise<{ uri: string | null; name: string } | null>;
  scheduleAlarm(config: NativeAlarmConfig): Promise<void>;
  cancelAlarm(id: string): Promise<void>;
  stopAlarm(id: string): Promise<void>;
  setFaceWashQuiet(id: string, quiet: boolean): Promise<void>;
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
