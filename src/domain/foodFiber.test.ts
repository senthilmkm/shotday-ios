import {
  avgFiberOnLoggedDays,
  buildFiberOnlyEntry,
  dayHasLoggedFiber,
  fiberForDay,
  fiberGoalProgress,
  fiberSeriesLastDays,
  parseDailyFiberGoal,
} from './foodFiber';
import type { FoodEntry } from '../types/domain';

const day = new Date(2026, 2, 6, 15, 0, 0);

function food(partial: Partial<FoodEntry> & Pick<FoodEntry, 'id' | 'loggedAt' | 'name'>): FoodEntry {
  return {
    proteinGrams: 10,
    preset: false,
    ...partial,
  };
}

describe('foodFiber', () => {
  it('sums only finite fiber fields for the calendar day', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T08:00:00',
        name: 'Oats',
        fiberGrams: 6,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-06T12:00:00',
        name: 'Chicken',
        fiberGrams: null,
      }),
      food({
        id: '3',
        loggedAt: '2026-03-05T12:00:00',
        name: 'Yesterday',
        fiberGrams: 20,
      }),
      food({
        id: '4',
        loggedAt: '2026-03-06T18:00:00',
        name: 'Beans',
        fiberGrams: 8.4,
      }),
    ];
    expect(dayHasLoggedFiber(foods, day)).toBe(true);
    expect(fiberForDay(foods, day)).toBe(14.4);
  });

  it('treats protein-only days as no fiber logged', () => {
    const foods = [
      food({ id: '1', loggedAt: '2026-03-06T12:00:00', name: 'Chicken', proteinGrams: 35 }),
    ];
    expect(dayHasLoggedFiber(foods, day)).toBe(false);
    expect(fiberForDay(foods, day)).toBe(0);
  });

  it('fiberGoalProgress is soft and null when goal off', () => {
    expect(fiberGoalProgress(10, null)).toBeNull();
    expect(fiberGoalProgress(12, 25)).toEqual({ progress: 12 / 25, remaining: 13 });
    expect(fiberGoalProgress(30, 25)?.progress).toBe(1);
    expect(fiberGoalProgress(30, 25)?.remaining).toBe(0);
  });

  it('parseDailyFiberGoal validates Settings input', () => {
    expect(parseDailyFiberGoal('')).toBeNull();
    expect(parseDailyFiberGoal('25')).toBe(25);
    expect(parseDailyFiberGoal('0')).toBeNull();
    expect(parseDailyFiberGoal('abc')).toBeNull();
    expect(parseDailyFiberGoal('250')).toBeNull();
  });

  it('buildFiberOnlyEntry stores rounded grams', () => {
    const entry = buildFiberOnlyEntry(7.6, day);
    expect(entry.name).toBe('Fiber');
    expect(entry.proteinGrams).toBe(0);
    expect(entry.fiberGrams).toBe(8);
    expect(entry.source).toBe('CUSTOM');
    expect(() => buildFiberOnlyEntry(0, day)).toThrow();
  });

  it('fiberSeriesLastDays keeps empty days blank (not zero intake)', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T12:00:00',
        name: 'Oats',
        fiberGrams: 10,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-04T12:00:00',
        name: 'Beans',
        fiberGrams: 8,
      }),
    ];
    const series = fiberSeriesLastDays(foods, day, 3);
    expect(series).toHaveLength(3);
    expect(series[0]!.hasFiber).toBe(true);
    expect(series[0]!.fiberGrams).toBe(8);
    expect(series[1]!.hasFiber).toBe(false);
    expect(series[1]!.fiberGrams).toBe(0);
    expect(series[2]!.isToday).toBe(true);
    expect(series[2]!.fiberGrams).toBe(10);
  });

  it('avgFiberOnLoggedDays excludes days without fiber fields', () => {
    const foods = [
      food({
        id: '1',
        loggedAt: '2026-03-06T12:00:00',
        name: 'Oats',
        fiberGrams: 10,
      }),
      food({
        id: '2',
        loggedAt: '2026-03-05T12:00:00',
        name: 'Chicken',
        proteinGrams: 30,
      }),
    ];
    expect(avgFiberOnLoggedDays(foods, day, 7)).toBe(10);
  });
});
