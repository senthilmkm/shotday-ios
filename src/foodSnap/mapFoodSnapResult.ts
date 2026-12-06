import type { FoodEntry } from '../types/domain';
import { parseLocaleNumber } from '../utils/parseLocaleNumber';
import type { FoodSnapAnalyzeSuccess } from './foodSnapAnalyzeClient';

/** Map proxy success payload → editable review defaults (strings for TextInputs). */
export function reviewFieldsFromSnap(data: FoodSnapAnalyzeSuccess['data']): {
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
} {
  return {
    name: data.dish_name?.trim() || 'Meal',
    // Missing calorie estimate → blank (not "0") so Fuel never treats empty as zero.
    calories: optionalMacroString(data.total_calories),
    protein: optionalMacroString(data.total_protein_g, { allowZeroDefault: true }),
    carbs: optionalMacroString(data.total_carbs_g),
    fat: optionalMacroString(data.total_fat_g),
    fiber: optionalMacroString(data.total_fiber_g),
  };
}

/** Format a snap macro for review TextInputs. Invalid/missing → blank unless allowZeroDefault. */
function optionalMacroString(
  raw: unknown,
  opts?: { allowZeroDefault?: boolean },
): string {
  // null/undefined/'' must stay blank — Number(null)===0 would fake a zero calorie day.
  if (raw === null || raw === undefined || raw === '') {
    return opts?.allowZeroDefault ? '0' : '';
  }
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    return opts?.allowZeroDefault ? '0' : '';
  }
  return String(Math.round(n));
}

/** Build a SNAP FoodEntry from edited review fields (never stores a photo). */
export function foodEntryFromSnapReview(input: {
  id: string;
  loggedAt: string;
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
}): FoodEntry | { error: string } {
  const proteinRaw = input.protein.trim();
  if (proteinRaw.length === 0) {
    return { error: 'Protein grams are required so Fuel can track your day.' };
  }
  const proteinGrams = parseLocaleNumber(proteinRaw);
  if (!Number.isFinite(proteinGrams) || proteinGrams < 0) {
    return { error: 'Enter a valid protein amount (0 or more grams).' };
  }

  const parseOptional = (raw: string, label: string): number | null | { error: string } => {
    const t = raw.trim();
    if (t.length === 0) return null;
    const n = parseLocaleNumber(t);
    if (!Number.isFinite(n) || n < 0) {
      return { error: `${label} needs a valid number (or leave it blank).` };
    }
    return n;
  };

  const calories = parseOptional(input.calories, 'Calories');
  if (calories && typeof calories === 'object' && 'error' in calories) return calories;
  const carbs = parseOptional(input.carbs, 'Carbs');
  if (carbs && typeof carbs === 'object' && 'error' in carbs) return carbs;
  const fat = parseOptional(input.fat, 'Fat');
  if (fat && typeof fat === 'object' && 'error' in fat) return fat;
  const fiber = parseOptional(input.fiber, 'Fiber');
  if (fiber && typeof fiber === 'object' && 'error' in fiber) return fiber;

  return {
    id: input.id,
    loggedAt: input.loggedAt,
    name: input.name.trim() || 'Meal',
    proteinGrams,
    preset: false,
    calories: typeof calories === 'number' ? calories : null,
    carbsGrams: typeof carbs === 'number' ? carbs : null,
    fatGrams: typeof fat === 'number' ? fat : null,
    fiberGrams: typeof fiber === 'number' ? fiber : null,
    source: 'SNAP',
    snapMeta: { analyzedAt: new Date().toISOString(), hadPhoto: true },
  };
}
