import { readPalette, type Palette } from '../theme/colors';
import { exerciseReps } from '../features/face-wash/challenges';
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
import {
  sameWashAttempt,
  type FaceWashRuntime,
  requireWashAttempt,
  type FaceWashAttempt,
} from '../features/face-wash/attempt';
import { assertDismissalAllowed, canEmergencyDismiss } from '../features/face-wash/dismissal';
import {
  ALARM_TEST_KEY,
  assertTestIdentity,
  createAlarmTest,
  readAlarmTest,
  resolveActiveAlarm,
  testNativeConfig,
  type AlarmTestSession,
} from '../features/alarms/test-session';
import { submitAlarmTest } from '../services/alarm-test.service';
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
  appearanceReady: boolean;
  error: string | null;
  alarms: Alarm[];
  qrs: SavedQR[];
  timer: TimerState;
  stopwatch: StopwatchState;
  mode: ThemeMode;
  palette: Palette;
  setPalette(palette: Palette): Promise<void>;
  onboarding: boolean;
  activeId: string | null;
  activeAlarm: Alarm | undefined;
  activeCodes: SavedQR[];
  activeFaceWashConfig: FaceWashConfig;
  activeWashAttempt: FaceWashAttempt | null;
  activeOccurrence: string | null;
  emergencyAvailable: boolean;
  cameraRecoveryAvailable: boolean;
  recordCameraFailure(
    id: string,
    occurrence: string,
    scanner: string | null,
    wash: string | null,
  ): Promise<void>;
  completeWash(expected: FaceWashAttempt): Promise<void>;
  abortWash(expected: FaceWashAttempt): Promise<void>;
  testSession: AlarmTestSession | null;
  isActiveTest: boolean;
  stopTest(expectedId: string): Promise<void>;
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
  verifyActiveQR(
    hash: string,
    expectedId: string,
    expectedOccurrence: string | null,
  ): Promise<'completed' | 'face_wash_required'>;
  stopActive(
    method?: 'normal' | 'emergency',
    expectedId?: string,
    occurrence?: string | null,
  ): Promise<void>;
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
  const [palette, updatePalette] = useState<Palette>('mint');
  const [appearanceReady, setAppearanceReady] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [testSession, setTestSession] = useState<AlarmTestSession | null>(null);
  const hasTest = testSession !== null;
  const testRef = useRef<AlarmTestSession | null>(null);
  const rememberTest = useCallback((session: AlarmTestSession | null) => {
    testRef.current = session;
    setTestSession(session);
  }, []);
  const [faceWashCapability, setFaceWashCapability] = useState(UNTESTED_FACE_WASH);
  const [faceWashConfig, updateFaceWashConfig] = useState<FaceWashConfig>({
    ...FACE_WASH_DEFAULTS,
  });
  const [dismissal, setDismissal] = useState<{ id: string | null; stage: AlarmDismissStage }>({
    id: null,
    stage: 'ringing',
  });
  const dismissalRef = useRef(dismissal);
  const transition = useCallback((id: string | null, stage: AlarmDismissStage) => {
    dismissalRef.current = { id, stage };
    setDismissal({ id, stage });
  }, []);
  const [nativeRuntime, setNativeRuntime] = useState<FaceWashRuntime | null>(null);
  const activeRuntime = nativeRuntime?.alarmId === activeId ? nativeRuntime : null;
  const [previewOccurrence, setPreviewOccurrence] = useState<string | null>(null);
  const previewOccurrenceRef = useRef<string | null>(null);
  const activeOccurrence = nativeAlarm ? (activeRuntime?.occurrenceId ?? null) : previewOccurrence;
  const [washAttempt, setWashAttempt] = useState<FaceWashAttempt | null>(null);
  const washRef = useRef<FaceWashAttempt | null>(null);
  const [washConfig, setWashConfig] = useState<FaceWashConfig | null>(null);
  const rememberWash = useCallback((attempt: FaceWashAttempt | null) => {
    const sampled = attempt
      ? { ...attempt, deadlineAt: performance.now() + attempt.remainingMs }
      : null;
    washRef.current = sampled;
    setWashAttempt(sampled);
    if (!attempt) setWashConfig(null);
  }, []);
  const syncWash = useCallback(async () => {
    if (!nativeAlarm || typeof nativeAlarm.getFaceWashState !== 'function') return;
    const runtime = await nativeAlarm.getFaceWashState();
    setNativeRuntime(runtime);
    const owned = washRef.current;
    if (runtime?.attempt && !sameWashAttempt(owned, runtime.attempt)) {
      // A new JS runtime must require a new scan, rather than inventing motion progress.
      await nativeAlarm.abortFaceWashAttempt(
        runtime.alarmId,
        runtime.occurrenceId,
        runtime.attempt.token,
      );
    }
    if (owned && !sameWashAttempt(owned, runtime?.attempt ?? null)) {
      rememberWash(null);
      transition(owned.alarmId, 'qr_required');
    }
  }, [rememberWash, transition]);
  const [scheduledAt, setScheduledAt] = useState<Record<string, number>>({});
  const current = useRef({ alarms, timer, activeId });
  const updateActive = useCallback((id: string | null) => {
    if (!nativeAlarm && current.current.activeId !== id) {
      previewOccurrenceRef.current = id ? Crypto.randomUUID() : null;
      setPreviewOccurrence(previewOccurrenceRef.current);
    }
    current.current.activeId = id;
    setActiveId(id);
  }, []);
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
  const syncTestSession = useCallback(async () => {
    const saved = await getState<unknown>(ALARM_TEST_KEY, null);
    let session = readAlarmTest(saved);
    if (nativeAlarm && typeof nativeAlarm.getTestAlarm === 'function') {
      const nativeTest = await nativeAlarm.getTestAlarm();
      if (
        nativeTest &&
        (!session || nativeTest.id !== session.id || session.expiresAt <= Date.now())
      )
        await nativeAlarm.stopTestAlarm(nativeTest.id);
      if (!nativeTest || nativeTest.id !== session?.id) session = null;
    } else if (nativeAlarm) session = null;
    if (session && session.expiresAt <= Date.now()) session = null;
    if (!session && saved != null) {
      await setState(ALARM_TEST_KEY, null);
      if (!nativeAlarm) {
        const preview = await getState<string | null>('previewActive', null);
        if (preview?.startsWith('test:')) {
          await setState('previewActive', null);
          updateActive(null);
        }
      }
    }
    if (!nativeAlarm && !session) {
      const preview = await getState<string | null>('previewActive', null);
      if (preview?.startsWith('test:')) {
        await setState('previewActive', null);
        updateActive(null);
      }
    }
    rememberTest(session);
  }, [rememberTest, updateActive]);
  const reconcileConsumed = useCallback(async () => {
    await syncTestSession();
    if (!nativeAlarm) return;
    const consumed = await nativeAlarm.getConsumedAlarmIds();
    for (const alarm of await repository.listAlarms())
      if (consumed.includes(alarm.id) && !alarm.repeatDays.length)
        await repository.writeAlarm({ ...alarm, enabled: false });
    await nativeAlarm.acknowledgeConsumed(consumed);
    await refresh();
    updateActive(await nativeAlarm.getActiveAlarm());
    await syncWash();
  }, [refresh, syncTestSession, updateActive, syncWash]);
  const finishTest = useCallback(
    async (expectedId: string, quiet = false) => {
      assertTestIdentity(testRef.current, expectedId);
      if (nativeAlarm) {
        await nativeAlarm.stopTestAlarm(expectedId);
        updateActive(await nativeAlarm.getActiveAlarm());
      } else if ((await getState<string | null>('previewActive', null)) === expectedId) {
        await setState('previewActive', null);
        updateActive(null);
      }
      await setState(ALARM_TEST_KEY, null);
      rememberTest(null);
      if (dismissalRef.current.id === expectedId) transition(null, 'ringing');
      if (!quiet) showNotice({ message: 'Test alarm stopped', icon: 'alarm-check' });
    },
    [rememberTest, transition, updateActive],
  );
  useEffect(() => {
    void (async () => {
      try {
        const [savedMode, savedPalette] = await Promise.all([
          getState<ThemeMode>('theme', 'system'),
          getState<unknown>('appearancePalette', 'mint'),
        ]);
        updateMode(savedMode);
        updatePalette(readPalette(savedPalette));
        setAppearanceReady(true);
        await reconcileConsumed();
        const all = await repository.listAlarms();
        const [
          codes,
          savedTimer,
          savedStopwatch,
          onboarded,
          previewActive,
          capability,
          detectionConfig,
        ] = await Promise.all([
          repository.listQRs(),
          getState('timer', INITIAL_TIMER),
          getState('stopwatch', INITIAL_STOPWATCH),
          getState('onboarded', false),
          getState<string | null>('previewActive', null),
          getState('faceWashCapability', UNTESTED_FACE_WASH),
          getState<unknown>(FACE_WASH_CONFIG_KEY, FACE_WASH_DEFAULTS),
        ]);
        setAlarms(all);
        setQRs(codes);
        updateTimer(savedTimer);
        updateStopwatch(savedStopwatch);
        setOnboarding(onboarded);
        setFaceWashCapability(capability);
        updateFaceWashConfig(normalizeFaceWashConfig(detectionConfig));
        if (!nativeAlarm) updateActive(previewActive);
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
  }, [reconcileConsumed, updateActive]);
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
    if (!ready || (nativeAlarm && !hasTest)) return;
    let checking = false;
    const tick = async () => {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        await serial(async () => {
          const session = testRef.current;
          if (session && session.expiresAt <= Date.now()) await finishTest(session.id, true);
          if (nativeAlarm) return;
          if (current.current.activeId && current.current.activeId !== testRef.current?.id) return;
          const schedules = await getState<alarmService.PreviewSchedule>('previewSchedule', {});
          const due = Object.entries(schedules).find(
            ([id, item]) =>
              item.target <= Date.now() &&
              current.current.alarms.some((a) => a.id === id && a.enabled),
          );
          if (due) {
            if (testRef.current) await finishTest(testRef.current.id, true);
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
            updateActive(id);
            await refresh();
          } else if (
            current.current.timer.targetEnd &&
            current.current.timer.targetEnd <= Date.now() &&
            !current.current.timer.finished
          ) {
            if (testRef.current) await finishTest(testRef.current.id, true);
            const finished = {
              ...current.current.timer,
              remaining: 0,
              targetEnd: null,
              finished: true,
            };
            await setState('timer', finished);
            updateTimer(finished);
            await setState('previewActive', '__timer__');
            updateActive('__timer__');
          } else if (
            !current.current.activeId &&
            testRef.current &&
            testRef.current.triggerAt <= Date.now()
          ) {
            await setState('previewActive', testRef.current.id);
            updateActive(testRef.current.id);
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
  }, [ready, refresh, serial, finishTest, updateActive, hasTest]);
  useEffect(() => {
    if (!ready || !activeId || !nativeAlarm) return;
    const tick = () => void serial(syncWash).catch(reportError);
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [ready, activeId, serial, syncWash]);
  const stopActive = async (
    method: 'normal' | 'qr' | 'emergency' = 'normal',
    expectedId?: string,
    expectedOccurrence?: string | null,
  ) => {
    const id = current.current.activeId;
    if (!id) return;
    if (expectedId && id !== expectedId) throw new Error('The active alarm has changed.');
    const alarm = resolveActiveAlarm(id, current.current.alarms, testRef.current);
    const runtime = nativeAlarm ? await nativeAlarm.getFaceWashState() : null;
    if (
      nativeAlarm &&
      (!expectedOccurrence ||
        runtime?.alarmId !== id ||
        runtime.occurrenceId !== expectedOccurrence)
    )
      throw new Error('The active alarm has changed.');
    if (!nativeAlarm && expectedOccurrence !== previewOccurrenceRef.current)
      throw new Error('The active alarm has changed.');
    if (method === 'emergency' && testRef.current?.id === id)
      throw new Error('Use Stop Test to stop a test alarm.');
    assertDismissalAllowed(
      alarm && {
        ...alarm,
        emergencyDismissEnabled: runtime?.emergencyDismissEnabled ?? alarm.emergencyDismissEnabled,
      },
      method,
      dismissalRef.current.id === id ? dismissalRef.current.stage : 'ringing',
      runtime?.recoveryAvailable === true,
    );
    if (testRef.current?.id === id) {
      await finishTest(id, true);
    } else if (nativeAlarm) {
      await nativeAlarm.stopAlarm(id, expectedOccurrence!, method);
      await reconcileConsumed();
    } else {
      await setState('previewActive', null);
      updateActive(null);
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
          : id === '__timer__'
            ? 'Timer stopped'
            : 'Alarm dismissed',
      icon: 'check-circle-outline',
    });
  };
  const activeAlarm = resolveActiveAlarm(activeId, alarms, testSession);
  const cameraRecoveryAvailable = activeRuntime?.recoveryAvailable === true;
  const value: Store = {
    ready,
    appearanceReady,
    error,
    alarms,
    qrs,
    timer,
    stopwatch,
    mode,
    palette,
    setPalette: (newPalette) =>
      serial(async () => {
        await setState('appearancePalette', newPalette);
        updatePalette(newPalette);
      }),
    onboarding,
    activeId,
    activeAlarm,
    cameraRecoveryAvailable,
    emergencyAvailable:
      !!activeOccurrence &&
      !!activeId &&
      testSession?.id !== activeId &&
      canEmergencyDismiss(
        activeAlarm && {
          ...activeAlarm,
          emergencyDismissEnabled:
            activeRuntime?.emergencyDismissEnabled ?? activeAlarm.emergencyDismissEnabled,
        },
        cameraRecoveryAvailable,
      ),
    recordCameraFailure: (id, occurrence, scanner, wash) =>
      serial(async () => {
        if (current.current.activeId !== id || !nativeAlarm?.recordCameraFailure) return;
        await nativeAlarm.recordCameraFailure(id, occurrence, scanner, wash);
        await syncWash();
      }),
    activeCodes: testSession?.id === activeId ? testSession.codes : qrs,
    activeFaceWashConfig:
      washConfig ?? (testSession?.id === activeId ? testSession.faceWashConfig : faceWashConfig),
    activeWashAttempt: washAttempt,
    activeOccurrence,
    abortWash: (expected) =>
      serial(async () => {
        if (!nativeAlarm) return;
        await nativeAlarm.abortFaceWashAttempt(
          expected.alarmId,
          expected.occurrenceId,
          expected.token,
        );
        if (sameWashAttempt(washRef.current, expected)) {
          rememberWash(null);
          transition(expected.alarmId, 'qr_required');
        }
      }),
    completeWash: (expected) =>
      serial(async () => {
        requireWashAttempt(washRef.current, expected);
        if (!nativeAlarm) throw new Error('Wake-up challenges require the Android app.');
        // Native validation and stopping are one atomic operation; never follow with a generic stop.
        await nativeAlarm.completeFaceWashAttempt(
          expected.alarmId,
          expected.occurrenceId,
          expected.token,
        );
        updateActive(await nativeAlarm.getActiveAlarm());
        rememberWash(null);
        transition(expected.alarmId, 'completed');
        if (testRef.current?.id === expected.alarmId) {
          await setState(ALARM_TEST_KEY, null);
          rememberTest(null);
        }
        await reconcileConsumed();
        showNotice({ message: 'Face wash complete. Good morning.', icon: 'check-circle-outline' });
      }),
    testSession,
    isActiveTest: !!testSession && testSession.id === activeId,
    stopTest: (expectedId) => serial(() => finishTest(expectedId)),
    dismissStage:
      dismissal.id === activeId
        ? dismissal.stage
        : resolveActiveAlarm(activeId, alarms, testSession)?.qrRequired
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
    verifyActiveQR: (hash, expectedId, expectedOccurrence) =>
      serial(async () => {
        const id = current.current.activeId;
        if (id !== expectedId) throw new Error('The active alarm has changed.');
        const alarm = resolveActiveAlarm(id, current.current.alarms, testRef.current);
        const codes =
          testRef.current?.id === id ? testRef.current.codes : await repository.listQRs();
        if (!id || !alarm || !matchingQR(hash, alarm.qrIds, codes))
          throw new Error('Scan a QR code or barcode assigned to this alarm.');
        if (alarm.faceWashEnabled) {
          if (!nativeAlarm || typeof nativeAlarm.beginFaceWashAttempt !== 'function')
            throw new Error('Timed challenges require an updated Android build.');
          const runtime = await nativeAlarm.getFaceWashState();
          if (!runtime || runtime.alarmId !== id || runtime.occurrenceId !== expectedOccurrence)
            throw new Error('The alarm occurrence changed. Open the scanner again.');
          const attempt = await nativeAlarm.beginFaceWashAttempt(
            id,
            runtime.occurrenceId,
            Crypto.randomUUID(),
          );
          if (attempt.exercise !== alarm.exercise) {
            await nativeAlarm.abortFaceWashAttempt(id, attempt.occurrenceId, attempt.token);
            throw new Error('The scheduled challenge changed. Open the scanner again.');
          }
          if (!sameWashAttempt(washRef.current, attempt)) {
            setWashConfig({
              ...(testRef.current?.id === id ? testRef.current.faceWashConfig : faceWashConfig),
            });
            rememberWash({
              ...attempt,
              exerciseReps: alarm.exercise
                ? exerciseReps(alarm.exercise, alarm.exerciseReps)
                : undefined,
            });
          }
          transition(id, 'face_wash_required');
          return 'face_wash_required';
        }
        await stopActive('qr', id, expectedOccurrence);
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
        if (current.current.activeId === id)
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
    stopActive: (method, expectedId, occurrence) =>
      serial(() => stopActive(method, expectedId, occurrence)),
    snoozeActive: () =>
      serial(async () => {
        if (testRef.current?.id === current.current.activeId)
          throw new Error('Snooze is disabled for test alarms.');
        const id = current.current.activeId,
          alarm = current.current.alarms.find((a) => a.id === id);
        if (!id || !alarm?.snoozeEnabled) throw new Error('Snooze is unavailable.');
        rememberWash(null);
        transition(null, 'ringing');
        if (nativeAlarm) {
          await nativeAlarm.snoozeAlarm(id, alarm.snoozeMinutes);
          if (!id.startsWith('test:')) await repository.writeAlarm({ ...alarm, enabled: true });
          await refresh();
          updateActive(await nativeAlarm.getActiveAlarm());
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
          updateActive(null);
          await refresh();
        }
        showNotice({ message: `Snoozed for ${alarm.snoozeMinutes} min`, icon: 'alarm-snooze' });
      }),
    testAlarm: (seconds, id) =>
      serial(async () => {
        if (testRef.current || current.current.activeId)
          throw new Error('Stop the current alarm or test before starting another test.');
        const alarm = (await repository.listAlarms()).find((a) => a.id === id);
        if (!alarm) throw new Error('Create an alarm first.');
        if (nativeAlarm) {
          if (typeof nativeAlarm.startTestAlarm !== 'function')
            throw new Error('Install the updated Android build to test alarms.');
          if ((await nativeAlarm.getActiveAlarm()) || (await nativeAlarm.getTestAlarm()))
            throw new Error('An alarm or test is already running.');
        }
        const config = normalizeFaceWashConfig(
          await getState(FACE_WASH_CONFIG_KEY, FACE_WASH_DEFAULTS),
        );
        const session = createAlarmTest(
          `test:${Crypto.randomUUID()}`,
          alarm,
          await repository.listQRs(),
          config,
          Date.now(),
          seconds,
        );
        await submitAlarmTest(session, {
          persist: async (next) => {
            await setState(ALARM_TEST_KEY, next);
            rememberTest(next);
          },
          schedule: async (test) => {
            if (nativeAlarm) await nativeAlarm.startTestAlarm(testNativeConfig(test));
          },
          cancel: async (testId) => {
            if (nativeAlarm) await nativeAlarm.stopTestAlarm(testId);
          },
        });
      }),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
