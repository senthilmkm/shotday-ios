/**
 * Produce an Apple DeviceCheck token for the Shotday Food Snap proxy.
 * Returns null when the native module is unavailable (Expo Go, Android,
 * simulator without DeviceCheck) — proxy fails closed in production.
 */

import { Platform } from 'react-native';

export async function getDeviceCheckToken(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    // Local Expo module — linked via modules/shotday-device-check (EAS / prebuild).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('shotday-device-check') as {
      generateDeviceCheckToken?: () => Promise<string | null>;
    };
    if (!mod.generateDeviceCheckToken) return null;
    return await mod.generateDeviceCheckToken();
  } catch {
    return null;
  }
}
