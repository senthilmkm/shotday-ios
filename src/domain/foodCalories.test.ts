import { avgCaloriesOnLoggedDays, caloriesForDay, entryCalories } from './foodCalories';
import type { FoodEntry } from '../types/domain';

function food(
  over: Partial<FoodEntry> & Pick<FoodEntry, 'id' | 'loggedAt' | 'name' | 'proteinGrams'>,
): FoodEntry {
  return { preset: false, ...over };
}

describe('foodCalories', () => {
  const day = new Date('2026-03-06T15:00:00');

  it('entryCalories ignores missing and invalid values', () => {
    expect(entryCalories(food({ id: '1', loggedAt: day.toISOString(), name: 'a', proteinGrams: 10 }))).toBeNull();
    expect(
      entryCalories(
        food({ id: '2', loggedAt: day.toISOString(), name: 'b', proteinGrams: 10, calories: 200 }),
      ),
    ).toBe(200);
    expect(
      entryCalories(
        food({ id: '3', loggedAt: day.toISOString(), name: 'c', proteinGrams: 10, calories: NaN }),
      ),
    ).toBeNull();
  });

  it('caloriesForDay sums only that local day', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T08:00:00',
        name: 'yogurt',
        proteinGrams: 15,
        calories: 120,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-06T12:00:00',
        name: 'chicken',
        proteinGrams: 30,
        calories: 250,
      }),
      food({
        id: '3',
        loggedAt: '2026-03-05T12:00:00',
        name: 'old',
        proteinGrams: 20,
        calories: 999,
      }),
      food({
        id: '4',
        loggedAt: '2026-03-06T18:00:00',
        name: 'protein only',
        proteinGrams: 20,
      }),
    ];
    expect(caloriesForDay(foods, day)).toBe(370);
  });

  it('avgCaloriesOnLoggedDays averages only days with kcal', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T12:00:00',
        name: 'a',
        proteinGrams: 10,
        calories: 100,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-05T12:00:00',
        name: 'b',
        proteinGrams: 10,
        calories: 300,
      }),
      food({
        id: '3',
        loggedAt: '2026-03-04T12:00:00',
        name: 'c',
        proteinGrams: 10,
      }),
    ];
    expect(avgCaloriesOnLoggedDays(foods, day, 7)).toBe(200);
  });

  it('avgCaloriesOnLoggedDays returns null when no kcal days', () => {
    const foods = [
      food({ id: '1', loggedAt: '2026-03-06T12:00:00', name: 'a', proteinGrams: 10 }),
    ];
    expect(avgCaloriesOnLoggedDays(foods, day, 7)).toBeNull();
  });
});
