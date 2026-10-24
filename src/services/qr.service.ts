import * as Crypto from 'expo-crypto';
import { validatePayload } from '../utils/qr';
export async function hashPayload(payload: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, validatePayload(payload));
}
