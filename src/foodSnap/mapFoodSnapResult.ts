import type { FoodEntry } from '../types/domain';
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
    calories: String(Math.round(Number(data.total_calories) || 0)),
    protein: String(Math.round(Number(data.total_protein_g) || 0)),
    carbs: String(Math.round(Number(data.total_carbs_g) || 0)),
    fat: String(Math.round(Number(data.total_fat_g) || 0)),
    fiber: String(Math.round(Number(data.total_fiber_g) || 0)),
  };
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
  const proteinGrams = parseFloat(input.protein);
  if (!Number.isFinite(proteinGrams) || proteinGrams < 0) {
    return { error: 'Enter a protein amount (grams) before saving.' };
  }
  const calories = parseFloat(input.calories);
  const carbs = parseFloat(input.carbs);
  const fat = parseFloat(input.fat);
  const fiber = parseFloat(input.fiber);
  return {
    id: input.id,
    loggedAt: input.loggedAt,
    name: input.name.trim() || 'Meal',
    proteinGrams,
    preset: false,
    calories: Number.isFinite(calories) ? calories : null,
    carbsGrams: Number.isFinite(carbs) ? carbs : null,
    fatGrams: Number.isFinite(fat) ? fat : null,
    fiberGrams: Number.isFinite(fiber) ? fiber : null,
    source: 'SNAP',
    snapMeta: { analyzedAt: new Date().toISOString(), hadPhoto: true },
  };
}
