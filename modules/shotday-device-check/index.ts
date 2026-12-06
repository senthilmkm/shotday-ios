import { Platform } from 'react-native';

type NativeModule = {
  generateToken: () => Promise<string>;
};

function loadNative(): NativeModule | null {
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo-modules-core');
    return requireNativeModule('ShotdayDeviceCheck') as NativeModule;
  } catch {
    return null;
  }
}

/**
 * Apple DeviceCheck token (base64). Null when unsupported / Expo Go / simulator
 * without a native binary that includes this module.
 */
export async function generateDeviceCheckToken(): Promise<string | null> {
  const native = loadNative();
  if (!native?.generateToken) return null;
  try {
    const token = await native.generateToken();
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}
