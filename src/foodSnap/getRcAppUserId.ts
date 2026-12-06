/**
 * RevenueCat App User ID for proxy entitlement lookup.
 * Falls back to a stable local id when Purchases is unavailable (Expo Go).
 */

import { getRevenueCatAppUserId } from '../iap/iap';

export async function getRcAppUserId(fallbackId: string): Promise<string> {
  const fromRc = await getRevenueCatAppUserId();
  if (fromRc && fromRc.trim().length > 0) return fromRc.trim();
  return fallbackId;
}
