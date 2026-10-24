import type { SavedQR } from '../types';
export const SCANNABLE_CODE_TYPES = [
  'qr',
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'code93',
  'itf14',
  'codabar',
] as const;
export type CodeFormat = (typeof SCANNABLE_CODE_TYPES)[number];
export function isCodeFormat(format: string): format is CodeFormat {
  return SCANNABLE_CODE_TYPES.some((value) => value === format);
}
export function codeFormatLabel(format: string) {
  return format === 'qr' ? 'QR code' : `Barcode · ${format.replace('_', '-').toUpperCase()}`;
}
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
    throw new Error('This code has empty or unsupported content. Try another code.');
  return payload;
}
