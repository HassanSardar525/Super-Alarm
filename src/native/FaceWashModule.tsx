import type { Exercise } from '../features/face-wash/challenges';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Platform, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import type { ComponentType } from 'react';
import type { FaceWashConfig, FaceWashEvent } from '../features/face-wash/config';

type FaceWashModule = {
  isSupported(): Promise<boolean>;
  runCapabilityCheck(): Promise<{
    exerciseSupported?: boolean;
    cameraAvailable: boolean;
    modelAvailable: boolean;
    supported: boolean;
  }>;
};
export const nativeFaceWash =
  Platform.OS === 'android' ? requireOptionalNativeModule<FaceWashModule>('ExpoFaceWash') : null;
type Props = ViewProps & {
  config: FaceWashConfig & { debug: boolean; exercise?: Exercise };
  onStatus: (event: NativeSyntheticEvent<FaceWashEvent>) => void;
};
// Do not resolve an unavailable native view in Expo Go, iOS or the browser.
function loadCamera(): ComponentType<Props> | null {
  if (!nativeFaceWash) return null;
  try {
    return requireNativeView<Props>('ExpoFaceWash');
  } catch (error) {
    console.error('Face Wash native view is unavailable', error);
    return null;
  }
}
export const FaceWashCamera = loadCamera();
