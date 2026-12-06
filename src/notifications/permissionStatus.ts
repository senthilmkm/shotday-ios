/**
 * Pure helpers for Expo notification permission payloads.
 * Kept free of `expo-notifications` imports so Jest can unit-test them.
 */

/** Duck-typed subset of Expo's NotificationPermissionsStatus. */
export type PermissionStatusLike = {
  status?: string;
  granted?: boolean;
  ios?: { status?: number } | null;
} | null;

/** Matches Expo IosAuthorizationStatus. */
export const IOS_AUTH = {
  DENIED: 1,
  AUTHORIZED: 2,
  PROVISIONAL: 3,
} as const;

/** True when a permissions payload allows scheduling (incl. iOS provisional). */
export function permissionAllows(status: PermissionStatusLike): boolean {
  if (!status) return false;
  if (status.granted === true) return true;
  return status.ios?.status === IOS_AUTH.PROVISIONAL;
}

/** True when the OS has clearly denied notifications (safe to force in-app off). */
export function permissionClearlyDenied(status: PermissionStatusLike): boolean {
  if (!status) return false;
  if (status.status === 'denied') return true;
  return status.ios?.status === IOS_AUTH.DENIED;
}
