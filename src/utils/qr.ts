import type { SavedQR } from '../types';
export function matchingQR(
  hash: string,
  acceptedIds: string[],
  library: SavedQR[],
): SavedQR | undefined {
  return library.find((qr) => acceptedIds.includes(qr.id) && qr.payloadHash === hash);
}
export function duplicateQR(hash: string, library: SavedQR[]) {
  return library.find((qr) => qr.payloadHash === hash);
}
export function validatePayload(payload: string) {
  if (!payload || payload.length > 65536)
    throw new Error('This QR code has empty or unsupported content. Try another code.');
  return payload;
}
