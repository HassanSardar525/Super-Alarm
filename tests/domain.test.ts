import { PALETTES, readPalette } from '../src/theme/colors';
import { paletteTones, seeds } from '../src/theme/tones';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  clockParts,
  durationText,
  lapStopwatch,
  nextOccurrence,
  pauseStopwatch,
  pauseTimer,
  resumeTimer,
  stopwatchElapsed,
  timerRemaining,
} from '../src/utils/time';
import {
  duplicateQR,
  matchingQR,
  validatePayload,
  SCANNABLE_CODE_TYPES,
  isCodeFormat,
} from '../src/utils/qr';
import {
  INITIAL_STOPWATCH,
  INITIAL_TIMER,
  type Alarm,
  type RepeatDay,
  type SavedQR,
} from '../src/types';
import { nativeConfig, timerConfig } from '../src/features/alarms/native-config';
import { consumeFaceWashEnable, requestFaceWashEnable } from '../src/features/face-wash/editor';
import {
  readinessRows,
  readinessSummary,
  type AlarmReadiness,
} from '../src/features/alarms/readiness';
import {
  assertTestIdentity,
  createAlarmTest,
  readAlarmTest,
  resolveActiveAlarm,
  testNativeConfig,
} from '../src/features/alarms/test-session';
import { submitAlarmTest } from '../src/services/alarm-test.service';
import {
  FACE_WASH_MODEL_VERSION,
  FACE_WASH_DEFAULTS,
  normalizeFaceWashConfig,
  validateFaceWashConfig,
  faceWashSessionConfig,
  isFaceWashValidated,
  UNTESTED_FACE_WASH,
} from '../src/features/face-wash/config';
import { assertDismissalAllowed } from '../src/features/face-wash/dismissal';
import { createNoticeQueue } from '../src/services/notice-queue';
import { alarmGain } from '../src/features/alarms/volume';
import {
  requireWashAttempt,
  sameWashAttempt,
  washSeconds,
} from '../src/features/face-wash/attempt';
const local = (year: number, month: number, day: number, hour: number, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime();
const alarm = (days: RepeatDay[] = []) => ({ hour: 7, minute: 0, repeatDays: days });

const testSource: Alarm = {
  id: 'source',
  hour: 7,
  minute: 15,
  label: 'Test source',
  enabled: false,
  repeatDays: [1, 2, 3, 4, 5],
  vibrate: true,
  snoozeEnabled: true,
  snoozeMinutes: 10,
  gradualVolume: false,
  ringtoneUri: 'content://media/internal/audio/media/4',
  ringtoneName: 'Morning tone',
  qrRequired: true,
  qrIds: ['bathroom'],
  faceWashEnabled: true,
  faceWashRequiredCycles: 3,
  createdAt: 10,
  updatedAt: 20,
};
const readyPhone: AlarmReadiness = {
  exactAllowed: true,
  notificationsAllowed: true,
  channelAllowed: true,
  fullScreenAllowed: true,
  alarmVolume: { current: 5, max: 10, muted: false },
  backgroundRestricted: false,
  batteryOptimized: false,
  powerSaveMode: false,
};

test('gradual alarm volume reaches the chosen limit, with silence taking priority', () => {
  assert.equal(alarmGain(0, true), 0.2);
  assert.ok(Math.abs(alarmGain(15000, true) - 0.6) < 0.0001);
  assert.equal(alarmGain(30000, true), 1);
  assert.equal(alarmGain(60000, true), 1);
  assert.equal(alarmGain(-100, true), 0.2);
  assert.equal(alarmGain(0, false), 1);
  assert.equal(alarmGain(15000, true, true), 0);
});

test('gradual volume survives native and test snapshots without changing the source', () => {
  const source = { ...testSource, gradualVolume: true };
  const session = createAlarmTest(
    'test:ramp',
    source,
    [{ id: 'bathroom', name: 'Soap', payloadHash: 'hash', format: 'ean13', createdAt: 0 }],
    FACE_WASH_DEFAULTS,
    1000,
  );
  source.gradualVolume = false;
  assert.equal(session.alarm.gradualVolume, true);
  const config = JSON.parse(JSON.stringify(testNativeConfig(session)));
  assert.equal(config.gradualVolume, true);
  assert.equal(config.faceWashEnabled, true);
  assert.equal(config.snoozeEnabled, false);
  assert.equal(nativeConfig(source, 10000).gradualVolume, false);
  assert.equal(timerConfig(10000).gradualVolume, false);
  const old = JSON.parse(JSON.stringify(session));
  delete old.alarm.gradualVolume;
  assert.equal(readAlarmTest(old)?.alarm.gradualVolume, false);
});

test('wash completion requires the exact active attempt and occurrence', () => {
  const attempt = { alarmId: 'alarm', occurrenceId: 'one', token: 'first', remainingMs: 20000 };
  requireWashAttempt(attempt, { ...attempt });
  assert.equal(sameWashAttempt(attempt, { ...attempt, remainingMs: 1000 }), true);
  for (const invalid of [
    null,
    { ...attempt, alarmId: 'other' },
    { ...attempt, occurrenceId: 'two' },
    { ...attempt, token: 'second' },
    { ...attempt, remainingMs: 0 },
  ])
    assert.throws(() => requireWashAttempt(invalid, attempt), /Scan your assigned code again/);
  assert.equal(washSeconds(21000, 1000), 20);
  assert.equal(washSeconds(21000, 1001), 20);
  assert.equal(washSeconds(21000, 20999), 1);
  assert.equal(washSeconds(21000, 21000), 0);
  assert.equal(washSeconds(21000, 50000), 0);
});
test('readiness distinguishes failures, advisory restrictions, and unavailable queries', () => {
  assert.equal(readinessSummary(readinessRows(readyPhone, true)), 'Checks passed');
  assert.equal(readinessSummary(readinessRows(null, 'unused')), 'Unavailable');
  for (const key of ['exactAllowed', 'notificationsAllowed', 'channelAllowed'] as const) {
    assert.equal(
      readinessSummary(readinessRows({ ...readyPhone, [key]: false }, 'unused')),
      'Needs attention',
    );
    assert.equal(
      readinessSummary(readinessRows({ ...readyPhone, [key]: null }, 'unused')),
      'Unavailable',
    );
  }
  for (const patch of [
    { fullScreenAllowed: false },
    { backgroundRestricted: true },
    { batteryOptimized: true },
    { powerSaveMode: true },
  ])
    assert.equal(
      readinessSummary(readinessRows({ ...readyPhone, ...patch }, 'unused')),
      'Review recommended',
    );
  assert.equal(readinessSummary(readinessRows(readyPhone, false)), 'Needs attention');
  assert.equal(readinessSummary(readinessRows(readyPhone, null)), 'Unavailable');
  assert.ok(!readinessRows(readyPhone, 'unused').some((row) => row.key === 'camera'));
});
test('readiness uses alarm volume, rejects invalid readings, and never treats mute as success', () => {
  const volume = (current: number, max = 10, muted = false) =>
    readinessRows({ ...readyPhone, alarmVolume: { current, max, muted } }, 'unused').find(
      (row) => row.key === 'volume',
    )!;
  assert.equal(volume(0).status, 'Needs attention');
  assert.equal(volume(5, 10, true).status, 'Needs attention');
  assert.equal(volume(5).status, 'Checks passed');
  assert.match(volume(5).detail, /50%/);
  for (const [current, max] of [
    [0, 0],
    [NaN, 10],
    [1, NaN],
    [-1, 10],
    [11, 10],
  ])
    assert.equal(volume(current, max).status, 'Unavailable');
});
test('test occurrences snapshot settings without enabling, modifying or rescheduling the source', () => {
  const source = structuredClone(testSource),
    library = [
      { id: 'bathroom', name: 'Soap', format: 'ean13', payloadHash: 'hash', createdAt: 1 },
    ];
  const config = { ...FACE_WASH_DEFAULTS, requiredCycles: 5 };
  const session = createAlarmTest('test:unique', source, library, config, 1000);
  assert.deepEqual(source, testSource);
  assert.equal(source.enabled, false);
  assert.equal(session.triggerAt, 4000);
  assert.equal(session.expiresAt, 124000);
  assert.equal(session.alarm.ringtoneUri, source.ringtoneUri);
  assert.equal(session.alarm.vibrate, true);
  assert.deepEqual(session.alarm.repeatDays, []);
  assert.equal(session.alarm.snoozeEnabled, false);
  assert.equal(session.alarm.faceWashRequiredCycles, 5);
  source.qrIds.length = 0;
  library[0].payloadHash = 'changed';
  config.requiredCycles = 8;
  assert.equal(session.codes[0].payloadHash, 'hash');
  assert.deepEqual(session.alarm.qrIds, ['bathroom']);
  assert.equal(session.faceWashConfig.requiredCycles, 5);
  const native = testNativeConfig(session);
  assert.equal(native.id, 'test:unique');
  assert.equal(native.isTest, true);
  assert.equal(native.testExpiresAt, 124000);
  assert.equal(native.ringtoneUri, testSource.ringtoneUri);
});
test('test session recovery retains identity, challenge settings and code hashes', () => {
  const session = createAlarmTest(
    'test:recover',
    testSource,
    [{ id: 'bathroom', name: 'Soap', format: 'ean13', payloadHash: 'hash', createdAt: 1 }],
    FACE_WASH_DEFAULTS,
    1000,
  );
  const recovered = readAlarmTest(JSON.parse(JSON.stringify(session)))!;
  assert.deepEqual(recovered, session);
  assert.equal(resolveActiveAlarm(recovered.id, [], recovered)?.id, recovered.id);
  assert.equal(resolveActiveAlarm('source', [testSource], recovered), testSource);
  assert.doesNotThrow(() => assertTestIdentity(recovered, 'test:recover'));
  assert.throws(() => assertTestIdentity(recovered, 'source'));
  assert.throws(() => assertTestIdentity(recovered, 'test:stale'));
  assert.throws(() => assertTestIdentity(null, 'test:recover'));
  assert.equal(readAlarmTest({ ...session, expiresAt: session.expiresAt + 1 }), null);
  assert.equal(readAlarmTest({ ...session, id: 'source' }), null);
  assert.equal(readAlarmTest({ ...session, codes: [] }), null);
  assert.equal(
    readAlarmTest({ ...session, alarm: { ...session.alarm, snoozeEnabled: true } }),
    null,
  );
  assert.equal(readAlarmTest({ ...session, faceWashConfig: null }), null);
});
test('test startup rejects missing assignments and invalid countdowns', () => {
  assert.throws(() =>
    createAlarmTest('test:new', { ...testSource, qrRequired: false }, [], FACE_WASH_DEFAULTS, 1000),
  );
  assert.throws(() => createAlarmTest('test:new', testSource, [], FACE_WASH_DEFAULTS, 1000));
  const simple = { ...testSource, qrRequired: false, faceWashEnabled: false, qrIds: [] };
  for (const seconds of [0, 2, 31, 3.5])
    assert.throws(() => createAlarmTest('test:new', simple, [], FACE_WASH_DEFAULTS, 1000, seconds));
  assert.throws(() => createAlarmTest('source', simple, [], FACE_WASH_DEFAULTS, 1000));
});
test('scheduling failure rolls back only the isolated test; failed cleanup retains recovery state', async () => {
  const session = createAlarmTest(
    'test:rollback',
    { ...testSource, qrRequired: false, faceWashEnabled: false, qrIds: [] },
    [],
    FACE_WASH_DEFAULTS,
    1000,
  );
  const events: string[] = [];
  await assert.rejects(
    submitAlarmTest(session, {
      persist: async (value) => {
        events.push(value ? `persist:${value.id}` : 'clear');
      },
      schedule: async () => {
        events.push('schedule');
        throw new Error('permission revoked');
      },
      cancel: async (id) => {
        events.push(`cancel:${id}`);
      },
    }),
    /permission revoked/,
  );
  assert.deepEqual(events, ['persist:test:rollback', 'schedule', 'cancel:test:rollback', 'clear']);
  const retained: (string | null)[] = [];
  await assert.rejects(
    submitAlarmTest(session, {
      persist: async (value) => {
        retained.push(value?.id ?? null);
      },
      schedule: async () => {
        throw new Error('start failed');
      },
      cancel: async () => {
        throw new Error('native cleanup failed');
      },
    }),
    /native cleanup failed/,
  );
  assert.deepEqual(retained, ['test:rollback']);
  const beforeSchedule: string[] = [];
  await assert.rejects(
    submitAlarmTest(session, {
      persist: async () => {
        beforeSchedule.push('persist');
        throw new Error('storage unavailable');
      },
      schedule: async () => {
        beforeSchedule.push('schedule');
      },
      cancel: async () => {
        beforeSchedule.push('cancel');
      },
    }),
    /storage unavailable/,
  );
  assert.deepEqual(beforeSchedule, ['persist']);
});

test('Undo can only be claimed once and cannot run after dismissal', async () => {
  const queue = createNoticeQueue();
  let restores = 0;
  const id = queue.show({
    message: 'Alarm deleted',
    action: {
      label: 'Undo',
      onPress: () => {
        restores++;
      },
    },
  });
  const restore = queue.takeAction(id);
  await restore?.();
  assert.equal(queue.takeAction(id), undefined);
  assert.equal(restores, 1);
  const other = createNoticeQueue();
  const expired = other.show({
    message: 'Deleted',
    action: {
      label: 'Undo',
      onPress: () => {
        restores++;
      },
    },
  });
  other.dismiss(expired);
  assert.equal(other.takeAction(expired), undefined);
});
test('queued deletion feedback retains Undo and stale timers cannot close the next notice', () => {
  const queue = createNoticeQueue();
  const first = queue.show({ message: 'Alarm updated' });
  const second = queue.show({
    message: 'Alarm deleted',
    action: { label: 'Undo', onPress: () => {} },
  });
  assert.equal(queue.getSnapshot().current?.id, first);
  queue.dismiss(first);
  assert.equal(queue.getSnapshot().current?.message, 'Alarm updated'); // Retained during animation.
  queue.finishExit(first);
  queue.dismiss(first);
  assert.equal(queue.getSnapshot().visible, true);
  assert.equal(queue.getSnapshot().current?.id, second);
  assert.equal(queue.getSnapshot().current?.duration, 8000);
  assert.equal(queue.getSnapshot().current?.action?.label, 'Undo');
});
test('repeated handled errors do not flood the snackbar queue', () => {
  const queue = createNoticeQueue();
  const id = queue.show({ kind: 'error', message: 'Camera unavailable' });
  assert.equal(queue.show({ kind: 'error', message: 'Camera unavailable' }), id);
  queue.dismiss(id);
  queue.finishExit(id);
  assert.equal(queue.getSnapshot().current, null);
});

test('Face Wash defaults match the editable settings and reset payload', () => {
  assert.deepEqual(FACE_WASH_DEFAULTS, {
    requiredCycles: 3,
    inferenceFps: 10,
    touchThreshold: 0.42,
    releaseThreshold: 0.65,
    minNearFrames: 2,
    cooldownMs: 600,
    minConfidence: 0.65,
  });
  assert.doesNotThrow(() => validateFaceWashConfig({ ...FACE_WASH_DEFAULTS }));
  assert.deepEqual(normalizeFaceWashConfig(null), FACE_WASH_DEFAULTS);
});
test('saved Face Wash values survive JSON storage and are passed to native session config', () => {
  const saved = {
    ...FACE_WASH_DEFAULTS,
    requiredCycles: 5,
    inferenceFps: 7,
    touchThreshold: 0.37,
    releaseThreshold: 0.73,
    minNearFrames: 4,
    cooldownMs: 900,
  };
  const restored = normalizeFaceWashConfig(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored, saved);
  assert.deepEqual(faceWashSessionConfig(restored, false), { ...saved, debug: false });
  assert.notEqual(faceWashSessionConfig(restored, true), restored);
});
test('invalid persisted detection settings clamp to safe ranges and repair overlapping bands', () => {
  const restored = normalizeFaceWashConfig({
    requiredCycles: 100,
    inferenceFps: -1,
    touchThreshold: 0.8,
    releaseThreshold: 0.1,
    minNearFrames: 0,
    cooldownMs: 999999,
    minConfidence: NaN,
  });
  assert.deepEqual(restored, {
    requiredCycles: 10,
    inferenceFps: 5,
    touchThreshold: 0.8,
    releaseThreshold: 0.85,
    minNearFrames: 2,
    cooldownMs: 3000,
    minConfidence: 0.65,
  });
  assert.doesNotThrow(() => validateFaceWashConfig(restored));
});
test('Face Wash settings reject out-of-range, non-finite and overlapping inputs on save', () => {
  for (const patch of [
    { inferenceFps: 30 },
    { requiredCycles: 0 },
    { requiredCycles: 2.5 },
    { touchThreshold: 0.7, releaseThreshold: 0.65 },
    { cooldownMs: 0 },
    { releaseThreshold: Infinity },
    { minNearFrames: 1 },
  ])
    assert.throws(() => validateFaceWashConfig({ ...FACE_WASH_DEFAULTS, ...patch }));
});

test('Face Wash requires successful testing of the current model', () => {
  assert.equal(isFaceWashValidated(UNTESTED_FACE_WASH), false);
  assert.equal(
    isFaceWashValidated({
      tested: true,
      successful: false,
      testedAt: 1,
      modelVersion: FACE_WASH_MODEL_VERSION,
    }),
    false,
  );
  assert.equal(
    isFaceWashValidated({ tested: true, successful: true, testedAt: 1, modelVersion: 'old' }),
    false,
  );
  assert.equal(
    isFaceWashValidated({
      tested: true,
      successful: true,
      testedAt: 1,
      modelVersion: FACE_WASH_MODEL_VERSION,
    }),
    true,
  );
});
test('QR alone cannot permanently dismiss a Face Wash alarm', () => {
  const alarm = { qrRequired: true, faceWashEnabled: true };
  assert.throws(() => assertDismissalAllowed(alarm, 'qr', 'qr_required'));
  assert.throws(() => assertDismissalAllowed(alarm, 'normal', 'face_wash_required'));
  assert.throws(() => assertDismissalAllowed(alarm, 'face_wash', 'qr_required'));
  assert.doesNotThrow(() => assertDismissalAllowed(alarm, 'face_wash', 'face_wash_required'));
});
test('emergency dismissal is available at every alarm stage', () => {
  for (const stage of ['ringing', 'qr_required', 'face_wash_required'] as const)
    assert.doesNotThrow(() =>
      assertDismissalAllowed({ qrRequired: true, faceWashEnabled: true }, 'emergency', stage),
    );
});
test('strict alarms require camera recovery before emergency dismissal', () => {
  const strict = { ...testSource, emergencyDismissEnabled: false };
  assert.throws(() => assertDismissalAllowed(strict, 'emergency', 'qr_required'));
  assert.doesNotThrow(() => assertDismissalAllowed(strict, 'emergency', 'qr_required', true));
  assert.throws(() => assertDismissalAllowed(undefined, 'emergency', 'ringing', true));
  assert.equal(nativeConfig(strict, 1000).emergencyDismissEnabled, false);
  assert.equal(
    testNativeConfig(createAlarmTest('test:strict', strict, codes, FACE_WASH_DEFAULTS, 1000))
      .emergencyDismissEnabled,
    false,
  );
});

test('saved palettes are validated and preset accents are distinct', () => {
  assert.equal(readPalette('unknown'), 'mint');
  assert.equal(readPalette('constructor'), 'mint');
  for (const id of Object.keys(PALETTES)) assert.equal(readPalette(id), id);
  const accents = Object.values(seeds).map((seed) => paletteTones(seed).accent1[8]);
  assert.equal(new Set(accents).size, 5);
});
test('standard and QR-only dismissal paths are preserved', () => {
  assert.doesNotThrow(() =>
    assertDismissalAllowed({ qrRequired: false, faceWashEnabled: false }, 'normal', 'ringing'),
  );
  assert.doesNotThrow(() =>
    assertDismissalAllowed({ qrRequired: true, faceWashEnabled: false }, 'qr', 'qr_required'),
  );
  assert.throws(() =>
    assertDismissalAllowed({ qrRequired: true, faceWashEnabled: false }, 'normal', 'ringing'),
  );
});
test('07:00 configured at 06:00 rings today', () =>
  assert.equal(nextOccurrence(alarm(), local(2026, 10, 8, 6)), local(2026, 10, 8, 7)));
test('07:00 configured at 08:00 rings tomorrow', () =>
  assert.equal(nextOccurrence(alarm(), local(2026, 10, 8, 8)), local(2026, 10, 9, 7)));
test('exact current time schedules the next day', () =>
  assert.equal(nextOccurrence(alarm(), local(2026, 10, 8, 7)), local(2026, 10, 9, 7)));
test('weekday alarm after Friday morning wraps to Monday', () =>
  assert.equal(
    nextOccurrence(alarm([1, 2, 3, 4, 5]), local(2026, 10, 9, 8)),
    local(2026, 10, 12, 7),
  ));
test('Sunday with weekdays schedules Monday', () =>
  assert.equal(
    nextOccurrence(alarm([1, 2, 3, 4, 5]), local(2026, 10, 11, 6)),
    local(2026, 10, 12, 7),
  ));
test('a weekly alarm wraps seven calendar days', () =>
  assert.equal(nextOccurrence(alarm([4]), local(2026, 10, 8, 8)), local(2026, 10, 15, 7)));
test('one-time alarm rolls into next year', () =>
  assert.equal(nextOccurrence(alarm(), local(2026, 12, 31, 23)), local(2027, 1, 1, 7)));
test('midnight occurrence', () =>
  assert.equal(
    nextOccurrence({ hour: 0, minute: 0, repeatDays: [] }, local(2026, 10, 8, 23, 59)),
    local(2026, 10, 9, 0),
  ));
test('invalid time and repeat days are rejected', () => {
  assert.throws(() => nextOccurrence({ hour: 24, minute: 0, repeatDays: [] }));
  assert.throws(() => nextOccurrence({ hour: 7, minute: 60, repeatDays: [] }));
  assert.throws(() => nextOccurrence({ hour: 7, minute: 0, repeatDays: [8 as RepeatDay] }));
});
test('DST transition retains local wall-clock hour', () => {
  const previous = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const trigger = nextOccurrence(alarm(), local(2026, 3, 7, 8));
    assert.equal(trigger, local(2026, 3, 8, 7));
    assert.equal(trigger - local(2026, 3, 7, 7), 23 * 3600000);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
const codes: SavedQR[] = [
  { id: 'bathroom', name: 'Bathroom', payloadHash: 'hash-a', format: 'qr', createdAt: 1 },
  { id: 'kitchen', name: 'Kitchen', payloadHash: 'hash-b', format: 'qr', createdAt: 2 },
];
test('supported printed barcode formats use assignment checks and cross-format duplicates', () => {
  for (const format of SCANNABLE_CODE_TYPES) {
    assert.equal(isCodeFormat(format), true);
    const barcode = { ...codes[0], id: 'tag', format };
    assert.equal(matchingQR('hash-a', ['tag'], [barcode])?.id, 'tag');
    assert.equal(matchingQR('hash-a', ['bathroom'], [barcode]), undefined);
    assert.equal(matchingQR('wrong', ['tag'], [barcode]), undefined);
    assert.equal(duplicateQR('hash-a', [barcode])?.id, 'tag');
  }
  assert.equal(isCodeFormat('nfc'), false);
  assert.equal(isCodeFormat(''), false);
  assert.notEqual(validatePayload('012345678905'), validatePayload('12345678905'));
});
test('native alarm and timer payloads preserve per-alarm sounds', () => {
  const saved: Alarm = {
    id: 'sound-test',
    hour: 7,
    minute: 0,
    label: 'Morning',
    enabled: true,
    repeatDays: [1],
    vibrate: true,
    snoozeEnabled: true,
    snoozeMinutes: 5,
    gradualVolume: false,
    ringtoneUri: 'content://media/internal/audio/media/42',
    ringtoneName: 'Wake up',
    qrRequired: true,
    qrIds: ['bathroom'],
    faceWashEnabled: true,
    faceWashRequiredCycles: 3,
    createdAt: 1,
    updatedAt: 2,
  };
  const config = nativeConfig(saved, 12345);
  assert.equal(config.ringtoneUri, saved.ringtoneUri);
  assert.equal(config.triggerAt, 12345);
  assert.equal(config.revision, 2);
  assert.equal(config.kind, 'alarm');
  assert.equal(nativeConfig({ ...saved, ringtoneUri: null }, 12345).ringtoneUri, null);
  assert.equal(timerConfig(12345).ringtoneUri, null);
});
test('challenge enable return is scoped to one editor and consumed once', () => {
  assert.equal(consumeFaceWashEnable('cancelled'), undefined);
  requestFaceWashEnable('editor-a', 'squats');
  assert.equal(consumeFaceWashEnable('editor-b'), undefined);
  assert.deepEqual(consumeFaceWashEnable('editor-a'), { exercise: 'squats' });
  assert.equal(consumeFaceWashEnable('editor-a'), undefined);
});
test('exercise metadata and repetitions survive isolated test snapshots', () => {
  const source = { ...testSource, exercise: 'jumping_jacks' as const, exerciseReps: 8 };
  const session = createAlarmTest('test:exercise', source, codes, FACE_WASH_DEFAULTS, 1000);
  const restored = readAlarmTest(JSON.parse(JSON.stringify(session)));
  assert.equal(restored?.alarm.exerciseReps, 8);
  assert.equal(nativeConfig(session.alarm, session.triggerAt).exercise, 'jumping_jacks');
  assert.equal(readAlarmTest({ ...session, alarm: { ...session.alarm, exerciseReps: 12 } }), null);
  assert.equal(washSeconds(46000, 1000), 45);
});
test('correct assigned QR matches', () =>
  assert.equal(matchingQR('hash-a', ['bathroom'], codes)?.id, 'bathroom'));
test('wrong hash never matches', () =>
  assert.equal(matchingQR('wrong', ['bathroom'], codes), undefined));
test('saved but unassigned QR cannot dismiss', () =>
  assert.equal(matchingQR('hash-b', ['bathroom'], codes), undefined));
test('any of multiple assigned QRs is accepted', () => {
  assert.ok(matchingQR('hash-a', ['bathroom', 'kitchen'], codes));
  assert.ok(matchingQR('hash-b', ['bathroom', 'kitchen'], codes));
});
test('duplicate QR payload is detected', () =>
  assert.equal(duplicateQR('hash-a', codes)?.name, 'Bathroom'));
test('deleted assignment cannot match', () =>
  assert.equal(matchingQR('hash-a', ['bathroom'], []), undefined));
test('empty and huge QR payloads are rejected', () => {
  assert.throws(() => validatePayload(''));
  assert.throws(() => validatePayload('a'.repeat(65537)));
  assert.equal(validatePayload(' QR with whitespace '), ' QR with whitespace ');
});
test('timer remaining derives from target timestamp', () =>
  assert.equal(timerRemaining({ ...INITIAL_TIMER, targetEnd: 6000 }, 4000), 2000));
test('timer pause captures remaining time', () =>
  assert.deepEqual(pauseTimer({ ...INITIAL_TIMER, targetEnd: 6000 }, 4000), {
    ...INITIAL_TIMER,
    targetEnd: null,
    remaining: 2000,
  }));
test('paused timer does not drift', () =>
  assert.equal(timerRemaining({ ...INITIAL_TIMER, remaining: 2000 }, 999999), 2000));
test('timer resume uses remaining duration', () =>
  assert.equal(resumeTimer({ ...INITIAL_TIMER, remaining: 2000 }, 9000).targetEnd, 11000));
test('timer finishes at zero after backgrounding', () =>
  assert.equal(timerRemaining({ ...INITIAL_TIMER, targetEnd: 6000 }, 900000), 0));
test('stopwatch elapsed includes previous segments', () =>
  assert.equal(stopwatchElapsed({ startedAt: 1000, accumulated: 2000, laps: [] }, 4000), 5000));
test('stopwatch pause and resume retain elapsed time', () => {
  const paused = pauseStopwatch({ ...INITIAL_STOPWATCH, startedAt: 1000 }, 4000);
  assert.equal(stopwatchElapsed(paused, 9000), 3000);
  assert.equal(stopwatchElapsed({ ...paused, startedAt: 10000 }, 12000), 5000);
});
test('stopwatch laps store cumulative elapsed', () => {
  const state = lapStopwatch({ ...INITIAL_STOPWATCH, startedAt: 1000 }, 4000);
  const second = lapStopwatch(state, 5000);
  assert.deepEqual(second.laps, [3000, 4000]);
  assert.equal(second.laps[1] - second.laps[0], 1000);
});
test('stopwatch reset clears laps and elapsed', () => {
  assert.equal(stopwatchElapsed(INITIAL_STOPWATCH, 10000), 0);
  assert.deepEqual(INITIAL_STOPWATCH.laps, []);
});
test('clock and elapsed formatting', () => {
  assert.deepEqual(clockParts(0, 5), { time: '12:05', period: 'AM' });
  assert.deepEqual(clockParts(13, 5, true), { time: '13:05', period: '' });
  assert.equal(durationText(84380, true), '01:24.38');
  assert.equal(durationText(3661000), '01:01:01');
});
