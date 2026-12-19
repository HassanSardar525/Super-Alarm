export const EXERCISES = {
  arm_raises: {
    label: 'Arm Raises',
    reps: 5,
    framing: 'Face the camera with your head, shoulders and both hands visible, even overhead.',
    movement: 'Start with both hands down. Raise both arms overhead, then lower them.',
  },
  squats: {
    label: 'Squats',
    reps: 5,
    framing: 'Stand side-on with your shoulders, hips, knees and feet in view.',
    movement: 'Stand tall, bend your knees and lower your hips, then stand tall again.',
  },
  jumping_jacks: {
    label: 'Jumping Jacks',
    reps: 10,
    framing:
      'Face the camera. Keep your whole body in view, including your hands overhead and feet apart.',
    movement:
      'Start with hands down and feet together. Open your feet as both hands go overhead, then close.',
  },
} as const;

export type Exercise = keyof typeof EXERCISES;
export function readExercise(value: unknown): Exercise | undefined {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXERCISES, value)
    ? (value as Exercise)
    : undefined;
}
export function exerciseReps(exercise: Exercise, value: unknown): number {
  const reps = Number(value);
  return Number.isInteger(reps) && reps >= 1 && reps <= 10 ? reps : EXERCISES[exercise].reps;
}
export function exerciseValidationKey(exercise: Exercise) {
  return `exerciseValidation:mlkit-base-beta5-v1:${exercise}`;
}
