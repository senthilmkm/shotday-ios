import type { ShotdayDb } from '../types/domain';

/**
 * §6b — one-time Home comfort tip for Food Snap.
 * Shown after first-week calm is done/inactive, before free-forever tip.
 */
export function shouldShowFoodSnapHomeTip(db: ShotdayDb): boolean {
  if (!db.profile.onboardingComplete) return false;
  if (db.profile.hasSeenFoodSnapHomeTip) return false;
  return true;
}

export const FOOD_SNAP_HOME_TIP = {
  badge: 'NEW',
  headline: 'Food Snap',
  detail: 'Estimate calories and macros (incl. fiber) from a meal photo on Fuel. Protein stays first.',
  cta: 'Try on Fuel ›',
} as const;
