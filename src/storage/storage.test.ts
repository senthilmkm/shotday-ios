import {
  CURRENT_SCHEMA_VERSION,
  EMPTY_DB,
  type ShotdayDb,
} from '../types/domain';
import {
  STORAGE_KEY,
  clearDb,
  createMemoryStore,
  loadDb,
  saveDb,
} from './storage';

describe('loadDb', () => {
  it('returns EMPTY_DB when nothing is stored', async () => {
    const store = createMemoryStore();
    const db = await loadDb(store);
    expect(db).toEqual(EMPTY_DB);
  });

  it('returns a fresh clone (not the EMPTY_DB constant) so callers can mutate freely', async () => {
    const store = createMemoryStore();
    const db = await loadDb(store);
    db.injections.push({ id: 'x', takenAt: '2026-06-01T00:00:00Z', zone: 'BELLY_UL', doseMg: 0.5 });
    expect(EMPTY_DB.injections).toHaveLength(0); // didn't mutate the constant
  });

  it('round-trips a saved db through the store', async () => {
    const store = createMemoryStore();
    const db: ShotdayDb = {
      ...EMPTY_DB,
      injections: [
        { id: 'a', takenAt: '2026-05-31T09:00:00Z', zone: 'BELLY_UL', doseMg: 0.5 },
      ],
      profile: { ...EMPTY_DB.profile, weight: 175, weightUnit: 'LB' },
    };
    await saveDb(store, db);
    const loaded = await loadDb(store);
    expect(loaded.injections).toHaveLength(1);
    expect(loaded.injections[0]?.zone).toBe('BELLY_UL');
    expect(loaded.profile.weight).toBe(175);
  });

  it('returns EMPTY_DB on corrupt JSON instead of throwing', async () => {
    const store = createMemoryStore({ [STORAGE_KEY]: '{not valid json' });
    const db = await loadDb(store);
    expect(db).toEqual(EMPTY_DB);
  });

  it('preserves journal + Pro cache when schema version differs (never wipe on update)', async () => {
    const future = {
      schemaVersion: 99,
      profile: {
        ...EMPTY_DB.profile,
        onboardingComplete: true,
        proUntil: '2099-01-01T00:00:00.000Z',
        weight: 180,
        weightUnit: 'LB' as const,
      },
      injections: [
        {
          id: 'inj1',
          takenAt: '2026-06-01T09:00:00.000Z',
          zone: 'BELLY_UL' as const,
          doseMg: 0.5,
        },
      ],
      foods: [
        {
          id: 'f1',
          loggedAt: '2026-06-02T12:00:00.000Z',
          name: 'Eggs',
          proteinGrams: 12,
          preset: true,
        },
      ],
    };
    const store = createMemoryStore({
      [STORAGE_KEY]: JSON.stringify(future),
    });
    const db = await loadDb(store);
    expect(db.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(db.profile.proUntil).toBe('2099-01-01T00:00:00.000Z');
    expect(db.injections).toHaveLength(1);
    expect(db.foods).toHaveLength(1);
    expect(db.profile.onboardingComplete).toBe(true);
  });

  it('back-fills missing arrays so the app never sees undefined collections', async () => {
    const partial = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profile: EMPTY_DB.profile,
      // injections, sideEffects, foods, weightEntries, doseHistory,
      // refillHistory all missing
      refill: null,
    };
    const store = createMemoryStore({ [STORAGE_KEY]: JSON.stringify(partial) });
    const db = await loadDb(store);
    expect(db.injections).toEqual([]);
    expect(db.sideEffects).toEqual([]);
    expect(db.foods).toEqual([]);
    expect(db.waterEntries).toEqual([]);
    expect(db.weightEntries).toEqual([]);
    expect(db.doseHistory).toEqual([]);
    expect(db.refillHistory).toEqual([]);
  });

  it('seeds weight history from legacy current profile weight', async () => {
    const partial = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profile: {
        ...EMPTY_DB.profile,
        weight: 203,
        weightUnit: 'LB',
        weightUpdatedAt: '2026-06-01T08:00:00.000Z',
      },
      injections: [],
      sideEffects: [],
      foods: [],
      doseHistory: [],
      refill: null,
      // legacy blob has no weightEntries
    };
    const store = createMemoryStore({ [STORAGE_KEY]: JSON.stringify(partial) });
    const db = await loadDb(store);
    expect(db.weightEntries).toEqual([
      {
        id: 'weight-migrated-current',
        loggedAt: '2026-06-01T08:00:00.000Z',
        weight: 203,
        unit: 'LB',
        note: 'Migrated current weight',
      },
    ]);
  });

  it('seeds refill history from legacy current refill setup', async () => {
    const partial = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profile: EMPTY_DB.profile,
      injections: [],
      sideEffects: [],
      foods: [],
      weightEntries: [],
      doseHistory: [],
      refill: {
        dosesPerPen: 4,
        lastFilledAt: '2026-06-01T00:00:00.000Z',
        refillRequested: false,
      },
      // legacy blob has no refillHistory
    };
    const store = createMemoryStore({ [STORAGE_KEY]: JSON.stringify(partial) });
    const db = await loadDb(store);
    expect(db.refillHistory).toEqual([
      {
        id: 'refill-migrated-current',
        type: 'SETUP',
        loggedAt: '2026-06-01T00:00:00.000Z',
        dosesPerPen: 4,
        lastFilledAt: '2026-06-01T00:00:00.000Z',
        note: 'Migrated current refill setup',
      },
    ]);
  });

  it('1.0.3 → 1.1.0 additive migrate preserves Pro and journal data', async () => {
    const legacy = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profile: {
        ...EMPTY_DB.profile,
        onboardingComplete: true,
        proUntil: '2099-01-01T00:00:00.000Z',
        // pre–Food Snap: no Snap flags on disk
      },
      injections: [
        { id: 'inj-1', takenAt: '2026-06-01T00:00:00.000Z', zone: 'BELLY_UL' as const, doseMg: 0.5 },
      ],
      sideEffects: [],
      foods: [
        {
          id: 'food-1',
          loggedAt: '2026-06-01T12:00:00.000Z',
          name: 'Greek yogurt',
          proteinGrams: 15,
          preset: true,
        },
      ],
      waterEntries: [],
      weightEntries: [],
      doseHistory: [],
      refill: null,
      refillHistory: [],
    };
    const store = createMemoryStore({ [STORAGE_KEY]: JSON.stringify(legacy) });
    const db = await loadDb(store);
    expect(db.profile.proUntil).toBe('2099-01-01T00:00:00.000Z');
    expect(db.injections).toHaveLength(1);
    expect(db.foods).toHaveLength(1);
    expect(db.foods[0]?.name).toBe('Greek yogurt');
    expect(db.profile.hasConsentedAiMealAnalysis).toBe(false);
    expect(db.profile.hasSeenFoodSnapHomeTip).toBe(false);
    expect(db.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('backfills lifetimeInjectionsCount from existing injections on legacy blobs', async () => {
    const legacy = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profile: { ...EMPTY_DB.profile }, // lacks lifetimeInjectionsCount
      injections: [
        { id: 'inj-1', takenAt: '2026-06-01T00:00:00.000Z', zone: 'BELLY_UL' as const, doseMg: 0.5 },
        { id: 'inj-2', takenAt: '2026-06-08T00:00:00.000Z', zone: 'BELLY_UR' as const, doseMg: 0.5 },
      ],
      sideEffects: [],
      foods: [],
      weightEntries: [],
      doseHistory: [],
      refill: null,
      refillHistory: [],
    };
    const store = createMemoryStore({ [STORAGE_KEY]: JSON.stringify(legacy) });
    const db = await loadDb(store);
    expect(db.profile.lifetimeInjectionsCount).toBe(2);
  });
});

describe('saveDb', () => {
  it('writes the full blob under STORAGE_KEY', async () => {
    const store = createMemoryStore();
    await saveDb(store, EMPTY_DB);
    const raw = await store.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toEqual(EMPTY_DB);
  });
});

describe('clearDb', () => {
  it('removes the stored value so subsequent loads start fresh', async () => {
    const store = createMemoryStore();
    await saveDb(store, { ...EMPTY_DB, profile: { ...EMPTY_DB.profile, weight: 999 } });
    await clearDb(store);
    const db = await loadDb(store);
    expect(db).toEqual(EMPTY_DB);
  });
});
