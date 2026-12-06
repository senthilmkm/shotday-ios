import { buildHomeNextStep } from './homeNextStep';
import { DEFAULT_PROFILE, EMPTY_DB, type ShotdayDb } from '../types/domain';

function dbWith(partial: Partial<ShotdayDb>): ShotdayDb {
  const baseProfile = {
    ...DEFAULT_PROFILE,
    onboardingComplete: true,
    shotDay: 'SUNDAY' as const,
    weight: 180,
    weightUnit: 'LB' as const,
  };
  return {
    ...EMPTY_DB,
    ...partial,
    profile: { ...baseProfile, ...(partial.profile ?? {}) },
  };
}

describe('buildHomeNextStep', () => {
  it('asks for first shot when empty', () => {
    const step = buildHomeNextStep(dbWith({ injections: [] }), new Date(2026, 8, 16));
    expect(step.action).toBe('SHOT');
    expect(step.headline.toLowerCase()).toContain('first shot');
  });

  it('asks for weight when profile weight is missing after a shot', () => {
    const now = new Date(2026, 8, 16, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        profile: {
          ...DEFAULT_PROFILE,
          onboardingComplete: true,
          shotDay: 'SUNDAY',
          weight: 0,
        },
        injections: [{ id: '1', takenAt: now.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
      }),
      now,
    );
    expect(step.action).toBe('WEIGHT');
  });

  it('points to protein on shot day before fuel is logged', () => {
    const now = new Date(2026, 8, 16, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        injections: [{ id: '1', takenAt: now.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
      }),
      now,
    );
    expect(step.action).toBe('FOOD');
    expect(step.foodTab).toBe('PROTEIN');
    expect(step.headline.toLowerCase()).toContain('protein');
  });

  it('advances to water after protein on shot day', () => {
    const now = new Date(2026, 8, 16, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        injections: [{ id: '1', takenAt: now.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
        foods: [
          {
            id: 'f1',
            name: 'Shake',
            proteinGrams: 25,
            preset: false,
            loggedAt: now.toISOString(),
          },
        ],
      }),
      now,
    );
    expect(step.action).toBe('FOOD');
    expect(step.foodTab).toBe('WATER');
  });

  it('says caught up when shot-day fuel is done', () => {
    const now = new Date(2026, 8, 16, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        injections: [{ id: '1', takenAt: now.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
        foods: [
          {
            id: 'f1',
            name: 'Shake',
            proteinGrams: 25,
            preset: false,
            loggedAt: now.toISOString(),
          },
        ],
        waterEntries: [
          { id: 'w1', amountOz: 8, loggedAt: now.toISOString(), label: 'glass' },
        ],
      }),
      now,
    );
    expect(step.action).toBe('NONE');
  });

  it('points to symptoms 1–2 days after shot until logged', () => {
    const shot = new Date(2026, 8, 14, 8, 0, 0);
    const now = new Date(2026, 8, 15, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        injections: [{ id: '1', takenAt: shot.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
      }),
      now,
    );
    expect(step.action).toBe('SYMPTOMS');
  });

  it('advances past symptoms once logged today', () => {
    const shot = new Date(2026, 8, 14, 8, 0, 0);
    const now = new Date(2026, 8, 15, 10, 0, 0);
    const step = buildHomeNextStep(
      dbWith({
        injections: [{ id: '1', takenAt: shot.toISOString(), zone: 'BELLY_UL', doseMg: 5 }],
        sideEffects: [
          {
            id: 's1',
            loggedAt: now.toISOString(),
            dayAfterShot: 1,
            doseMg: 5,
            metrics: {
              NAUSEA: 1,
              FATIGUE: 1,
              CONSTIPATION: 1,
              APPETITE_SUPPRESSION: 1,
              MOOD: 1,
              ANXIETY: 1,
            },
            chips: [],
            customSymptoms: [],
          },
        ],
      }),
      now,
    );
    expect(step.action).toBe('FOOD');
    expect(step.foodTab).toBe('PROTEIN');
  });
});
