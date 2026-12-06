import { dayGroupCalories, foodTimelineTitle, isSnapFood } from './foodTimelineCopy';
import type { TimelineEntry } from './timeline';
import type { FoodEntry } from '../../types/domain';

function food(over: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: 'f1',
    loggedAt: '2026-06-10T12:00:00.000Z',
    name: 'Chicken bowl',
    proteinGrams: 38,
    preset: false,
    calories: 520,
    source: 'SNAP',
    ...over,
  };
}

describe('foodTimelineTitle', () => {
  it('formats snap meals with kcal + protein', () => {
    expect(foodTimelineTitle(food())).toBe('Chicken bowl · 520 kcal · 38g protein');
  });

  it('omits kcal when missing', () => {
    expect(foodTimelineTitle(food({ calories: null, source: 'CUSTOM' }))).toBe(
      'Chicken bowl · 38g protein',
    );
  });
});

describe('isSnapFood', () => {
  it('detects SNAP source', () => {
    expect(isSnapFood(food())).toBe(true);
    expect(isSnapFood(food({ source: 'PRESET' }))).toBe(false);
  });
});

describe('dayGroupCalories', () => {
  it('sums finite kcal on food rows only', () => {
    const entries: TimelineEntry[] = [
      { kind: 'food', date: new Date('2026-06-10T12:00:00'), data: food({ calories: 520 }) },
      { kind: 'food', date: new Date('2026-06-10T13:00:00'), data: food({ id: 'f2', calories: 200 }) },
      {
        kind: 'injection',
        date: new Date('2026-06-10T08:00:00'),
        data: {
          id: 'i1',
          takenAt: '2026-06-10T08:00:00.000Z',
          zone: 'BELLY_UL',
          doseMg: 0.25,
        },
      },
    ];
    expect(dayGroupCalories(entries)).toBe(720);
  });

  it('returns null when no kcal present', () => {
    const entries: TimelineEntry[] = [
      {
        kind: 'food',
        date: new Date('2026-06-10T12:00:00'),
        data: food({ calories: null, source: 'PRESET' }),
      },
    ];
    expect(dayGroupCalories(entries)).toBeNull();
  });
});
