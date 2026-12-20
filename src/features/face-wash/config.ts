export const FACE_WASH_MODEL_VERSION = 'mlkit-base-beta5-gesture-v3';
export type FaceWashConfig = {
  requiredCycles: number;
  inferenceFps: number;
  touchThreshold: number;
  releaseThreshold: number;
  minNearFrames: number;
  cooldownMs: number;
  minConfidence: number;
};
// The release threshold must exceed touch: the prototype's overlapping bands jitter.
export const FACE_WASH_DEFAULTS: Readonly<FaceWashConfig> = {
  requiredCycles: 3,
  inferenceFps: 10,
  touchThreshold: 0.42,
  releaseThreshold: 0.65,
  minNearFrames: 2,
  cooldownMs: 600,
  minConfidence: 0.65,
};
export const FACE_WASH_CONFIG_KEY = 'faceWashConfig';
export const FACE_WASH_LIMITS = {
  requiredCycles: { min: 1, max: 10, step: 1 },
  inferenceFps: { min: 5, max: 10, step: 1 },
  touchThreshold: { min: 0.1, max: 0.8, step: 0.01 },
  releaseThreshold: { min: 0.2, max: 1.5, step: 0.01 },
  minNearFrames: { min: 2, max: 10, step: 1 },
  cooldownMs: { min: 200, max: 3000, step: 100 },
  minConfidence: { min: 0.5, max: 1, step: 0.01 },
} as const;
export const FACE_WASH_THRESHOLD_GAP = 0.05;

/** Restore persisted settings defensively, including old or partially written objects. */
export function normalizeFaceWashConfig(saved: unknown): FaceWashConfig {
  const source = saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  const result = { ...FACE_WASH_DEFAULTS };
  for (const key of Object.keys(FACE_WASH_LIMITS) as (keyof FaceWashConfig)[]) {
    const value = source[key];
    const { min, max, step } = FACE_WASH_LIMITS[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      result[key] = Number(
        (Math.round((Math.min(max, Math.max(min, value)) - min) / step) * step + min).toFixed(2),
      );
    }
  }
  result.releaseThreshold = Number(
    Math.max(result.releaseThreshold, result.touchThreshold + FACE_WASH_THRESHOLD_GAP).toFixed(2),
  );
  return result;
}
export function validateFaceWashConfig(config: FaceWashConfig) {
  const normalized = normalizeFaceWashConfig(config);
  if (
    (Object.keys(FACE_WASH_LIMITS) as (keyof FaceWashConfig)[]).some(
      (key) => config[key] !== normalized[key],
    )
  )
    throw new Error(
      'Use the supported detection ranges and keep release at least 0.05 above touch.',
    );
}
export function faceWashSessionConfig(saved: FaceWashConfig, debug: boolean) {
  return { ...normalizeFaceWashConfig(saved), debug };
}
export type FaceWashCapability = {
  tested: boolean;
  successful: boolean;
  testedAt: number | null;
  modelVersion?: string;
};
export const UNTESTED_FACE_WASH: FaceWashCapability = {
  tested: false,
  successful: false,
  testedAt: null,
};
export function isFaceWashValidated(capability: FaceWashCapability) {
  return (
    capability.tested &&
    capability.successful &&
    capability.modelVersion === FACE_WASH_MODEL_VERSION
  );
}
export type AlarmDismissStage =
  'ringing' | 'qr_required' | 'face_wash_required' | 'completed' | 'emergency_dismissed';
export type FaceWashEvent = {
  status:
    'initializing' | 'ready' | 'no_pose' | 'hand_near' | 'motion_detected' | 'success' | 'error';
  cycles: number;
  requiredCycles: number;
  faceVisible: boolean;
  shouldersVisible: boolean;
  wristVisible: boolean;
  message: string;
  technicalFailure?: boolean;
  debug?: {
    fps: number;
    faceConfidence: number;
    leftWristConfidence: number;
    rightWristConfidence: number;
    ratio: number | null;
    state: string;
  };
};
