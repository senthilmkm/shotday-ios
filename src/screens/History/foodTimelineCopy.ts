import { entryCalories } from '../../domain/foodCalories';
import type { FoodEntry } from '../../types/domain';
import type { TimelineEntry } from './timeline';

/** History / Fuel line: `Chicken bowl · 520 kcal · 38g protein` */
export function foodTimelineTitle(entry: FoodEntry): string {
  const parts = [entry.name?.trim() || 'Meal'];
  const kcal = entryCalories(entry);
  if (kcal != null) parts.push(`${Math.round(kcal)} kcal`);
  parts.push(`${Math.round(entry.proteinGrams)}g protein`);
  return parts.join(' · ');
}

export function isSnapFood(entry: FoodEntry): boolean {
  return entry.source === 'SNAP';
}

/** Sum of finite kcal on food rows in a day group; null if none. */
export function dayGroupCalories(entries: TimelineEntry[]): number | null {
  let sum = 0;
  let any = false;
  for (const e of entries) {
    if (e.kind !== 'food') continue;
    const c = entryCalories(e.data);
    if (c == null) continue;
    sum += c;
    any = true;
  }
  return any ? sum : null;
}
