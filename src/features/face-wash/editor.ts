import type { Exercise } from './challenges';

// One-shot return intent. The save service also checks the persistent validation.
const enableRequests = new Map<string, { exercise?: Exercise }>();
export function requestFaceWashEnable(editor: string, exercise?: Exercise) {
  enableRequests.set(editor, { exercise });
}
export function consumeFaceWashEnable(editor: string) {
  const requested = enableRequests.get(editor);
  enableRequests.delete(editor);
  return requested;
}
