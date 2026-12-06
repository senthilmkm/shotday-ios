// Entitlement state machine — Apple-trial-only model.
//
//   devProOverride                    → PRO
//   proUntil > now                    → PRO
//   otherwise                         → FREE
//
// Pro extras unlock ONLY via an App Store / RevenueCat subscription
// (including Apple’s introductory free trial when configured in ASC).
// There is no local on-device Pro trial.
//
// Core logging stays free forever: Shot, Food, Symptoms, dose, refill,
// history, weight, trough day, local reminders, export.
//
// Legacy fields `trialStartedAt` may still exist on old profiles; they
// no longer grant Pro access.

import type { UserProfile } from '../types/domain';

export type EntitlementState = 'FREE' | 'PRO';

/** Display copy for Apple’s intro when present on the product. */
export const APPLE_TRIAL_LABEL = '7-day free trial';

/**
 * Computes the current entitlement state. Pure: same inputs → same output.
 * `now` is injected for deterministic testing.
 */
export function computeEntitlement(profile: UserProfile, now: Date): EntitlementState {
  if (profile.devProOverride) return 'PRO';

  if (profile.proUntil) {
    const proUntil = new Date(profile.proUntil).getTime();
    if (Number.isFinite(proUntil) && proUntil > now.getTime()) {
      return 'PRO';
    }
  }

  return 'FREE';
}

/** True when Pro extras are unlocked (paid / Apple-intro subscription only). */
export function hasAccess(state: EntitlementState): boolean {
  return state === 'PRO';
}

/**
 * @deprecated Local trial removed — always null. Kept so older call sites compile.
 */
export function trialDaysRemaining(_profile: UserProfile, _now: Date): number | null {
  return null;
}

/**
 * @deprecated Local trial removed — never show local trial banners.
 */
export function shouldShowTrialBanner(_profile: UserProfile, _now: Date): boolean {
  return false;
}

/**
 * @deprecated Local trial removed — never show local trial banners.
 */
export function shouldShowTrialActiveBanner(_profile: UserProfile, _now: Date): boolean {
  return false;
}

/** @deprecated No-op — local Pro trial was removed. */
export function withTrialStarted(profile: UserProfile, _now?: Date): UserProfile {
  return profile;
}

/**
 * Legacy constant kept for older imports. Apple intro length is configured in
 * App Store Connect (locked to 7-day — see food-snap.md §13.1). Not used for access.
 */
export const TRIAL_DAYS = 7;
export const TRIAL_WARNING_DAYS = 3;
