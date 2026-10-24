import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { messageOf, reportError, showNotice, offerUndo } from '../services/notices';
import * as Crypto from 'expo-crypto';
import { getState, setState } from '../database';
import * as repository from '../database/repositories';
import * as alarmService from '../services/alarm.service';
import { nativeAlarm, timerConfig } from '../native/AlarmClockModule';
import { nextOccurrence } from '../utils/time';
import { duplicateQR, matchingQR, isCodeFormat, type CodeFormat } from '../utils/qr';
import {
  FACE_WASH_MODEL_VERSION,
  FACE_WASH_DEFAULTS,
  FACE_WASH_CONFIG_KEY,
  normalizeFaceWashConfig,
  validateFaceWashConfig,
  type FaceWashConfig,
  UNTESTED_FACE_WASH,
  type FaceWashCapability,
  type AlarmDismissStage,
} from '../features/face-wash/config';
import { assertDismissalAllowed } from '../features/face-wash/dismissal';
import {
  INITIAL_STOPWATCH,
  INITIAL_TIMER,
  type Alarm,
  type SavedQR,
  type StopwatchState,
  type ThemeMode,
  type TimerState,
} from '../types';

export { messageOf, reportError } from '../services/notices';

type Store = {
  ready: boolean;
  error: string | null;
  alarms: Alarm[];
  qrs: SavedQR[];
  timer: TimerState;
  stopwatch: StopwatchState;
  mode: ThemeMode;
  onboarding: boolean;
  activeId: string | null;
  scheduledAt: Record<string, number>;
  refresh(): Promise<void>;
  saveAlarm(alarm: Alarm): Promise<void>;
  deleteAlarm(id: string): Promise<void>;
  addQR(name: string, hash: string, format?: CodeFormat): Promise<void>;
  renameQR(id: string, name: string): Promise<void>;
  deleteQR(id: string): Promise<void>;
  setTimer(state: TimerState): Promise<void>;
  setStopwatch(state: StopwatchState): Promise<void>;
  setMode(mode: ThemeMode): Promise<void>;
  completeOnboarding(): Promise<void>;
  dismissStage: AlarmDismissStage;
  faceWashCapability: FaceWashCapability;
  faceWashConfig: FaceWashConfig;
  setFaceWashConfig(config: FaceWashConfig): Promise<void>;
  recordFaceWashTest(): Promise<void>;
  verifyActiveQR(hash: string, expectedId: string): Promise<'completed' | 'face_wash_required'>;
  stopActive(method?: 'normal' | 'face_wash' | 'emergency', expectedId?: string): Promise<void>;
  snoozeActive(): Promise<void>;
  testAlarm(seconds: number, id: string): Promise<void>;
};
const Context = createContext<Store | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false),
    [error, setError] = useState<string | null>(null);
  const [alarms, setAlarms] = useState<Alarm[]>([]),
    [qrs, setQRs] = useState<SavedQR[]>([]);
  const [timer, updateTimer] = useState(INITIAL_TIMER),
    [stopwatch, updateStopwatch] = useState(INITIAL_STOPWATCH);
  const [mode, updateMode] = useState<ThemeMode>('system'),
    [onboarding, setOnboarding] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [faceWashCapability, setFaceWashCapability] = useState(UNTESTED_FACE_WASH);
  const [faceWashConfig, updateFaceWashConfig] = useState<FaceWashConfig>({
    ...FACE_WASH_DEFAULTS,
  });
  const [dismissal, setDismissal] = useState<{ id: string | null; stage: AlarmDismissStage }>({
    id: null,
    stage: 'ringing',
  });
  const dismissalRef = useRef(dismissal);
  const transition = (id: string | null, stage: AlarmDismissStage) => {
    dismissalRef.current = { id, stage };
    setDismissal({ id, stage });
  };
  const [scheduledAt, setScheduledAt] = useState<Record<string, number>>({});
  const current = useRef({ alarms, timer, activeId });
  useLayoutEffect(() => {
    current.current = { alarms, timer, activeId };
  }, [alarms, timer, activeId]);
  const queue = useRef(Promise.resolve());
  const serial = useCallback(<T,>(action: () => Promise<T>): Promise<T> => {
    const operation = queue.current.then(action);
    queue.current = operation.then(
      () => {},
      () => {},
    );
    return operation;
  }, []);
  const refresh = useCallback(async () => {
    const [all, codes, scheduled] = await Promise.all([
      repository.listAlarms(),
      repository.listQRs(),
      alarmService.scheduledTimes(),
    ]);
    setAlarms(all);
    setQRs(codes);
    setScheduledAt(scheduled);
  }, []);
  const reconcileConsumed = useCallback(async () => {
    if (!nativeAlarm) return;
    const consumed = await nativeAlarm.getConsumedAlarmIds();
    for (const alarm of await repository.listAlarms())
      if (consumed.includes(alarm.id) && !alarm.repeatDays.length)
        await repository.writeAlarm({ ...alarm, enabled: false });
    await nativeAlarm.acknowledgeConsumed(consumed);
    await refresh();
    setActiveId(await nativeAlarm.getActiveAlarm());
  }, [refresh]);
  useEffect(() => {
    void (async () => {
      try {
        await reconcileConsumed();
        const all = await repository.listAlarms();
        const [
          codes,
          savedTimer,
          savedStopwatch,
          savedMode,
          onboarded,
          previewActive,
          capability,
          detectionConfig,
        ] = await Promise.all([
          repository.listQRs(),
          getState('timer', INITIAL_TIMER),
          getState('stopwatch', INITIAL_STOPWATCH),
          getState<ThemeMode>('theme', 'system'),
          getState('onboarded', false),
          getState<string | null>('previewActive', null),
          getState('faceWashCapability', UNTESTED_FACE_WASH),
          getState<unknown>(FACE_WASH_CONFIG_KEY, FACE_WASH_DEFAULTS),
        ]);
        setAlarms(all);
        setQRs(codes);
        updateTimer(savedTimer);
        updateStopwatch(savedStopwatch);
        updateMode(savedMode);
        setOnboarding(onboarded);
        setFaceWashCapability(capability);
        updateFaceWashConfig(normalizeFaceWashConfig(detectionConfig));
        if (!nativeAlarm) setActiveId(previewActive);
        // Permission revocation must not prevent opening settings to repair access.
        try {
          await alarmService.reconcile(all);
          if (nativeAlarm && savedTimer.targetEnd && savedTimer.targetEnd > Date.now())
            await nativeAlarm.scheduleAlarm(timerConfig(savedTimer.targetEnd));
        } catch (schedulingError) {
          reportError(schedulingError);
        }
        setScheduledAt(await alarmService.scheduledTimes());
        setReady(true);
      } catch (err) {
        console.error(err);
        setError(messageOf(err));
      }
    })();
  }, [reconcileConsumed]);
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void serial(reconcileConsumed).catch(reportError);
    });
    const nativeSub = nativeAlarm?.addListener('onAlarmChanged', () => {
      void serial(reconcileConsumed).catch(reportError);
    });
    return () => {
      sub.remove();
      nativeSub?.remove();
    };
  }, [ready, reconcileConsumed, serial]);
  useEffect(() => {
    if (!ready || nativeAlarm) return;
    let checking = false;
    const tick = async () => {
      if (checking || AppState.currentState !== 'active' || current.current.activeId) return;
      checking = true;
      try {
        await serial(async () => {
          const schedules = await getState<alarmService.PreviewSchedule>('previewSchedule', {});
          const due = Object.entries(schedules).find(
            ([id, item]) =>
              item.target <= Date.now() &&
              current.current.alarms.some((a) => a.id === id && a.enabled),
          );
          if (due) {
            const [id] = due;
            const alarm = current.current.alarms.find((a) => a.id === id)!;
            if (alarm.repeatDays.length)
              schedules[id] = { target: nextOccurrence(alarm), revision: alarm.updatedAt };
            else {
              delete schedules[id];
              await repository.writeAlarm({ ...alarm, enabled: false });
            }
            await setState('previewSchedule', schedules);
            await setState('previewActive', id);
            setActiveId(id);
            await refresh();
          } else if (
            current.current.timer.targetEnd &&
            current.current.timer.targetEnd <= Date.now() &&
            !current.current.timer.finished
          ) {
            const finished = {
              ...current.current.timer,
              remaining: 0,
              targetEnd: null,
              finished: true,
            };
            await setState('timer', finished);
            updateTimer(finished);
            await setState('previewActive', '__timer__');
            setActiveId('__timer__');
          }
        });
      } catch (err) {
        reportError(err);
      } finally {
        checking = false;
      }
    };
    const interval = setInterval(() => {
      void tick();
    }, 500);
    return () => clearInterval(interval);
  }, [ready, refresh, serial]);
  const stopActive = async (
    method: 'normal' | 'qr' | 'face_wash' | 'emergency' = 'normal',
    expectedId?: string,
  ) => {
    const id = current.current.activeId;
    if (!id) return;
    if (expectedId && id !== expectedId) throw new Error('The active alarm has changed.');
    const alarm = current.current.alarms.find((a) => a.id === id.replace(/^test:/, ''));
    assertDismissalAllowed(
      alarm,
      method,
      dismissalRef.current.id === id ? dismissalRef.current.stage : 'ringing',
    );
    if (nativeAlarm) {
      await nativeAlarm.stopAlarm(id);
      await reconcileConsumed();
    } else {
      await setState('previewActive', null);
      setActiveId(null);
    }
    transition(id, method === 'emergency' ? 'emergency_dismissed' : 'completed');
    if (id === '__timer__') {
      const reset = { ...current.current.timer, targetEnd: null, remaining: 0, finished: true };
      await setState('timer', reset);
      updateTimer(reset);
    }
    showNotice({
      message:
        method === 'emergency'
          ? 'Alarm dismissed using failsafe.'
          : method === 'face_wash'
            ? 'Face wash complete. Good morning.'
            : id === '__timer__'
              ? 'Timer stopped'
              : 'Alarm dismissed',
      icon: 'check-circle-outline',
    });
  };
  const value: Store = {
    ready,
    error,
    alarms,
    qrs,
    timer,
    stopwatch,
    mode,
    onboarding,
    activeId,
    dismissStage:
      dismissal.id === activeId
        ? dismissal.stage
        : alarms.find((a) => a.id === activeId?.replace(/^test:/, ''))?.qrRequired
          ? 'qr_required'
          : 'ringing',
    faceWashCapability,
    faceWashConfig,
    setFaceWashConfig: (config) =>
      serial(async () => {
        validateFaceWashConfig(config);
        const next = { ...config };
        await setState(FACE_WASH_CONFIG_KEY, next);
        updateFaceWashConfig(next);
      }),
    recordFaceWashTest: async () => {
      const capability = {
        tested: true,
        successful: true,
        testedAt: Date.now(),
        modelVersion: FACE_WASH_MODEL_VERSION,
      };
      await setState('faceWashCapability', capability);
      setFaceWashCapability(capability);
    },
    verifyActiveQR: (hash, expectedId) =>
      serial(async () => {
        const id = current.current.activeId;
        if (id !== expectedId) throw new Error('The active alarm has changed.');
        const alarm = current.current.alarms.find((a) => a.id === id?.replace(/^test:/, ''));
        if (!id || !alarm || !matchingQR(hash, alarm.qrIds, await repository.listQRs()))
          throw new Error('Scan a QR code or barcode assigned to this alarm.');
        if (alarm.faceWashEnabled) {
          transition(id, 'face_wash_required');
          return 'face_wash_required';
        }
        await stopActive('qr', id);
        return 'completed';
      }),
    scheduledAt,
    refresh,
    saveAlarm: (alarm) =>
      serial(async () => {
        const previous = current.current.alarms.find((a) => a.id === alarm.id);
        await alarmService.saveAlarm(alarm, previous);
        await refresh();
        showNotice({
          message: !previous
            ? 'Alarm created'
            : previous.enabled !== alarm.enabled
              ? alarm.enabled
                ? 'Alarm enabled'
                : 'Alarm disabled'
              : 'Alarm updated',
          icon: alarm.enabled ? 'alarm-check' : 'alarm-off',
        });
      }),
    deleteAlarm: (id) =>
      serial(async () => {
        const alarm = (await repository.listAlarms()).find((item) => item.id === id);
        if (!alarm) throw new Error('This alarm has already been deleted.');
        if (current.current.activeId?.replace(/^test:/, '') === id)
          throw new Error('Dismiss the ringing alarm before deleting it.');
        const triggerAt = (await alarmService.scheduledTimes())[id];
        await alarmService.deleteAlarm(id);
        await refresh();
        offerUndo(
          'Alarm deleted',
          () =>
            serial(async () => {
              if ((await repository.listAlarms()).some((item) => item.id === id))
                throw new Error('This alarm is already in your list.');
              await alarmService.restoreAlarm({ ...alarm, updatedAt: Date.now() }, triggerAt);
              await refresh();
            }),
          'Alarm restored',
        );
      }),
    addQR: (name, hash, format = 'qr') =>
      serial(async () => {
        if (!name.trim()) throw new Error('Name your code first.');
        if (!isCodeFormat(format)) throw new Error('This code format is unsupported.');
        const duplicate = duplicateQR(hash, await repository.listQRs());
        if (duplicate) throw new Error(`This code is already saved as “${duplicate.name}”.`);
        await repository.addQR({
          id: Crypto.randomUUID(),
          name: name.trim(),
          payloadHash: hash,
          format,
          createdAt: Date.now(),
        });
        await refresh();
        showNotice({
          message: 'Code saved',
          icon: format === 'qr' ? 'qrcode-scan' : 'barcode-scan',
        });
      }),
    renameQR: (id, name) =>
      serial(async () => {
        await repository.renameQR(id, name);
        await refresh();
        showNotice({ message: 'Code renamed', icon: 'pencil-outline' });
      }),
    deleteQR: (id) =>
      serial(async () => {
        const qr = (await repository.listQRs()).find((item) => item.id === id);
        if (!qr) throw new Error('This code has already been deleted.');
        await repository.removeQR(id);
        await refresh();
        offerUndo(
          'Code deleted',
          () =>
            serial(async () => {
              if (
                (await repository.listQRs()).some(
                  (item) => item.id === qr.id || item.payloadHash === qr.payloadHash,
                )
              )
                throw new Error('This code is already in your library.');
              await repository.addQR(qr);
              await refresh();
            }),
          'Code restored',
        );
      }),
    setTimer: (state) =>
      serial(async () => {
        if (nativeAlarm) {
          if (state.targetEnd) {
            if (!(await nativeAlarm.notificationsAllowed()))
              throw new Error(
                'Allow notifications in Alarm reliability settings to start the timer.',
              );
            await nativeAlarm.scheduleAlarm(timerConfig(state.targetEnd));
          } else await nativeAlarm.cancelAlarm('__timer__');
        }
        await setState('timer', state);
        updateTimer(state);
      }),
    setStopwatch: (state) =>
      serial(async () => {
        await setState('stopwatch', state);
        updateStopwatch(state);
      }),
    setMode: async (newMode) => {
      await setState('theme', newMode);
      updateMode(newMode);
    },
    completeOnboarding: async () => {
      await setState('onboarded', true);
      setOnboarding(true);
    },
    stopActive: (method, expectedId) => serial(() => stopActive(method, expectedId)),
    snoozeActive: () =>
      serial(async () => {
        const id = current.current.activeId,
          alarm = current.current.alarms.find((a) => a.id === id?.replace(/^test:/, ''));
        if (!id || !alarm?.snoozeEnabled) throw new Error('Snooze is unavailable.');
        transition(null, 'ringing');
        if (nativeAlarm) {
          await nativeAlarm.snoozeAlarm(id, alarm.snoozeMinutes);
          if (!id.startsWith('test:')) await repository.writeAlarm({ ...alarm, enabled: true });
          await refresh();
          setActiveId(await nativeAlarm.getActiveAlarm());
        } else {
          await repository.writeAlarm({ ...alarm, enabled: true });
          const schedules = await getState<alarmService.PreviewSchedule>('previewSchedule', {});
          schedules[id] = {
            target: Date.now() + alarm.snoozeMinutes * 60000,
            revision: alarm.updatedAt,
            snoozed: true,
          };
          await setState('previewSchedule', schedules);
          await setState('previewActive', null);
          setActiveId(null);
          await refresh();
        }
        showNotice({ message: `Snoozed for ${alarm.snoozeMinutes} min`, icon: 'alarm-snooze' });
      }),
    testAlarm: (seconds, id) =>
      serial(async () => {
        if (!__DEV__) throw new Error('Test alarms are available only in development.');
        const alarm = current.current.alarms.find((a) => a.id === id);
        if (!alarm) throw new Error('Create an alarm first.');
        if (nativeAlarm) {
          const { nativeConfig } = await import('../native/AlarmClockModule');
          await nativeAlarm.scheduleAlarm({
            ...nativeConfig(alarm, Date.now() + seconds * 1000),
            id: `test:${id}`,
            repeatDays: [],
          });
        } else {
          await repository.writeAlarm({ ...alarm, enabled: true });
          const schedules = await getState<alarmService.PreviewSchedule>('previewSchedule', {});
          schedules[id] = { target: Date.now() + seconds * 1000, revision: alarm.updatedAt };
          await setState('previewSchedule', schedules);
          await refresh();
        }
      }),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
