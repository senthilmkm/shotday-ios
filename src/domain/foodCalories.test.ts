import {
  avgCaloriesOnLoggedDays,
  calorieGoalProgress,
  calorieSeriesLastDays,
  calorieWeekOverWeek,
  caloriesForDay,
  dayHasLoggedCalories,
  entryCalories,
  parseDailyCalorieGoal,
} from './foodCalories';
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
    expect(dayHasLoggedCalories(foods, day)).toBe(true);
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

  it('calorieSeriesLastDays is oldest→newest with empty honesty', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T12:00:00',
        name: 'a',
        proteinGrams: 10,
        calories: 400,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-04T12:00:00',
        name: 'b',
        proteinGrams: 10,
        calories: 200,
      }),
    ];
    const series = calorieSeriesLastDays(foods, day, 3);
    expect(series).toHaveLength(3);
    expect(series[0]!.hasKcal).toBe(true);
    expect(series[0]!.calories).toBe(200);
    expect(series[1]!.hasKcal).toBe(false);
    expect(series[1]!.calories).toBe(0);
    expect(series[2]!.isToday).toBe(true);
    expect(series[2]!.calories).toBe(400);
  });

  it('calorieGoalProgress is soft and null when goal off', () => {
    expect(calorieGoalProgress(500, null)).toBeNull();
    expect(calorieGoalProgress(900, 1800)).toEqual({ progress: 0.5, remaining: 900 });
    expect(calorieGoalProgress(2000, 1800)?.progress).toBe(1);
    expect(calorieGoalProgress(2000, 1800)?.remaining).toBe(0);
  });

  it('calorieWeekOverWeek needs both windows', () => {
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
        loggedAt: '2026-02-27T12:00:00',
        name: 'b',
        proteinGrams: 10,
        calories: 300,
      }),
    ];
    const wow = calorieWeekOverWeek(foods, day);
    expect(wow).not.toBeNull();
    expect(wow!.thisWeekAvg).toBe(100);
    expect(wow!.priorWeekAvg).toBe(300);
    expect(wow!.delta).toBe(-200);
  });

  it('parseDailyCalorieGoal validates Settings input', () => {
    expect(parseDailyCalorieGoal('')).toBeNull();
    expect(parseDailyCalorieGoal('1800')).toBe(1800);
    expect(parseDailyCalorieGoal('0')).toBeNull();
    expect(parseDailyCalorieGoal('abc')).toBeNull();
  });

  it('parseDailyCalorieGoal accepts locale thousands separators', () => {
    expect(parseDailyCalorieGoal('1,500')).toBe(1500);
    expect(parseDailyCalorieGoal('1.500')).toBe(1500);
  });
});
