// End-to-end integration tests covering full user journeys through the
// data layer. We don't render React Native components here — instead we
// drive the same state mutations the screens drive, then assert the
// resulting `ShotdayDb` looks correct.
//
// Why not Maestro/Detox? Those need a Mac + iOS simulator (or an Android
// emulator) and don't run in our Windows CI. The screens themselves are
// thin wrappers around these mutations, so this layer covers ~95% of the
// behavior that could regress.

import {
  buildPostShotEntry,
  buildAdHocEntry,
  defaultMetrics,
} from '../domain/sideEffects';
import {
  buildCustomEntry,
  buildPresetEntry,
  entriesForDay,
  FOOD_PRESETS,
  totalProteinForDay,
} from '../domain/food';
import { buildCycleConcierge } from '../domain/cycleConcierge';
import {
  buildWaterEntry,
  entriesForDay as waterEntriesForDay,
  totalWaterForDay,
  WATER_PRESETS,
  waterProgress,
  waterTargetMl,
  waterTargetOz,
} from '../domain/water';
import {
  dayAfterShot,
  daysSinceLastShot,
  daysUntilNext,
} from '../domain/dateMath';
import {
  daysUntilEligibleToBump,
  ladderIdForDrug,
  nextRung,
  previousRung,
  rungsForDrug,
} from '../domain/dose';
import {
  computeEntitlement,
  shouldShowTrialBanner,
  TRIAL_DAYS,
  trialDaysRemaining,
} from '../domain/entitlement';
import { FREE_SHOT_LIMIT, isFreeShotLimitReached } from '../domain/proGating';
import { proteinTargetGrams } from '../domain/protein';
import {
  calculateActiveLevelAt,
  generateMedicationCurve,
  simulateTitration,
  summarizeActiveLevel,
} from '../domain/medicationLevel';
import {
  defaultDosesPerPen,
  refillStatus,
} from '../domain/refill';
import { lastUsedZone, suggestNextZone } from '../domain/rotation';
import {
  buildSmartAlerts,
  markSmartAlertsSeen,
  unreadSmartAlertCount,
} from '../domain/smartAlerts';
import { planNotifications } from '../notifications/schedule';
import {
  createMemoryStore,
  loadDb,
  saveDb,
} from '../storage/storage';
import {
  CURRENT_SCHEMA_VERSION,
  EMPTY_DB,
  type DoseHistoryEntry,
  type Injection,
  type RefillSchedule,
  type ShotdayDb,
  type UserProfile,
} from '../types/domain';

// ────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────

function freshDb(): ShotdayDb {
  return JSON.parse(JSON.stringify(EMPTY_DB));
}

function applyOnboarding(db: ShotdayDb, overrides: Partial<UserProfile> = {}): ShotdayDb {
  return {
    ...db,
    profile: {
      ...db.profile,
      drug: 'OZEMPIC',
      currentDoseMg: 0.5,
      currentDoseLabel: '0.5 mg',
      weight: 175,
      weightUnit: 'LB',
      shotDay: 'SUNDAY',
      themePreference: 'AUTO',
      onboardingComplete: true,
      ...overrides,
    },
  };
}

function logInjection(
  db: ShotdayDb,
  zone: Injection['zone'],
  takenAt: Date,
): ShotdayDb {
  const nextLifetime = Math.max(
    db.profile.lifetimeInjectionsCount ?? 0,
    db.injections.length,
  ) + 1;
  return {
    ...db,
    profile: {
      ...db.profile,
      lifetimeInjectionsCount: nextLifetime,
    },
    injections: [
      {
        id: `inj-${takenAt.getTime()}-${zone}`,
        takenAt: takenAt.toISOString(),
        zone,
        doseMg: db.profile.currentDoseMg,
      },
      ...db.injections,
    ],
  };
}

// ────────────────────────────────────────────────────────────────────
// Onboarding journey
// ────────────────────────────────────────────────────────────────────

describe('integration: onboarding', () => {
  it('walks through all 6 steps and lands in a valid profile', () => {
    let db = freshDb();
    expect(db.profile.onboardingComplete).toBe(false);

    db = { ...db, profile: { ...db.profile, drug: 'MOUNJARO' } };
    db = {
      ...db,
      profile: { ...db.profile, currentDoseMg: 5.0, currentDoseLabel: '5.0 mg' },
      doseHistory: [{ id: 'd1', startedAt: new Date(2026, 5, 1).toISOString(), label: '5.0 mg', mg: 5.0 }],
    };
    db = { ...db, profile: { ...db.profile, weight: 200, weightUnit: 'LB' } };
    db = { ...db, profile: { ...db.profile, shotDay: 'WEDNESDAY' } };
    db = { ...db, profile: { ...db.profile, onboardingComplete: true } };

    expect(db.profile.onboardingComplete).toBe(true);
    expect(db.profile.drug).toBe('MOUNJARO');
    expect(ladderIdForDrug(db.profile.drug)).toBe('TIRZEPATIDE');
    expect(rungsForDrug(db.profile.drug)).toContainEqual({ label: '5.0 mg', mg: 5.0 });
    expect(proteinTargetGrams(db.profile.weight, db.profile.weightUnit)).toBe(140);
    expect(db.doseHistory).toHaveLength(1);
  });

  it('handles the OTHER drug path with a custom dose', () => {
    let db = freshDb();
    db = applyOnboarding(db, {
      drug: 'OTHER',
      customDrugName: 'Compounded semaglutide',
      currentDoseMg: 0.3,
      currentDoseLabel: '0.3 mg',
    });
    expect(rungsForDrug(db.profile.drug)).toEqual([]);
    expect(db.profile.customDrugName).toBe('Compounded semaglutide');
    expect(db.profile.currentDoseMg).toBe(0.3);
  });

  it('survives a "skip dose" path (currentDoseMg=0)', () => {
    let db = freshDb();
    db = applyOnboarding(db, { currentDoseMg: 0, currentDoseLabel: '' });
    // Home screen should not crash with currentDoseMg=0
    expect(nextRung(db.profile.drug, 0)).toBeNull();
    expect(db.profile.currentDoseLabel).toBe('');
  });
});

// ────────────────────────────────────────────────────────────────────
// Shot day → side effect → food log: a typical post-onboarding day
// ────────────────────────────────────────────────────────────────────

describe('integration: shot day flow', () => {
  it('recommends a fresh zone, logs an injection, and keeps suggesting non-recent zones', () => {
    let db = applyOnboarding(freshDb());
    expect(suggestNextZone(db.injections)).toBe('BELLY_UL');

    // Week 1: log left belly upper
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    // Suggestion must NOT be the same zone
    expect(suggestNextZone(db.injections)).not.toBe('BELLY_UL');
    expect(lastUsedZone(db.injections)).toBe('BELLY_UL');

    // Week 2: log whatever was suggested
    const week2Suggestion = suggestNextZone(db.injections);
    db = logInjection(db, week2Suggestion, new Date(2026, 5, 14, 9, 0));
    expect(lastUsedZone(db.injections)).toBe(week2Suggestion);
    expect(suggestNextZone(db.injections)).not.toBe(week2Suggestion);
  });

  it('snapshots the current dose at injection time so later dose changes do not rewrite history', () => {
    let db = applyOnboarding(freshDb(), { currentDoseMg: 0.25, currentDoseLabel: '0.25 mg' });
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    expect(db.injections[0]?.doseMg).toBe(0.25);

    // User bumps to 0.5 a few weeks later
    db = { ...db, profile: { ...db.profile, currentDoseMg: 0.5, currentDoseLabel: '0.5 mg' } };
    expect(db.injections[0]?.doseMg).toBe(0.25); // snapshot preserved
  });
});

describe('integration: side-effect window', () => {
  it('builds an entry across the full 1..7 day window and rejects day 0 / day 8+', () => {
    const shot = new Date(2026, 5, 7, 9, 0); // Sunday 9 AM
    const history: Injection[] = [
      { id: 'inj1', takenAt: shot.toISOString(), zone: 'BELLY_UL', doseMg: 0.5 },
    ];

    // Days 1 through 7 inclusive — Wegovy 2.4 mg patients commonly
    // report symptoms through day 5–6, so we need the full window.
    for (const dayOffset of [1, 2, 3, 4, 5, 6, 7]) {
      const now = new Date(2026, 5, 7 + dayOffset, 20, 0);
      const entry = buildPostShotEntry({
        metrics: { ...defaultMetrics(), NAUSEA: 4 },
        chips: ['HEADACHE'],
        customSymptoms: [],
        injections: history,
        now,
      });
      expect(entry).not.toBeNull();
      expect(entry!.dayAfterShot).toBe(dayOffset);
      expect(entry!.metrics.NAUSEA).toBe(4);
      expect(entry!.chips).toContain('HEADACHE');
      expect(entry!.doseMg).toBe(0.5);
    }

    // Day 0 → null
    expect(
      buildPostShotEntry({
        metrics: defaultMetrics(),
        chips: [],
        customSymptoms: [],
        injections: history,
        now: new Date(2026, 5, 7, 21, 0),
      }),
    ).toBeNull();

    // Day 8+ → null (next weekly cycle, ad-hoc)
    expect(
      buildPostShotEntry({
        metrics: defaultMetrics(),
        chips: [],
        customSymptoms: [],
        injections: history,
        now: new Date(2026, 5, 15, 9, 0),
      }),
    ).toBeNull();
  });

  it('falls back to ad-hoc when out of window, snapshotting profile dose', () => {
    const entry = buildAdHocEntry({
      metrics: { ...defaultMetrics(), FATIGUE: 5 },
      chips: [],
      customSymptoms: ['heart racing'],
      doseMg: 1.0,
      now: new Date(2026, 5, 1),
    });
    expect(entry.dayAfterShot).toBe(1);
    expect(entry.doseMg).toBe(1.0);
    expect(entry.metrics.FATIGUE).toBe(5);
    expect(entry.customSymptoms).toEqual(['heart racing']);
  });

  it('appends side-effect entries to the db (newest first)', () => {
    let db = applyOnboarding(freshDb());
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    const day1 = buildPostShotEntry({
      metrics: { ...defaultMetrics(), NAUSEA: 3 },
      chips: [],
      customSymptoms: [],
      injections: db.injections,
      now: new Date(2026, 5, 8, 20, 0),
    })!;
    const day2 = buildPostShotEntry({
      metrics: { ...defaultMetrics(), NAUSEA: 2 },
      chips: ['HEARTBURN'],
      customSymptoms: [],
      injections: db.injections,
      now: new Date(2026, 5, 9, 20, 0),
    })!;
    db = { ...db, sideEffects: [day2, day1] };
    expect(db.sideEffects).toHaveLength(2);
    expect(db.sideEffects[0]?.dayAfterShot).toBe(2);
    expect(db.sideEffects[1]?.dayAfterShot).toBe(1);
  });
});

// ────────────────────────────────────────────────────────────────────
// Food log: aggregation + custom entries
// ────────────────────────────────────────────────────────────────────

describe('integration: food log', () => {
  it('aggregates 3 preset taps + 1 custom entry into the day total', () => {
    let db = applyOnboarding(freshDb()); // 175 lb → 122 g (175 * 0.7 = 122.499… in IEEE-754)
    const target = proteinTargetGrams(db.profile.weight, db.profile.weightUnit);
    expect(target).toBe(122);

    const now = new Date(2026, 5, 1, 18, 0);
    const yogurt = FOOD_PRESETS.find((p) => p.id === 'yogurt')!;
    const eggs = FOOD_PRESETS.find((p) => p.id === 'eggs')!;
    const chicken = FOOD_PRESETS.find((p) => p.id === 'chicken')!;

    db = {
      ...db,
      foods: [
        buildPresetEntry(yogurt, new Date(2026, 5, 1, 8, 0)),
        buildPresetEntry(eggs, new Date(2026, 5, 1, 9, 0)),
        buildPresetEntry(chicken, new Date(2026, 5, 1, 13, 0)),
        buildCustomEntry('Smoothie', 25, new Date(2026, 5, 1, 17, 0)),
      ],
    };

    expect(totalProteinForDay(db.foods, now)).toBe(23 + 12 + 35 + 25);
    expect(entriesForDay(db.foods, now)).toHaveLength(4);
    expect(entriesForDay(db.foods, now)[0]?.name).toBe('Smoothie'); // newest first
  });

  it('does not bleed protein totals across calendar days', () => {
    let db = applyOnboarding(freshDb());
    db = {
      ...db,
      foods: [
        buildCustomEntry('Yesterday eve', 50, new Date(2026, 4, 31, 22, 0)),
        buildCustomEntry('Today morning', 30, new Date(2026, 5, 1, 8, 0)),
        buildCustomEntry('Tomorrow early', 40, new Date(2026, 5, 2, 1, 0)),
      ],
    };
    const now = new Date(2026, 5, 1, 12, 0);
    expect(totalProteinForDay(db.foods, now)).toBe(30);
  });

  it('removes a single entry without affecting others', () => {
    let db = applyOnboarding(freshDb());
    const yogurt = FOOD_PRESETS.find((p) => p.id === 'yogurt')!;
    const e1 = buildPresetEntry(yogurt, new Date(2026, 5, 1, 8, 0));
    const e2 = buildPresetEntry(yogurt, new Date(2026, 5, 1, 9, 0));
    const e3 = buildPresetEntry(yogurt, new Date(2026, 5, 1, 10, 0));
    db = { ...db, foods: [e3, e2, e1] };
    db = { ...db, foods: db.foods.filter((f) => f.id !== e2.id) };
    expect(db.foods).toHaveLength(2);
    expect(db.foods.map((f) => f.id)).toEqual([e3.id, e1.id]);
  });
});

// ────────────────────────────────────────────────────────────────────
// Multi-week journey: 3 weeks of typical usage
// ────────────────────────────────────────────────────────────────────

describe('integration: 3-week user journey', () => {
  it('keeps state coherent across 3 weeks of injections, side effects, and food', () => {
    let db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY', currentDoseMg: 0.25, currentDoseLabel: '0.25 mg' });
    db = {
      ...db,
      doseHistory: [
        { id: 'd1', startedAt: new Date(2026, 5, 1).toISOString(), label: '0.25 mg', mg: 0.25 },
      ],
    };

    const weeks: { shotDate: Date; foodDates: Date[] }[] = [
      {
        shotDate: new Date(2026, 5, 7, 9, 0),
        foodDates: [
          new Date(2026, 5, 8, 8, 0),
          new Date(2026, 5, 8, 13, 0),
          new Date(2026, 5, 8, 19, 0),
        ],
      },
      {
        shotDate: new Date(2026, 5, 14, 9, 0),
        foodDates: [new Date(2026, 5, 15, 12, 0)],
      },
      {
        shotDate: new Date(2026, 5, 21, 9, 0),
        foodDates: [],
      },
    ];

    for (const w of weeks) {
      const zone = suggestNextZone(db.injections);
      db = logInjection(db, zone, w.shotDate);

      // Day 1 side effect
      const sideEntry = buildPostShotEntry({
        metrics: { ...defaultMetrics(), NAUSEA: 3 },
        chips: [],
        customSymptoms: [],
        injections: db.injections,
        now: new Date(w.shotDate.getTime() + 24 * 60 * 60 * 1000 + 11 * 60 * 60 * 1000),
      });
      if (sideEntry) {
        db = { ...db, sideEffects: [sideEntry, ...db.sideEffects] };
      }

      // Food entries
      const yogurt = FOOD_PRESETS.find((p) => p.id === 'yogurt')!;
      for (const d of w.foodDates) {
        db = { ...db, foods: [buildPresetEntry(yogurt, d), ...db.foods] };
      }
    }

    expect(db.injections).toHaveLength(3);
    expect(db.sideEffects).toHaveLength(3);
    expect(db.foods).toHaveLength(4);

    // All side effects correctly tagged dayAfterShot=1
    for (const se of db.sideEffects) {
      expect(se.dayAfterShot).toBe(1);
    }
    // All injections snapshotted at 0.25 mg (we never bumped)
    for (const inj of db.injections) {
      expect(inj.doseMg).toBe(0.25);
    }
    // 3 different zones used (rotation working)
    const uniqueZones = new Set(db.injections.map((i) => i.zone));
    expect(uniqueZones.size).toBe(3);
  });

  it('correctly identifies "eligible to bump" after 28 days', () => {
    const startedAt = new Date(2026, 5, 1);
    const db = {
      ...applyOnboarding(freshDb()),
      doseHistory: [{ id: 'd1', startedAt: startedAt.toISOString(), label: '0.25 mg', mg: 0.25 }],
    };
    const day27 = new Date(2026, 5, 28);
    const day28 = new Date(2026, 5, 29);
    expect(daysUntilEligibleToBump(new Date(db.doseHistory[0]!.startedAt), day27)).toBe(1);
    expect(daysUntilEligibleToBump(new Date(db.doseHistory[0]!.startedAt), day28)).toBe(0);
  });
});

// ────────────────────────────────────────────────────────────────────
// Persistence round-trip
// ────────────────────────────────────────────────────────────────────

describe('integration: persistence round-trip', () => {
  it('saves and reloads a full populated DB without data loss', async () => {
    const store = createMemoryStore();
    let db = applyOnboarding(freshDb());
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    const yogurt = FOOD_PRESETS.find((p) => p.id === 'yogurt')!;
    db = { ...db, foods: [buildPresetEntry(yogurt, new Date(2026, 5, 8, 8, 0))] };

    await saveDb(store, db);
    const reloaded = await loadDb(store);

    expect(reloaded.profile.drug).toBe('OZEMPIC');
    expect(reloaded.profile.weight).toBe(175);
    expect(reloaded.injections).toHaveLength(1);
    expect(reloaded.injections[0]?.zone).toBe('BELLY_UL');
    expect(reloaded.foods).toHaveLength(1);
    expect(reloaded.foods[0]?.proteinGrams).toBe(23);
    expect(reloaded.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('survives a forced "reset all data" action', async () => {
    const store = createMemoryStore();
    const db = applyOnboarding(freshDb());
    await saveDb(store, db);

    // Reset → wipe storage
    await store.removeItem('@shotday/db/v1');
    const after = await loadDb(store);
    expect(after).toEqual(EMPTY_DB);
    expect(after.profile.onboardingComplete).toBe(false);
  });
});

// ────────────────────────────────────────────────────────────────────
// Home-screen priority logic (simulates the routing decision)
// ────────────────────────────────────────────────────────────────────

describe('integration: home top-card priority', () => {
  // Mirrors HomeScreen's `topMode` logic. Kept inline so the test can
  // verify the priority order without importing React Native.
  type TopMode = 'POST_SHOT' | 'SHOT_DAY_LOGGED' | 'SHOT_DAY' | 'COUNTDOWN';
  function topMode(db: ShotdayDb, now: Date): TopMode {
    if (dayAfterShot(db.injections, now) !== null) return 'POST_SHOT';
    const isShotDay = daysUntilNext(db.profile.shotDay, now) === 0;
    if (!isShotDay) return 'COUNTDOWN';
    const sinceLast = daysSinceLastShot(db.injections, now);
    return sinceLast === 0 ? 'SHOT_DAY_LOGGED' : 'SHOT_DAY';
  }

  it('shows COUNTDOWN with no history and not-shot-day', () => {
    const db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    const monday = new Date(2026, 5, 1);
    expect(topMode(db, monday)).toBe('COUNTDOWN');
  });

  it('shows SHOT_DAY when today matches shotDay and no recent injection', () => {
    const db = applyOnboarding(freshDb(), { shotDay: 'MONDAY' });
    const monday = new Date(2026, 5, 1);
    expect(topMode(db, monday)).toBe('SHOT_DAY');
  });

  it('shows SHOT_DAY_LOGGED on shot day when a shot was already logged today', () => {
    // Sunday Jun 7 @ 9 AM shot; opening home Sunday Jun 7 @ 11 AM
    // should NOT invite the user to log again — it should celebrate
    // the logged shot and route taps to History.
    let db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    const shotAt = new Date(2026, 5, 7, 9, 0);
    db = logInjection(db, 'BELLY_UL', shotAt);
    const elevenAm = new Date(2026, 5, 7, 11, 0);
    expect(topMode(db, elevenAm)).toBe('SHOT_DAY_LOGGED');
  });

  it('shows POST_SHOT throughout the 1..7 day window after a shot', () => {
    let db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    const day1 = new Date(2026, 5, 8, 20, 0);
    const day3 = new Date(2026, 5, 10, 20, 0);
    const day5 = new Date(2026, 5, 12, 20, 0);
    const day7 = new Date(2026, 5, 14, 20, 0);
    expect(topMode(db, day1)).toBe('POST_SHOT');
    expect(topMode(db, day3)).toBe('POST_SHOT');
    expect(topMode(db, day5)).toBe('POST_SHOT');
    expect(topMode(db, day7)).toBe('POST_SHOT');
  });

  it('falls back to COUNTDOWN once the post-shot window passes', () => {
    let db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    // Day 8 (Mon Jun 15) is past the window AND not a shot day → COUNTDOWN.
    const day8 = new Date(2026, 5, 15, 20, 0);
    expect(topMode(db, day8)).toBe('COUNTDOWN');
  });

  it('returns SHOT_DAY when both conditions could match, after enough days have passed', () => {
    // Shot on Sunday week 1, today is Sunday week 3. POST_SHOT window
    // is over (14 days passed) and no shot has been logged today, so
    // it should be SHOT_DAY again.
    let db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 7, 9, 0));
    const sundayWeek3 = new Date(2026, 5, 21, 8, 0);
    expect(daysSinceLastShot(db.injections, sundayWeek3)).toBe(14);
    expect(topMode(db, sundayWeek3)).toBe('SHOT_DAY');
  });
});

// ────────────────────────────────────────────────────────────────────
// PHASE D: Dose ladder bump flow
// ────────────────────────────────────────────────────────────────────

describe('integration: dose ladder bump flow', () => {
  function bumpDose(db: ShotdayDb, label: string, mg: number, at: Date): ShotdayDb {
    return {
      ...db,
      profile: { ...db.profile, currentDoseMg: mg, currentDoseLabel: label },
      doseHistory: [
        ...db.doseHistory,
        { id: `dose-${at.getTime()}`, startedAt: at.toISOString(), label, mg },
      ],
    };
  }

  it('walks the Wegovy ladder over a 4-month escalation', () => {
    // Wegovy ladder has 5 rungs (0.25 → 0.5 → 1.0 → 1.7 → 2.4).
    // Ozempic is intentionally tested separately because its top dose
    // is 2.0 mg and it does NOT include the 1.7 / 2.4 rungs.
    let db = applyOnboarding(freshDb(), {
      drug: 'WEGOVY',
      currentDoseMg: 0.25,
      currentDoseLabel: '0.25 mg',
    });
    db = bumpDose(db, '0.25 mg', 0.25, new Date(2026, 5, 1));

    // Month 1 → bump to 0.5
    expect(daysUntilEligibleToBump(new Date(db.doseHistory[0]!.startedAt), new Date(2026, 5, 29))).toBe(0);
    db = bumpDose(db, '0.5 mg', 0.5, new Date(2026, 5, 29));

    // Month 2 → bump to 1.0
    db = bumpDose(db, '1.0 mg', 1.0, new Date(2026, 6, 27));

    // Month 3 → bump to 1.7 (Wegovy-only intermediate)
    db = bumpDose(db, '1.7 mg', 1.7, new Date(2026, 7, 24));

    // Month 4 → bump to 2.4 (top)
    db = bumpDose(db, '2.4 mg', 2.4, new Date(2026, 8, 21));

    expect(db.doseHistory).toHaveLength(5);
    expect(db.profile.currentDoseMg).toBe(2.4);
    expect(nextRung(db.profile.drug, 2.4)).toBeNull();
    // The labels of every history entry are preserved.
    expect(db.doseHistory.map((h) => h.label)).toEqual([
      '0.25 mg',
      '0.5 mg',
      '1.0 mg',
      '1.7 mg',
      '2.4 mg',
    ]);
  });

  it('walks the Ozempic ladder ending at 2.0 mg, NOT 2.4 mg', () => {
    let db = applyOnboarding(freshDb(), {
      drug: 'OZEMPIC',
      currentDoseMg: 0.25,
      currentDoseLabel: '0.25 mg',
    });
    db = bumpDose(db, '0.25 mg', 0.25, new Date(2026, 5, 1));
    db = bumpDose(db, '0.5 mg', 0.5, new Date(2026, 5, 29));
    db = bumpDose(db, '1.0 mg', 1.0, new Date(2026, 6, 27));
    // Ozempic skips 1.7 and tops at 2.0
    db = bumpDose(db, '2.0 mg', 2.0, new Date(2026, 7, 24));

    expect(db.profile.currentDoseMg).toBe(2.0);
    expect(nextRung(db.profile.drug, 2.0)).toBeNull();
    expect(nextRung(db.profile.drug, 1.0)).toEqual({ label: '2.0 mg', mg: 2.0 });
  });

  it('supports dropping back down a rung (doctor-prescribed reduction)', () => {
    let db = applyOnboarding(freshDb(), { currentDoseMg: 1.0, currentDoseLabel: '1.0 mg' });
    db = bumpDose(db, '1.0 mg', 1.0, new Date(2026, 5, 1));
    const drop = previousRung(db.profile.drug, db.profile.currentDoseMg);
    expect(drop?.label).toBe('0.5 mg');
    db = bumpDose(db, drop!.label, drop!.mg, new Date(2026, 5, 15));
    expect(db.profile.currentDoseMg).toBe(0.5);
    expect(db.doseHistory).toHaveLength(2);
  });

  it('eligibility resets after every bump', () => {
    let db = applyOnboarding(freshDb(), { currentDoseMg: 0.25, currentDoseLabel: '0.25 mg' });
    const start = new Date(2026, 5, 1);
    db = bumpDose(db, '0.25 mg', 0.25, start);

    // Day 28: eligible
    expect(
      daysUntilEligibleToBump(new Date(db.doseHistory[db.doseHistory.length - 1]!.startedAt), new Date(2026, 5, 29)),
    ).toBe(0);

    // After bumping, we restart the 28-day clock.
    const bumpDate = new Date(2026, 5, 29);
    db = bumpDose(db, '0.5 mg', 0.5, bumpDate);
    expect(daysUntilEligibleToBump(new Date(db.doseHistory[db.doseHistory.length - 1]!.startedAt), bumpDate)).toBe(28);
  });
});

// ────────────────────────────────────────────────────────────────────
// PHASE D: Refill flow
// ────────────────────────────────────────────────────────────────────

describe('integration: refill flow', () => {
  it('starts unconfigured, becomes stocked once set up, drops to URGENT, silences after request', () => {
    let db = applyOnboarding(freshDb(), { drug: 'OZEMPIC' });
    const today = new Date(2026, 5, 23, 12, 0);

    // 1. Unconfigured initial state
    let s = refillStatus(db.refill, db.injections, today);
    expect(s.unconfigured).toBe(true);

    // 2. User configures: 4 doses per pen, filled 6/1
    const refill: RefillSchedule = {
      dosesPerPen: defaultDosesPerPen(db.profile.drug),
      lastFilledAt: '2026-06-01T00:00:00Z',
      refillRequested: false,
    };
    db = { ...db, refill };
    s = refillStatus(db.refill, db.injections, today);
    expect(s.dosesRemaining).toBe(4);
    expect(s.alertLevel).toBe('NONE');

    // 3. Three weekly shots logged → URGENT (1 left, not yet requested)
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 8, 9, 0));
    db = logInjection(db, 'BELLY_UR', new Date(2026, 5, 15, 9, 0));
    db = logInjection(db, 'BELLY_LL', new Date(2026, 5, 22, 9, 0));
    s = refillStatus(db.refill, db.injections, today);
    expect(s.dosesRemaining).toBe(1);
    expect(s.alertLevel).toBe('URGENT');

    // 4. User taps "Refill requested" → downgrades to INFO
    db = { ...db, refill: { ...db.refill!, refillRequested: true } };
    s = refillStatus(db.refill, db.injections, today);
    expect(s.alertLevel).toBe('INFO');

    // 5. User picks up refill → reset count (new lastFilledAt + requested=false)
    db = {
      ...db,
      refill: {
        ...db.refill!,
        lastFilledAt: today.toISOString(),
        refillRequested: false,
      },
    };
    s = refillStatus(db.refill, db.injections, today);
    expect(s.dosesRemaining).toBe(4); // 0 injections logged AFTER new lastFilledAt
    expect(s.alertLevel).toBe('NONE');
  });

  it('Mounjaro (1 dose / vial) goes to EMPTY immediately after each shot', () => {
    let db = applyOnboarding(freshDb(), { drug: 'MOUNJARO' });
    db = {
      ...db,
      refill: {
        dosesPerPen: defaultDosesPerPen(db.profile.drug),
        lastFilledAt: '2026-06-01T00:00:00Z',
        refillRequested: false,
      },
    };
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 8, 9, 0));
    const s = refillStatus(db.refill, db.injections, new Date(2026, 5, 9));
    expect(s.dosesRemaining).toBe(0);
    expect(s.alertLevel).toBe('EMPTY');
  });

  it('disable-tracking removes the refill record cleanly', () => {
    let db = applyOnboarding(freshDb());
    db = {
      ...db,
      refill: {
        dosesPerPen: 4,
        lastFilledAt: '2026-06-01T00:00:00Z',
        refillRequested: false,
      },
    };
    expect(db.refill).not.toBeNull();
    db = { ...db, refill: null };
    expect(db.refill).toBeNull();
    expect(refillStatus(db.refill, db.injections, new Date()).unconfigured).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────────────
// PHASE D: Notification plan responds to state changes
// ────────────────────────────────────────────────────────────────────

describe('integration: notification plan reacts to state', () => {
  it('plans 2 weekly notifications immediately after onboarding', () => {
    const db = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    const plan = planNotifications(db, new Date(2026, 5, 1));
    expect(plan).toHaveLength(2);
    expect(plan.map((p) => p.category).sort()).toEqual(['SHOT_REMINDER', 'SIDE_EFFECT_PROMPT']);
  });

  it('adds a one-shot REFILL_NUDGE when doses drop to URGENT', () => {
    let db = applyOnboarding(freshDb(), { drug: 'OZEMPIC' });
    db = {
      ...db,
      refill: {
        dosesPerPen: 4,
        lastFilledAt: '2026-06-01T00:00:00Z',
        refillRequested: false,
      },
    };
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 8, 9, 0));
    db = logInjection(db, 'BELLY_UR', new Date(2026, 5, 15, 9, 0));
    db = logInjection(db, 'BELLY_LL', new Date(2026, 5, 22, 9, 0));
    const plan = planNotifications(db, new Date(2026, 5, 23, 14, 0));
    expect(plan.find((p) => p.category === 'REFILL_NUDGE')).toBeDefined();
  });

  it('drops the REFILL_NUDGE the moment user marks refill requested', () => {
    let db = applyOnboarding(freshDb(), { drug: 'OZEMPIC' });
    db = {
      ...db,
      refill: {
        dosesPerPen: 4,
        lastFilledAt: '2026-06-01T00:00:00Z',
        refillRequested: false,
      },
    };
    db = logInjection(db, 'BELLY_UL', new Date(2026, 5, 8, 9, 0));
    db = logInjection(db, 'BELLY_UR', new Date(2026, 5, 15, 9, 0));
    db = logInjection(db, 'BELLY_LL', new Date(2026, 5, 22, 9, 0));
    const before = planNotifications(db, new Date(2026, 5, 23, 14, 0));
    expect(before.find((p) => p.category === 'REFILL_NUDGE')).toBeDefined();

    db = { ...db, refill: { ...db.refill!, refillRequested: true } };
    const after = planNotifications(db, new Date(2026, 5, 23, 14, 0));
    expect(after.find((p) => p.category === 'REFILL_NUDGE')).toBeUndefined();
  });

  it('updates the shot-reminder weekday when shot day changes', () => {
    const sun = applyOnboarding(freshDb(), { shotDay: 'SUNDAY' });
    const wed = applyOnboarding(freshDb(), { shotDay: 'WEDNESDAY' });
    const planSun = planNotifications(sun, new Date(2026, 5, 1));
    const planWed = planNotifications(wed, new Date(2026, 5, 1));
    const shotSun = planSun.find((p) => p.category === 'SHOT_REMINDER');
    const shotWed = planWed.find((p) => p.category === 'SHOT_REMINDER');
    expect(shotSun?.weekday).toBe(1);
    expect(shotWed?.weekday).toBe(4);
  });

  it('persists a doseHistory + refill round-trip through storage', async () => {
    const store = createMemoryStore();
    const seedHistory: DoseHistoryEntry[] = [
      { id: 'd1', startedAt: '2026-06-01T00:00:00Z', label: '0.25 mg', mg: 0.25 },
      { id: 'd2', startedAt: '2026-06-29T00:00:00Z', label: '0.5 mg', mg: 0.5 },
    ];
    const seedRefill: RefillSchedule = {
      dosesPerPen: 4,
      lastFilledAt: '2026-06-01T00:00:00Z',
      refillRequested: true,
    };
    const db: ShotdayDb = {
      ...applyOnboarding(freshDb()),
      doseHistory: seedHistory,
      refill: seedRefill,
    };
    await saveDb(store, db);
    const reloaded = await loadDb(store);
    expect(reloaded.doseHistory).toEqual(seedHistory);
    expect(reloaded.refill).toEqual(seedRefill);
  });
});

// ────────────────────────────────────────────────────────────────────
// PHASE E: Trial + subscription gating
// ────────────────────────────────────────────────────────────────────

describe('integration: subscription lifecycle', () => {
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  it('NEW_USER → TRIAL the moment onboarding completes', () => {
    let db = freshDb();
    expect(computeEntitlement(db.profile, new Date())).toBe('NEW_USER');

    // Simulating the NotificationPermissionScreen `completeOnboarding`.
    const now = new Date(2026, 5, 1, 9, 0);
    db = {
      ...db,
      profile: {
        ...db.profile,
        onboardingComplete: true,
        trialStartedAt: now.toISOString(),
      },
    };
    expect(computeEntitlement(db.profile, now)).toBe('TRIAL');
    expect(trialDaysRemaining(db.profile, now)).toBe(TRIAL_DAYS);
  });

  it('does not reset trialStartedAt if already set (re-running onboarding)', () => {
    const original = new Date(2026, 5, 1).toISOString();
    let db = applyOnboarding(freshDb(), {
      trialStartedAt: original,
    });
    // User goes back through onboarding flow; the screen guards with `?? new Date()`.
    db = {
      ...db,
      profile: {
        ...db.profile,
        trialStartedAt: db.profile.trialStartedAt ?? new Date().toISOString(),
      },
    };
    expect(db.profile.trialStartedAt).toBe(original);
  });

  it('shows the trial-ending banner only inside the warning window', () => {
    const start = new Date(2026, 5, 1);
    const db = applyOnboarding(freshDb(), { trialStartedAt: start.toISOString() });

    // Day 0 — no banner
    expect(shouldShowTrialBanner(db.profile, start)).toBe(false);
    // Day 11 — 3 days left → banner
    expect(
      shouldShowTrialBanner(db.profile, new Date(start.getTime() + 11 * ONE_DAY_MS)),
    ).toBe(true);
    // Day 14 — expired → no banner (paywall takes over)
    expect(
      shouldShowTrialBanner(db.profile, new Date(start.getTime() + 14 * ONE_DAY_MS)),
    ).toBe(false);
  });

  it('TRIAL → EXPIRED at exactly day 14, blocking Pro extras (not core logging)', () => {
    const start = new Date(2026, 5, 1);
    const db = applyOnboarding(freshDb(), { trialStartedAt: start.toISOString() });

    const day13 = new Date(start.getTime() + 13 * ONE_DAY_MS);
    expect(computeEntitlement(db.profile, day13)).toBe('TRIAL');

    const day14 = new Date(start.getTime() + 14 * ONE_DAY_MS);
    expect(computeEntitlement(db.profile, day14)).toBe('EXPIRED');
  });

  it('successful purchase moves EXPIRED → PRO via proUntil', () => {
    const start = new Date(2026, 5, 1);
    let db = applyOnboarding(freshDb(), { trialStartedAt: start.toISOString() });

    const day20 = new Date(start.getTime() + 20 * ONE_DAY_MS);
    expect(computeEntitlement(db.profile, day20)).toBe('EXPIRED');

    // Simulate a successful App Store purchase that grants 1 month.
    const proUntil = new Date(day20.getTime() + 30 * ONE_DAY_MS).toISOString();
    db = { ...db, profile: { ...db.profile, proUntil } };
    expect(computeEntitlement(db.profile, day20)).toBe('PRO');

    // 60 days later subscription has lapsed — back to EXPIRED.
    const day80 = new Date(start.getTime() + 80 * ONE_DAY_MS);
    expect(computeEntitlement(db.profile, day80)).toBe('EXPIRED');
  });

  it('dev override grants PRO regardless of trial state', () => {
    let db = freshDb(); // no trial, no purchase, no onboarding
    expect(computeEntitlement(db.profile, new Date())).toBe('NEW_USER');

    db = { ...db, profile: { ...db.profile, devProOverride: true } };
    expect(computeEntitlement(db.profile, new Date())).toBe('PRO');

    // Even when the trial has long expired underneath:
    const ancientStart = new Date(2026, 0, 1);
    db = {
      ...db,
      profile: {
        ...db.profile,
        trialStartedAt: ancientStart.toISOString(),
      },
    };
    expect(computeEntitlement(db.profile, new Date(2026, 6, 1))).toBe('PRO');
  });

  it('reset wipes trialStartedAt so the next onboarding starts a fresh trial', () => {
    const start = new Date(2026, 5, 1);
    let db = applyOnboarding(freshDb(), { trialStartedAt: start.toISOString() });
    expect(db.profile.trialStartedAt).toBe(start.toISOString());

    // Simulating Settings → Reset all data.
    db = freshDb();
    expect(db.profile.trialStartedAt).toBeNull();
    expect(computeEntitlement(db.profile, new Date())).toBe('NEW_USER');

    // New onboarding starts a brand-new trial clock.
    const restart = new Date(2026, 7, 15);
    db = {
      ...db,
      profile: {
        ...db.profile,
        onboardingComplete: true,
        trialStartedAt: restart.toISOString(),
      },
    };
    expect(computeEntitlement(db.profile, restart)).toBe('TRIAL');
  });

  it('PRO subscription overrides EXPIRED trial without losing trial history', () => {
    const start = new Date(2026, 5, 1);
    let db = applyOnboarding(freshDb(), { trialStartedAt: start.toISOString() });
    const day40 = new Date(start.getTime() + 40 * ONE_DAY_MS);
    expect(computeEntitlement(db.profile, day40)).toBe('EXPIRED');

    // User subscribes — proUntil set, trialStartedAt preserved.
    db = {
      ...db,
      profile: {
        ...db.profile,
        proUntil: new Date(day40.getTime() + 365 * ONE_DAY_MS).toISOString(),
      },
    };
    expect(db.profile.trialStartedAt).toBe(start.toISOString());
    expect(computeEntitlement(db.profile, day40)).toBe('PRO');
  });

  it('persists trialStartedAt + proUntil round-trip through storage', async () => {
    const store = createMemoryStore();
    const start = new Date(2026, 5, 1).toISOString();
    const proUntil = new Date(2027, 5, 1).toISOString();
    const db: ShotdayDb = {
      ...applyOnboarding(freshDb()),
      profile: {
        ...applyOnboarding(freshDb()).profile,
        trialStartedAt: start,
        proUntil,
        devProOverride: false,
      },
    };
    await saveDb(store, db);
    const reloaded = await loadDb(store);
    expect(reloaded.profile.trialStartedAt).toBe(start);
    expect(reloaded.profile.proUntil).toBe(proUntil);
    expect(reloaded.profile.devProOverride).toBe(false);
  });
});

describe('integration: smart alerts', () => {
  it('guides missing data, then clears alerts as the user completes the cycle', () => {
    const now = new Date('2026-06-19T18:00:00');
    let db = applyOnboarding(freshDb(), {
      shotDay: 'FRIDAY',
      currentDoseMg: 0.5,
      currentDoseLabel: '0.5 mg',
    });

    let alerts = buildSmartAlerts(db, now);
    expect(alerts.map((alert) => alert.title)).toEqual(
      expect.arrayContaining([
        "Log this week's shot",
        "Add this week's weight",
        'Log protein today',
        'Set refill tracking',
        'Doctor report data incomplete',
      ]),
    );

    db = logInjection(db, 'BELLY_UL', now);
    db = {
      ...db,
      weightEntries: [
        { id: 'w1', loggedAt: '2026-06-12T09:00:00', weight: 180, unit: 'LB' },
        { id: 'w2', loggedAt: '2026-06-19T09:00:00', weight: 178, unit: 'LB' },
      ],
      foods: [
        { id: 'food', loggedAt: '2026-06-19T12:00:00', name: 'Shake', proteinGrams: 30, preset: true },
      ],
      refill: { dosesPerPen: 4, lastFilledAt: '2026-06-10T00:00:00', refillRequested: false },
      refillHistory: [
        {
          id: 'refill',
          type: 'SETUP',
          loggedAt: '2026-06-10T09:00:00',
          dosesPerPen: 4,
          lastFilledAt: '2026-06-10T00:00:00',
        },
      ],
      sideEffects: [
        buildPostShotEntry({
          metrics: defaultMetrics(),
          chips: [],
          customSymptoms: [],
          injections: db.injections,
          now: new Date('2026-06-20T12:00:00'),
        })!,
      ],
    };

    alerts = buildSmartAlerts(db, new Date('2026-06-20T16:00:00'));
    expect(alerts.map((alert) => alert.title)).not.toEqual(
      expect.arrayContaining([
        "Log this week's shot",
        "Add this week's weight",
        'Log protein today',
        'Set refill tracking',
        'Doctor report data incomplete',
      ]),
    );
    expect(alerts.map((alert) => alert.title)).toContain('Doctor report ready');
  });

  it('persists read state for the current alert set', async () => {
    const now = new Date('2026-06-19T16:00:00');
    const store = createMemoryStore();
    let db = applyOnboarding(freshDb(), { shotDay: 'FRIDAY' });
    const alerts = buildSmartAlerts(db, now);

    db = {
      ...db,
      smartAlerts: markSmartAlertsSeen(db.smartAlerts, alerts, now),
    };
    await saveDb(store, db);

    const reloaded = await loadDb(store);
    const reread = buildSmartAlerts(reloaded, now);
    expect(unreadSmartAlertCount(reread)).toBe(0);
  });
});

describe('User Journey: Active GLP-1 Levels, Half-Life Curve & Titration Simulator', () => {
  it('tracks multi-dose accumulation over a 4-week titration ladder', async () => {
    const store = createMemoryStore();
    let db = applyOnboarding(freshDb(), {
      drug: 'ZEPBOUND',
      currentDoseMg: 2.5,
      currentDoseLabel: '2.5 mg',
      shotDay: 'SUNDAY',
    });

    // Week 1 Shot
    const week1Date = new Date('2026-08-02T09:00:00Z');
    db = logInjection(db, 'BELLY_UL', week1Date);

    // Check active level at Week 1 Day 2 (Peak)
    const week1Peak = summarizeActiveLevel(db.injections, db.profile.drug, new Date('2026-08-03T12:00:00Z'));
    expect(week1Peak.phase).toBe('PEAK_CONCENTRATION');
    expect(week1Peak.currentActiveMg).toBeGreaterThan(1.5);

    // Week 2 Shot
    const week2Date = new Date('2026-08-09T09:00:00Z');
    db = logInjection(db, 'BELLY_UR', week2Date);

    // Week 3 Shot
    const week3Date = new Date('2026-08-16T09:00:00Z');
    db = logInjection(db, 'THIGH_L', week3Date);

    // Week 4 Shot (Escalation to 5.0mg)
    const week4Date = new Date('2026-08-23T09:00:00Z');
    db = {
      ...db,
      profile: { ...db.profile, currentDoseMg: 5.0, currentDoseLabel: '5.0 mg' },
      doseHistory: [
        ...db.doseHistory,
        { id: 'd2', startedAt: week4Date.toISOString(), label: '5.0 mg', mg: 5.0 },
      ],
      injections: [
        ...db.injections,
        { id: `inj-4`, takenAt: week4Date.toISOString(), zone: 'THIGH_R', doseMg: 5.0 },
      ],
    };

    // Save and reload from storage
    await saveDb(store, db);
    const reloaded = await loadDb(store);

    // Check active level at Week 4 Day 2
    const week4Now = new Date('2026-08-24T12:00:00Z');
    const week4Summary = summarizeActiveLevel(reloaded.injections, reloaded.profile.drug, week4Now);

    expect(week4Summary.phase).toBe('PEAK_CONCENTRATION');
    // Multi-shot accumulation + 5.0mg should result in significantly higher level than initial 2.5mg shot
    expect(week4Summary.currentActiveMg).toBeGreaterThan(4.0);

    // Verify curve generation over 30 days
    const curve = generateMedicationCurve(
      reloaded.injections,
      reloaded.profile.drug,
      new Date('2026-08-01T00:00:00Z'),
      new Date('2026-08-30T00:00:00Z'),
      6,
    );
    expect(curve.length).toBeGreaterThan(50);
    expect(curve.every((p) => typeof p.activeMg === 'number')).toBe(true);

    // Test titration simulation for stepping up to 7.5mg
    const sim = simulateTitration(reloaded.injections, 'ZEPBOUND', 5.0, 7.5, 4, week4Now);
    expect(sim.steadyStateTitrationMg).toBeGreaterThan(sim.steadyStateCurrentMg);
    expect(sim.titrationCurve.length).toBeGreaterThan(0);
  });

  it('Scenario 17: User logs water throughout the day, monitors progress toward target, and persists across sessions', async () => {
    const store = createMemoryStore();
    let db = applyOnboarding(freshDb(), { weight: 180, weightUnit: 'LB' });

    // Target for 180 lb should be 90 oz (0.5 oz / lb)
    const targetOz = waterTargetOz(db.profile.weight, db.profile.weightUnit);
    expect(targetOz).toBe(90);

    const morning = new Date('2026-08-28T08:30:00Z');
    const afternoon = new Date('2026-08-28T13:00:00Z');
    const evening = new Date('2026-08-28T19:30:00Z');

    // 1. Morning glass (8 oz)
    const glassPreset = WATER_PRESETS.find((p) => p.id === 'glass')!;
    const entry1 = buildWaterEntry(glassPreset.amountOz, `${glassPreset.name} (8 oz)`, morning);
    db = { ...db, waterEntries: [entry1, ...(db.waterEntries ?? [])] };

    // 2. Afternoon bottle (16 oz) + custom electrolyte tumbler (24 oz)
    const entry2 = buildWaterEntry(16, 'Bottle (16 oz)', afternoon);
    const entry3 = buildWaterEntry(24, 'Electrolyte drink', afternoon);
    db = { ...db, waterEntries: [entry3, entry2, ...(db.waterEntries ?? [])] };

    // 3. Evening flask (32 oz)
    const entry4 = buildWaterEntry(32, 'Flask (32 oz)', evening);
    db = { ...db, waterEntries: [entry4, ...(db.waterEntries ?? [])] };

    // Save and reload
    await saveDb(store, db);
    const loaded = await loadDb(store);

    expect(loaded.waterEntries).toHaveLength(4);

    // Calculate daily total: 8 + 16 + 24 + 32 = 80 oz
    const todayTotal = totalWaterForDay(loaded.waterEntries, new Date('2026-08-28T12:00:00Z'));
    expect(todayTotal.oz).toBe(80);
    expect(todayTotal.ml).toBeGreaterThan(2000);

    // Progress towards 90 oz target
    const progress = waterProgress(todayTotal.oz, targetOz);
    expect(progress).toBeCloseTo(80 / 90, 2);

    // Remove one entry (e.g. user logged mistake)
    const updatedEntries = loaded.waterEntries.filter((w) => w.id !== entry1.id);
    db = { ...loaded, waterEntries: updatedEntries };
    await saveDb(store, db);

    const reloaded2 = await loadDb(store);
    expect(reloaded2.waterEntries).toHaveLength(3);
    const finalTotal = totalWaterForDay(reloaded2.waterEntries, new Date('2026-08-28T12:00:00Z'));
    expect(finalTotal.oz).toBe(72);
  });

  it('scenario 18: full 7-day cycle concierge transitions from shot day ritual to peak, steady, and appetite trough', async () => {
    let db = applyOnboarding(freshDb(), {
      drug: 'OZEMPIC',
      shotDay: 'SUNDAY',
      currentDoseMg: 0.5,
      currentDoseLabel: '0.5 mg',
    });

    // 0. Before any shots
    let concierge = buildCycleConcierge(db, new Date('2026-08-23T08:00:00Z'));
    expect(concierge.phase).toBe('NO_SHOTS_YET');

    // 1. Log an earlier shot so we are in regular active cycle
    db = logInjection(db, 'BELLY_UL', new Date('2026-08-16T09:00:00Z'));

    // 2. Sunday morning (Shot Day - Pending)
    const sundayMorning = new Date('2026-08-23T08:30:00Z');
    concierge = buildCycleConcierge(db, sundayMorning);
    expect(concierge.phase).toBe('SHOT_DAY_PENDING');
    expect(concierge.ritualSteps).toHaveLength(3);

    // 3. User logs Sunday shot
    db = logInjection(db, 'BELLY_UR', new Date('2026-08-23T09:00:00Z'));
    concierge = buildCycleConcierge(db, new Date('2026-08-23T11:00:00Z'));
    expect(concierge.phase).toBe('SHOT_DAY_COMPLETED');

    // 4. Monday (Day 1 - Peak Concentration)
    concierge = buildCycleConcierge(db, new Date('2026-08-24T12:00:00Z'));
    expect(concierge.phase).toBe('PEAK_WINDOW');
    expect(concierge.primaryAction.type).toBe('SYMPTOMS');

    // 5. Wednesday (Day 3 - Steady State)
    concierge = buildCycleConcierge(db, new Date('2026-08-26T12:00:00Z'));
    expect(concierge.phase).toBe('STEADY_STATE');
    expect(concierge.primaryAction.type).toBe('FOOD');

    // 6. Friday (Day 5 - Appetite Trough)
    concierge = buildCycleConcierge(db, new Date('2026-08-28T12:00:00Z'));
    expect(concierge.phase).toBe('TROUGH_APPETITE');
    expect(concierge.insight).toContain('food noise is 100% normal');
  });

  it('scenario 19: 1-tap feeling great fast-log and compounded syringe unit doses', async () => {
    let db = applyOnboarding(freshDb(), {
      drug: 'OTHER',
      customDrugName: 'Compounded Semaglutide',
      currentDoseMg: 0.25,
      currentDoseLabel: '25 units',
    });

    // 1. Log shot with compounded label
    const shotTime = new Date('2026-08-23T09:00:00Z');
    db = logInjection(db, 'BELLY_UL', shotTime);
    expect(db.injections[0]?.doseMg).toBe(0.25);

    // 2. User moves to 35 units (0.35 mg)
    db = {
      ...db,
      profile: { ...db.profile, currentDoseMg: 0.35, currentDoseLabel: '35 units' },
      doseHistory: [
        ...db.doseHistory,
        { id: 'dose-compounded', startedAt: new Date().toISOString(), label: '35 units', mg: 0.35 },
      ],
    };
    expect(db.profile.currentDoseLabel).toBe('35 units');

    // 3. User feels great on Day 4 and fast-logs all zero symptoms
    const day4 = new Date('2026-08-27T12:00:00Z');
    const zeroEntry = buildPostShotEntry({
      metrics: defaultMetrics(),
      chips: [],
      customSymptoms: [],
      injections: db.injections,
      now: day4,
    });
    expect(zeroEntry).not.toBeNull();
    expect(zeroEntry?.metrics.NAUSEA).toBe(1);
    expect(zeroEntry?.metrics.FATIGUE).toBe(1);
    expect(zeroEntry?.chips).toEqual([]);
    db = { ...db, sideEffects: [zeroEntry!, ...db.sideEffects] };
    expect(db.sideEffects).toHaveLength(1);
  });

  it('scenario 20: 3-shot free limit enforcement and subscription entitlement override', async () => {
    let db = applyOnboarding(freshDb(), {
      trialStartedAt: new Date('2025-01-01T00:00:00Z').toISOString(), // expired trial
    });
    const now = new Date('2026-08-30T12:00:00Z');
    const ent = computeEntitlement(db.profile, now);
    expect(ent).toBe('EXPIRED');

    // Free user logs 1st shot
    db = logInjection(db, 'BELLY_UL', new Date('2026-08-09T09:00:00Z'));
    expect(db.injections).toHaveLength(1);
    expect(isFreeShotLimitReached(db.injections.length, false)).toBe(false);

    // Free user logs 2nd shot
    db = logInjection(db, 'BELLY_UR', new Date('2026-08-16T09:00:00Z'));
    expect(db.injections).toHaveLength(2);
    expect(isFreeShotLimitReached(db.injections.length, false)).toBe(false);

    // Free user logs 3rd shot (reaches max free limit)
    db = logInjection(db, 'BELLY_LL', new Date('2026-08-23T09:00:00Z'));
    expect(db.injections).toHaveLength(3);
    expect(isFreeShotLimitReached(db.injections.length, false, db.profile.lifetimeInjectionsCount)).toBe(true);

    // Anti-loophole regression: user deletes an old injection from history to bypass limit
    const dbWithDeletedShot: ShotdayDb = {
      ...db,
      injections: db.injections.slice(0, 2), // length drops to 2
    };
    expect(dbWithDeletedShot.injections).toHaveLength(2);
    // Lifetime count stays 3, so limit is STILL reached (loophole blocked!)
    expect(
      isFreeShotLimitReached(
        dbWithDeletedShot.injections.length,
        false,
        dbWithDeletedShot.profile.lifetimeInjectionsCount,
      ),
    ).toBe(true);

    // Attempting to check limit before 4th shot confirms limit is reached
    const block4thShot = isFreeShotLimitReached(db.injections.length, false, db.profile.lifetimeInjectionsCount);
    expect(block4thShot).toBe(true);

    // User purchases Pro subscription (proUntil set in future)
    db = {
      ...db,
      profile: {
        ...db.profile,
        proUntil: new Date('2027-08-30T12:00:00Z').toISOString(),
      },
    };
    const proEnt = computeEntitlement(db.profile, now);
    expect(proEnt).toBe('PRO');

    // Pro user is unblocked to log 4th shot and beyond
    expect(isFreeShotLimitReached(db.injections.length, true, db.profile.lifetimeInjectionsCount)).toBe(false);
    db = logInjection(db, 'BELLY_LR', new Date('2026-08-30T09:00:00Z'));
    expect(db.injections).toHaveLength(4);
  });
});


