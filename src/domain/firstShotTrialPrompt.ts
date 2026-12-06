/**
 * One-time soft Pro trial invite after the user's first logged shot.
 *
 * Rules (all must pass):
 * - Free user only (no active Pro — covers onboarding subscribers)
 * - Onboarding complete
 * - Never shown before
 * - Exactly one lifetime shot (first-shot cohort only — does not ambush
 *   long-time free users after an OTA)
 *
 * Soft invite still shows after skipping the end-of-onboarding Paywall —
 * first shot is a better moment than setup. Logging is never blocked.
 * Dismiss / "Not now" permanently suppresses.
 */

import type { ShotdayDb } from '../types/domain';

export function shouldShowFirstShotTrialPrompt(
  db: ShotdayDb,
  hasProAccess: boolean,
): boolean {
  if (hasProAccess) return false;
  if (!db.profile.onboardingComplete) return false;
  if (db.profile.hasSeenFirstShotTrialPrompt) return false;

  const lifetime = Math.max(
    db.profile.lifetimeInjectionsCount ?? 0,
    db.injections.length,
  );
  // First-shot cohort only.
  if (lifetime !== 1) return false;
  if (db.injections.length < 1) return false;

  return true;
}
