import { DATA_EXPORT_DISCLAIMER } from '../copy/disclaimers';
import type { ShotdayDb } from '../types/domain';
import { EMPTY_DB } from '../types/domain';
import { buildCsv, buildJson, parseJsonExport } from './export';
import { buildDataExportHtml } from './exportPdf';

/** Rich fixture covering every export table / PDF section. */
function richDb(): ShotdayDb {
  return {
    ...EMPTY_DB,
    profile: {
      ...EMPTY_DB.profile,
      onboardingComplete: true,
      drug: 'OZEMPIC',
      currentDoseMg: 0.5,
      currentDoseLabel: '0.5 mg',
      shotDay: 'SUNDAY',
      weight: 210,
      weightUnit: 'LB',
      dailyCalorieGoalKcal: 1800,
    },
    injections: [
      {
        id: 'inj-1',
        takenAt: '2026-12-01T10:00:00.000Z',
        zone: 'BELLY_UL',
        doseMg: 0.5,
        zoneNote: 'left side',
      },
    ],
    sideEffects: [
      {
        id: 'se-1',
        loggedAt: '2026-12-02T20:00:00.000Z',
        dayAfterShot: 1,
        doseMg: 0.5,
        metrics: {
          NAUSEA: 2,
          FATIGUE: 3,
          CONSTIPATION: 1,
          APPETITE_SUPPRESSION: 4,
          MOOD: 2,
          ANXIETY: 1,
        },
        chips: ['HEADACHE'],
        customSymptoms: ['dizzy'],
      },
    ],
    foods: [
      {
        id: 'food-1',
        loggedAt: '2026-12-03T12:30:00.000Z',
        name: 'Salmon bowl',
        proteinGrams: 42,
        preset: false,
        calories: 540,
        carbsGrams: 38,
        fatGrams: 16,
        fiberGrams: 5,
        source: 'SNAP',
      },
    ],
    waterEntries: [
      {
        id: 'wat-1',
        loggedAt: '2026-12-03T09:00:00.000Z',
        amountOz: 16,
        label: 'Bottle',
      },
    ],
    weightEntries: [
      {
        id: 'w-1',
        loggedAt: '2026-12-01T08:00:00.000Z',
        weight: 210,
        unit: 'LB',
        note: 'morning',
      },
    ],
    doseHistory: [
      {
        id: 'dh-1',
        startedAt: '2026-11-01T00:00:00.000Z',
        label: '0.25 mg',
        mg: 0.25,
      },
    ],
    refillHistory: [
      {
        id: 'rf-1',
        type: 'PICKED_UP',
        loggedAt: '2026-11-28T15:00:00.000Z',
        dosesPerPen: 4,
        note: 'pharmacy',
      },
    ],
  };
}

describe('export formats with rich data', () => {
  const db = richDb();

  it('CSV includes every section with fixture values', () => {
    const csv = buildCsv(db);
    expect(csv).toContain(DATA_EXPORT_DISCLAIMER);
    expect(csv).toContain('## Injections');
    expect(csv).toContain('inj-1');
    expect(csv).toContain('BELLY_UL');
    expect(csv).toContain('## Side-effect check-ins');
    expect(csv).toContain('se-1');
    expect(csv).toContain(',2,3,1,4,2,1,');
    expect(csv).toContain('## Food / protein log');
    expect(csv).toContain('Salmon bowl,42,540,38,16,5,SNAP');
    expect(csv).toContain('## Water / hydration log');
    expect(csv).toContain('16,Bottle,wat-1');
    expect(csv).toContain('## Weight history');
    expect(csv).toContain('210,LB,morning,w-1');
    expect(csv).toContain('## Dose history');
    expect(csv).toContain('0.25 mg,0.25,dh-1');
    expect(csv).toContain('## Refill history');
    expect(csv).toContain('PICKED_UP,4');
  });

  it('JSON round-trips all event tables and strips nothing essential', () => {
    const raw = buildJson(db);
    const envelope = JSON.parse(raw) as { disclaimer: string; format: string };
    expect(envelope.format).toBe('shotday-data-export');
    expect(envelope.disclaimer).toBe(DATA_EXPORT_DISCLAIMER);
    const parsed = parseJsonExport(raw);
    expect(parsed.profile.drug).toBe('OZEMPIC');
    expect(parsed.profile.dailyCalorieGoalKcal).toBe(1800);
    expect(parsed.injections).toHaveLength(1);
    expect(parsed.sideEffects[0]?.metrics.ANXIETY).toBe(1);
    expect(parsed.foods[0]?.source).toBe('SNAP');
    expect(parsed.waterEntries[0]?.amountOz).toBe(16);
    expect(parsed.weightEntries[0]?.weight).toBe(210);
    expect(parsed.doseHistory[0]?.mg).toBe(0.25);
    expect(parsed.refillHistory[0]?.type).toBe('PICKED_UP');
    expect(parsed.schemaVersion).toBe(db.schemaVersion);
  });

  it('PDF HTML includes every readable section with fixture values', () => {
    const html = buildDataExportHtml(db, new Date('2026-12-06T17:00:00'));
    expect(html).toContain(DATA_EXPORT_DISCLAIMER);
    expect(html).toContain('Ozempic');
    expect(html).toContain('0.5 mg');
    expect(html).toContain('BELLY_UL');
    expect(html).toContain('Salmon bowl');
    expect(html).toContain('540 kcal');
    expect(html).toContain('16 oz');
    expect(html).toContain('210 lb');
    expect(html).toContain('Dose history');
    expect(html).toContain('0.25 mg');
    expect(html).toContain('PICKED_UP');
    expect(html).toContain('peak 4/5');
  });
});
