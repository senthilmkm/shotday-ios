/**
 * Single Home “comfort” insight under the next-step card.
 * At most ONE message — never stacks competing tips.
 *
 * Priority:
 *   1. First-week calm (days 0–6 since first injection)
 *   2. Food Snap one-time tip (§6b) — after week-1, before free-forever
 *   3. Free-forever tip (after first-shot trial path, free only)
 *   4. Weekly wrap (shot-day eve only)
 */

import {
  calendarDaysBetween,
  dateOnly,
  daysSinceLastShot,
  daysUntilNext,
} from './dateMath';
import { avgCaloriesOnLoggedDays } from './foodCalories';
import { avgFiberOnLoggedDays, dayHasLoggedFiber } from './foodFiber';
import { FOOD_SNAP_HOME_TIP, shouldShowFoodSnapHomeTip } from './foodSnapHomeTip';
import { totalProteinForDay } from './food';
import type { DayOfWeek, ShotdayDb } from '../types/domain';

export type HomeComfortKind = 'FIRST_WEEK' | 'FOOD_SNAP' | 'FREE_FOREVER' | 'WEEKLY_WRAP';

export interface HomeComfortInsight {
  kind: HomeComfortKind;
  badge: string;
  headline: string;
  detail: string;
  /** When true, show a dismiss control that sets the matching profile flag. */
  dismissible: boolean;
  /** Optional secondary CTA (Food Snap tip → Fuel). */
  cta?: string;
}

const DAY_LABEL: Record<DayOfWeek, string> = {
  SUNDAY: 'Sunday',
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
};

/** Calendar days since the earliest logged injection (0 = that day). */
export function daysSinceFirstInjection(
  injections: ShotdayDb['injections'],
  now: Date,
): number | null {
  if (!injections.length) return null;
  let earliest = Infinity;
  for (const inj of injections) {
    const t = new Date(inj.takenAt).getTime();
    if (Number.isFinite(t) && t < earliest) earliest = t;
  }
  if (!Number.isFinite(earliest)) return null;
  return Math.max(0, calendarDaysBetween(new Date(earliest), now));
}

export function firstWeekCalmCopy(dayIndex: number): { headline: string; detail: string } {
  if (dayIndex <= 0) {
    return {
      headline: 'Shot day — keep it simple',
      detail: 'Protein and water matter most while appetite is quiet. You’re doing fine.',
    };
  }
  if (dayIndex <= 2) {
    return {
      headline: 'Peak days can feel rough',
      detail: 'That’s the weekly curve, not a setback. A short symptom check-in helps.',
    };
  }
  if (dayIndex <= 4) {
    return {
      headline: 'Mid-week steadiness',
      detail: 'Hydration and protein still count — even small amounts add up.',
    };
  }
  return {
    headline: 'Appetite may return',
    detail: 'Levels often ease later in the week. Normal — prioritize protein if you can.',
  };
}

/** Rolling last-7-calendar-days stats for the weekly wrap (inclusive of today). */
export function buildWeeklyWrapStats(db: ShotdayDb, now: Date): {
  shotsLast7: number;
  proteinDaysLast7: number;
  fiberDaysLast7: number;
  /** Mean kcal on days with ≥1 calorie entry; null if none. */
  avgKcalOnLoggedDays: number | null;
  /** Mean fiber g on days with ≥1 fiber entry; null if none. */
  avgFiberOnLoggedDays: number | null;
  nextShotLabel: string;
} {
  const today = dateOnly(now);
  const start = new Date(today);
  start.setDate(start.getDate() - 6);

  let shotsLast7 = 0;
  for (const inj of db.injections) {
    const d = dateOnly(new Date(inj.takenAt));
    if (d.getTime() >= start.getTime() && d.getTime() <= today.getTime()) {
      shotsLast7 += 1;
    }
  }

  let proteinDaysLast7 = 0;
  let fiberDaysLast7 = 0;
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    if (totalProteinForDay(db.foods, day) > 0) proteinDaysLast7 += 1;
    if (dayHasLoggedFiber(db.foods, day)) fiberDaysLast7 += 1;
  }

  const until = daysUntilNext(db.profile.shotDay, now);
  const shotName = DAY_LABEL[db.profile.shotDay] ?? 'shot day';
  const nextShotLabel =
    until === 0 ? `today (${shotName})` : until === 1 ? `tomorrow (${shotName})` : shotName;

  return {
    shotsLast7,
    proteinDaysLast7,
    fiberDaysLast7,
    avgKcalOnLoggedDays: avgCaloriesOnLoggedDays(db.foods, now, 7),
    avgFiberOnLoggedDays: avgFiberOnLoggedDays(db.foods, now, 7),
    nextShotLabel,
  };
}

export function shouldShowShotReminderPrompt(
  db: ShotdayDb,
  _hasProAccess?: boolean,
): boolean {
  if (!db.profile.onboardingComplete) return false;
  if (db.profile.hasSeenShotReminderPrompt) return false;
  const lifetime = Math.max(
    db.profile.lifetimeInjectionsCount ?? 0,
    db.injections.length,
  );
  if (lifetime < 1) return false;
  // Sheet competition with first-shot trial is handled in HomeScreen
  // (waits while the trial sheet is eligible/open). Do not gate on
  // hasSeenFirstShotTrialPrompt — onboarding Paywall skippers never
  // set that flag in older builds and would miss this prompt forever.
  return true;
}

/**
 * Pick at most one Home comfort insight. Pure — safe to unit test.
 */
export function buildHomeComfortInsight(
  db: ShotdayDb,
  now: Date,
  hasProAccess: boolean,
): HomeComfortInsight | null {
  if (!db.profile.onboardingComplete) return null;

  const sinceFirst = daysSinceFirstInjection(db.injections, now);
  if (
    sinceFirst !== null &&
    sinceFirst <= 6 &&
    !db.profile.hasDismissedFirstWeekCalm
  ) {
    const copy = firstWeekCalmCopy(sinceFirst);
    return {
      kind: 'FIRST_WEEK',
      badge: `WEEK 1 · DAY ${sinceFirst + 1}`,
      headline: copy.headline,
      detail: copy.detail,
      dismissible: true,
    };
  }

  if (shouldShowFoodSnapHomeTip(db)) {
    return {
      kind: 'FOOD_SNAP',
      badge: FOOD_SNAP_HOME_TIP.badge,
      headline: FOOD_SNAP_HOME_TIP.headline,
      detail: FOOD_SNAP_HOME_TIP.detail,
      dismissible: true,
      cta: FOOD_SNAP_HOME_TIP.cta,
    };
  }

  if (
    !hasProAccess &&
    !db.profile.hasSeenFreeForeverTip &&
    // After first-shot Pro invite is resolved, or if they already saw
    // end-of-onboarding Paywall (legacy installs that skipped the invite).
    (db.profile.hasSeenFirstShotTrialPrompt || db.profile.hasSeenOnboardingPaywall)
  ) {
    return {
      kind: 'FREE_FOREVER',
      badge: 'GOOD TO KNOW',
      headline: 'Logging stays free',
      detail:
        'Shots, food, symptoms, dose, refill, history, 1 Food Snap, and calorie/fiber goals stay free. Pro is optional.',
      dismissible: true,
    };
  }

  // Shot-day eve only — one quiet wrap, not a daily card.
  const untilShot = daysUntilNext(db.profile.shotDay, now);
  const sinceLast = daysSinceLastShot(db.injections, now);
  if (untilShot === 1 && sinceLast !== null) {
    const stats = buildWeeklyWrapStats(db, now);
    const kcalClause =
      stats.avgKcalOnLoggedDays != null
        ? ` · avg ~${Math.round(stats.avgKcalOnLoggedDays)} kcal on logged days`
        : '';
    const fiberClause =
      stats.avgFiberOnLoggedDays != null
        ? ` · avg ~${Math.round(stats.avgFiberOnLoggedDays)} g fiber on logged days`
        : stats.fiberDaysLast7 > 0
          ? ` · fiber on ${stats.fiberDaysLast7}/7 days`
          : '';
    return {
      kind: 'WEEKLY_WRAP',
      badge: 'WEEKLY WRAP',
      headline: 'Quiet look at your week',
      detail: `${stats.shotsLast7} shot${stats.shotsLast7 === 1 ? '' : 's'} · protein on ${stats.proteinDaysLast7}/7 days${kcalClause}${fiberClause} · next shot ${stats.nextShotLabel}.`,
      dismissible: false,
    };
  }

  return null;
}
