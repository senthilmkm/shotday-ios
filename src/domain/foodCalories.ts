import { dateOnly } from './dateMath';
import type { FoodEntry } from '../types/domain';

/** Finite calorie value or null if missing / invalid. */
export function entryCalories(entry: FoodEntry): number | null {
  const c = entry.calories;
  if (c == null) return null;
  return Number.isFinite(c) && c >= 0 ? c : null;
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
 * are excluded from the average.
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
    const daySum = caloriesForDay(foods, d);
    const start = dateOnly(d).getTime();
    const hasKcal = foods.some(
      (f) =>
        dateOnly(new Date(f.loggedAt)).getTime() === start && entryCalories(f) != null,
    );
    if (hasKcal) values.push(daySum);
  }
  if (values.length === 0) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return Number.isFinite(avg) ? avg : null;
}
