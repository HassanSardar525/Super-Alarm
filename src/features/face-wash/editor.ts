// One-shot return intent; capability validation is still checked by the editor and save service.
const enableRequests = new Set<string>();
export function requestFaceWashEnable(editor: string) {
  enableRequests.add(editor);
}
export function consumeFaceWashEnable(editor: string) {
  const requested = enableRequests.has(editor);
  enableRequests.delete(editor);
  return requested;
}
