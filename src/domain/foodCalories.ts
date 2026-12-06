import { parseLocaleNumber } from '../utils/parseLocaleNumber';
import { dateOnly } from './dateMath';
import type { FoodEntry } from '../types/domain';

/** Finite calorie value or null if missing / invalid. */
export function entryCalories(entry: FoodEntry): number | null {
  const c = entry.calories;
  if (c == null) return null;
  return Number.isFinite(c) && c >= 0 ? c : null;
}

/** True when the day has at least one food row with a finite calorie field. */
export function dayHasLoggedCalories(foods: FoodEntry[], day: Date): boolean {
  const start = dateOnly(day).getTime();
  return foods.some(
    (f) =>
      dateOnly(new Date(f.loggedAt)).getTime() === start && entryCalories(f) != null,
  );
}

/** Sum of finite calorie fields for a local calendar day. */
export function caloriesForDay(foods: FoodEntry[], day: Date): number {
  const start = dateOnly(day).getTime();
  let sum = 0;
  for (const f of foods) {
    if (dateOnly(new Date(f.loggedAt)).getTime() !== start) continue;
    const c = entryCalories(f);
    if (c != null) sum += c;
  }
  return sum;
}

/**
 * Mean daily calories over the last `windowDays` local days that have
 * at least one finite calorie entry. Days with only protein-only rows
 * are excluded from the average (honesty: empty ≠ zero).
 */
export function avgCaloriesOnLoggedDays(
  foods: FoodEntry[],
  now: Date,
  windowDays: number = 7,
): number | null {
  if (windowDays <= 0) return null;
  const today = dateOnly(now);
  const values: number[] = [];
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (!dayHasLoggedCalories(foods, d)) continue;
    values.push(caloriesForDay(foods, d));
  }
  if (values.length === 0) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return Number.isFinite(avg) ? avg : null;
}

export interface CalorieDayPoint {
  /** Local calendar day (midnight). */
  day: Date;
  /** Short weekday label for UI (M T W …). */
  weekdayShort: string;
  /** Sum of kcal that day (0 when hasKcal is false). */
  calories: number;
  /** True only when ≥1 entry that day has a calorie field. */
  hasKcal: boolean;
  isToday: boolean;
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/**
 * Oldest → newest series for Fuel / History bars.
 * Empty days stay `hasKcal: false` so UI never paints them as zero intake.
 */
export function calorieSeriesLastDays(
  foods: FoodEntry[],
  now: Date,
  windowDays: number = 7,
): CalorieDayPoint[] {
  if (windowDays <= 0) return [];
  const today = dateOnly(now);
  const out: CalorieDayPoint[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const hasKcal = dayHasLoggedCalories(foods, d);
    out.push({
      day: d,
      weekdayShort: WEEKDAY_SHORT[d.getDay()] ?? '·',
      calories: hasKcal ? caloriesForDay(foods, d) : 0,
      hasKcal,
      isToday: i === 0,
    });
  }
  return out;
}

/** Soft progress vs optional goal — never shame; clamp 0..1 for bar width. */
export function calorieGoalProgress(
  loggedKcal: number,
  goalKcal: number | null | undefined,
): { progress: number; remaining: number | null } | null {
  if (goalKcal == null || !Number.isFinite(goalKcal) || goalKcal <= 0) return null;
  const logged = Number.isFinite(loggedKcal) && loggedKcal > 0 ? loggedKcal : 0;
  return {
    progress: Math.min(1, logged / goalKcal),
    remaining: Math.max(0, Math.round(goalKcal - logged)),
  };
}

/**
 * Week-over-week avg kcal (this 7 days vs prior 7), only when both windows
 * have at least one logged-kcal day.
 */
export function calorieWeekOverWeek(
  foods: FoodEntry[],
  now: Date,
): { thisWeekAvg: number; priorWeekAvg: number; delta: number } | null {
  const thisWeek = avgCaloriesOnLoggedDays(foods, now, 7);
  const priorEnd = dateOnly(now);
  priorEnd.setDate(priorEnd.getDate() - 7);
  const priorWeek = avgCaloriesOnLoggedDays(foods, priorEnd, 7);
  if (thisWeek == null || priorWeek == null) return null;
  return {
    thisWeekAvg: thisWeek,
    priorWeekAvg: priorWeek,
    delta: thisWeek - priorWeek,
  };
}

/** Normalize Settings input → stored goal (null = off). */
export function parseDailyCalorieGoal(raw: string): number | null {
  const t = raw.trim();
  if (t.length === 0) return null;
  // Locale-safe: "1,500" / "1.500" → 1500 (not parseInt → 1).
  const n = Math.round(parseLocaleNumber(t));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > 10000) return null;
  return n;
}
