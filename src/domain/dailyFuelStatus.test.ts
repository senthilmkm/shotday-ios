import { buildDailyFuelStatus } from './dailyFuelStatus';
import { EMPTY_DB, type ShotdayDb } from '../types/domain';

const day = new Date(2026, 2, 6, 15, 0, 0);

function db(over: Partial<ShotdayDb> = {}): ShotdayDb {
  const base = JSON.parse(JSON.stringify(EMPTY_DB)) as ShotdayDb;
  return {
    ...base,
    ...over,
    profile: { ...base.profile, ...(over.profile ?? {}) },
  };
}

describe('buildDailyFuelStatus', () => {
  it('shows protein + water always; hides calorie/fiber until goal or log', () => {
    const status = buildDailyFuelStatus(
      db({ profile: { ...EMPTY_DB.profile, weight: 180, weightUnit: 'LB' } }),
      day,
    );
    expect(status.visibleGuides.map((g) => g.id)).toEqual(['PROTEIN', 'WATER']);
    expect(status.visibleGuides.every((g) => g.state === 'EMPTY')).toBe(true);
    expect(status.metCount).toBe(0);
    expect(status.activeCount).toBe(2);
  });

  it('marks protein/water MET when targets are hit', () => {
    const status = buildDailyFuelStatus(
      db({
        profile: { ...EMPTY_DB.profile, weight: 160, weightUnit: 'LB' },
        foods: [
          {
            id: 'p1',
            name: 'Chicken',
            proteinGrams: 200,
            preset: false,
            loggedAt: '2026-03-06T12:00:00',
          },
        ],
        waterEntries: [
          {
            id: 'w1',
            amountOz: 128,
            loggedAt: '2026-03-06T10:00:00',
            label: 'bottle',
          },
        ],
      }),
      day,
    );
    const protein = status.guides.find((g) => g.id === 'PROTEIN')!;
    const water = status.guides.find((g) => g.id === 'WATER')!;
    expect(protein.state).toBe('MET');
    expect(water.state).toBe('MET');
    expect(status.metCount).toBe(2);
    expect(status.headline).toMatch(/All 2 daily guides look good/i);
  });

  it('shows calorie + fiber rows when goals are set, EMPTY until logged', () => {
    const status = buildDailyFuelStatus(
      db({
        profile: {
          ...EMPTY_DB.profile,
          weight: 180,
          weightUnit: 'LB',
          dailyCalorieGoalKcal: 1800,
          dailyFiberGoalG: 25,
        },
      }),
      day,
    );
    expect(status.visibleGuides.map((g) => g.id)).toEqual([
      'PROTEIN',
      'WATER',
      'CALORIES',
      'FIBER',
    ]);
    expect(status.guides.find((g) => g.id === 'CALORIES')!.state).toBe('EMPTY');
    expect(status.guides.find((g) => g.id === 'FIBER')!.state).toBe('EMPTY');
    expect(status.activeCount).toBe(4);
  });

  it('marks calorie/fiber MET at goal; PROGRESS under goal', () => {
    const under = buildDailyFuelStatus(
      db({
        profile: {
          ...EMPTY_DB.profile,
          weight: 180,
          weightUnit: 'LB',
          dailyCalorieGoalKcal: 2000,
          dailyFiberGoalG: 30,
        },
        foods: [
          {
            id: '1',
            name: 'Meal',
            proteinGrams: 20,
            calories: 900,
            fiberGrams: 10,
            preset: false,
            loggedAt: '2026-03-06T12:00:00',
          },
        ],
      }),
      day,
    );
    expect(under.guides.find((g) => g.id === 'CALORIES')!.state).toBe('PROGRESS');
    expect(under.guides.find((g) => g.id === 'FIBER')!.state).toBe('PROGRESS');
    expect(under.metCount).toBe(0);
    expect(under.headline).toMatch(/still open|on track/i);

    const met = buildDailyFuelStatus(
      db({
        profile: {
          ...EMPTY_DB.profile,
          weight: 180,
          weightUnit: 'LB',
          dailyCalorieGoalKcal: 2000,
          dailyFiberGoalG: 30,
        },
        foods: [
          {
            id: '1',
            name: 'Meal',
            proteinGrams: 20,
            calories: 2100,
            fiberGrams: 32,
            preset: false,
            loggedAt: '2026-03-06T12:00:00',
          },
        ],
      }),
      day,
    );
    expect(met.guides.find((g) => g.id === 'CALORIES')!.state).toBe('MET');
    expect(met.guides.find((g) => g.id === 'FIBER')!.state).toBe('MET');
  });

  it('shows logged calories without a goal as OFF (informational, not a miss)', () => {
    const status = buildDailyFuelStatus(
      db({
        profile: { ...EMPTY_DB.profile, weight: 180, weightUnit: 'LB' },
        foods: [
          {
            id: '1',
            name: 'Snap',
            proteinGrams: 15,
            calories: 450,
            preset: false,
            loggedAt: '2026-03-06T12:00:00',
          },
        ],
      }),
      day,
    );
    const cal = status.guides.find((g) => g.id === 'CALORIES')!;
    expect(cal.visible).toBe(true);
    expect(cal.state).toBe('OFF');
    expect(cal.valueLabel).toMatch(/450/);
    // Not counted toward active guides — no goal to “miss”.
    expect(status.activeCount).toBe(2);
  });

  it('protein without weight is OFF and nudges Set weight', () => {
    const status = buildDailyFuelStatus(db(), day);
    const protein = status.guides.find((g) => g.id === 'PROTEIN')!;
    expect(protein.state).toBe('OFF');
    expect(protein.valueLabel).toMatch(/Set weight/i);
  });
});
