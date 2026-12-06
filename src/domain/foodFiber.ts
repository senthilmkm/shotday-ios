import { parseLocaleNumber } from '../utils/parseLocaleNumber';
import { dateOnly } from './dateMath';
import type { FoodEntry } from '../types/domain';

/**
 * Fiber domain (single source of truth for every screen):
 * - Sum only finite `fiberGrams` on a local calendar day
 * - Empty day ≠ 0 (honesty for charts)
 * - Soft optional goal; never auto-calculated from weight
 * - Sources: Food Snap estimates + manual Log fiber / custom entry
 */

/** Finite fiber grams or null if missing / invalid. */
export function entryFiberGrams(entry: FoodEntry): number | null {
  const f = entry.fiberGrams;
  if (f == null) return null;
  return Number.isFinite(f) && f >= 0 ? f : null;
}

/** True when the day has at least one food row with a finite fiber field. */
export function dayHasLoggedFiber(foods: FoodEntry[], day: Date): boolean {
  const start = dateOnly(day).getTime();
  return foods.some(
    (f) =>
      dateOnly(new Date(f.loggedAt)).getTime() === start && entryFiberGrams(f) != null,
  );
}

/** Sum of finite fiber fields for a local calendar day. */
export function fiberForDay(foods: FoodEntry[], day: Date): number {
  const start = dateOnly(day).getTime();
  let sum = 0;
  for (const f of foods) {
    if (dateOnly(new Date(f.loggedAt)).getTime() !== start) continue;
    const grams = entryFiberGrams(f);
    if (grams != null) sum += grams;
  }
  return sum;
}

/** Soft progress vs optional goal — never shame; clamp 0..1 for bar width. */
export function fiberGoalProgress(
  loggedG: number,
  goalG: number | null | undefined,
): { progress: number; remaining: number | null } | null {
  if (goalG == null || !Number.isFinite(goalG) || goalG <= 0) return null;
  const logged = Number.isFinite(loggedG) && loggedG > 0 ? loggedG : 0;
  return {
    progress: Math.min(1, logged / goalG),
    remaining: Math.max(0, Math.round(goalG - logged)),
  };
}

/** Normalize Settings input → stored goal (null = off). Cap 200 g. */
export function parseDailyFiberGoal(raw: string): number | null {
  const t = raw.trim();
  if (t.length === 0) return null;
  const n = Math.round(parseLocaleNumber(t));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > 200) return null;
  return n;
}

/**
 * Manual fiber-only log (supplement / quick add).
 * proteinGrams is 0 — Fuel protein total ignores zeros; fiber totals include this row.
 */
export function buildFiberOnlyEntry(fiberGrams: number, now: Date): FoodEntry {
  if (!Number.isFinite(fiberGrams) || fiberGrams <= 0) {
    throw new Error(`Invalid fiber grams: ${fiberGrams}`);
  }
  return {
    id: `food-${now.getTime()}-fiber`,
    loggedAt: now.toISOString(),
    name: 'Fiber',
    proteinGrams: 0,
    fiberGrams: Math.round(fiberGrams),
    preset: false,
    source: 'CUSTOM',
  };
}

export interface FiberDayPoint {
  day: Date;
  weekdayShort: string;
  fiberGrams: number;
  /** True only when ≥1 entry that day has a fiber field. */
  hasFiber: boolean;
  isToday: boolean;
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/**
 * Oldest → newest series for History bars.
 * Empty days stay `hasFiber: false` so UI never paints them as zero intake.
 */
export function fiberSeriesLastDays(
  foods: FoodEntry[],
  now: Date,
  windowDays: number = 14,
): FiberDayPoint[] {
  if (windowDays <= 0) return [];
  const today = dateOnly(now);
  const out: FiberDayPoint[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const hasFiber = dayHasLoggedFiber(foods, d);
    out.push({
      day: d,
      weekdayShort: WEEKDAY_SHORT[d.getDay()] ?? '·',
      fiberGrams: hasFiber ? fiberForDay(foods, d) : 0,
      hasFiber,
      isToday: i === 0,
    });
  }
  return out;
}

/**
 * Mean daily fiber over the last `windowDays` that have at least one
 * finite fiber entry. Protein-only days are excluded (empty ≠ zero).
 */
export function avgFiberOnLoggedDays(
  foods: FoodEntry[],
  now: Date,
  windowDays: number = 14,
): number | null {
  if (windowDays <= 0) return null;
  const today = dateOnly(now);
  const values: number[] = [];
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (!dayHasLoggedFiber(foods, d)) continue;
    values.push(fiberForDay(foods, d));
  }
  if (values.length === 0) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return Number.isFinite(avg) ? avg : null;
}
