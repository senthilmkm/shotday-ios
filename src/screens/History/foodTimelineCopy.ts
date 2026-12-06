import { entryCalories } from '../../domain/foodCalories';
import { entryFiberGrams } from '../../domain/foodFiber';
import type { FoodEntry } from '../../types/domain';
import type { TimelineEntry } from './timeline';

/** History / Fuel line: `Chicken bowl · 520 kcal · 38g protein · 12g fiber` */
export function foodTimelineTitle(entry: FoodEntry): string {
  const parts = [entry.name?.trim() || 'Meal'];
  const kcal = entryCalories(entry);
  if (kcal != null) parts.push(`${Math.round(kcal)} kcal`);
  if (entry.proteinGrams > 0) {
    parts.push(`${Math.round(entry.proteinGrams)}g protein`);
  }
  const fiber = entryFiberGrams(entry);
  if (fiber != null) {
    parts.push(`${Math.round(fiber)}g fiber`);
  }
  // Protein-only presets with 0g still need a readable fallback.
  if (parts.length === 1) {
    parts.push(`${Math.round(entry.proteinGrams)}g protein`);
  }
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

/** Sum of finite fiber grams on food rows in a day group; null if none. */
export function dayGroupFiber(entries: TimelineEntry[]): number | null {
  let sum = 0;
  let any = false;
  for (const e of entries) {
    if (e.kind !== 'food') continue;
    const f = entryFiberGrams(e.data);
    if (f == null) continue;
    sum += f;
    any = true;
  }
  return any ? sum : null;
}

/** Compact day header: `750 kcal · 12g fiber` — only fields that exist. */
export function dayGroupFuelLabel(entries: TimelineEntry[]): string | null {
  const parts: string[] = [];
  const kcal = dayGroupCalories(entries);
  const fiber = dayGroupFiber(entries);
  if (kcal != null) parts.push(`${Math.round(kcal).toLocaleString()} kcal`);
  if (fiber != null) parts.push(`${Math.round(fiber)}g fiber`);
  return parts.length > 0 ? `${parts.join(' · ')} logged` : null;
}
