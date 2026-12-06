import { DATA_EXPORT_DISCLAIMER } from '../copy/disclaimers';
import type { ShotdayDb } from '../types/domain';
import { EMPTY_DB } from '../types/domain';
import { buildCsv, buildJson, parseJsonExport } from './export';

function db(over: Partial<ShotdayDb> = {}): ShotdayDb {
  return JSON.parse(JSON.stringify({ ...EMPTY_DB, ...over })) as ShotdayDb;
}

describe('buildCsv', () => {
  it('emits a header banner and section headings even when empty', () => {
    const csv = buildCsv(db());
    expect(csv).toContain('# Shotday data export');
    expect(csv).toContain(`# ${DATA_EXPORT_DISCLAIMER}`);
    expect(csv).toContain('## Injections');
    expect(csv).toContain('## Side-effect check-ins');
    expect(csv).toContain('## Food / protein log');
    expect(csv).toContain('## Water / hydration log');
    expect(csv).toContain('## Weight history');
    expect(csv).toContain('## Dose history');
    expect(csv).toContain('## Refill history');
  });

  it('orders injections oldest-first within the section', () => {
    const csv = buildCsv(
      db({
        injections: [
          { id: 'b', takenAt: '2026-06-15T09:00:00Z', zone: 'BELLY_UL', doseMg: 0.5 },
          { id: 'a', takenAt: '2026-06-08T09:00:00Z', zone: 'THIGH_L', doseMg: 0.5 },
        ],
      }),
    );
    const aIdx = csv.indexOf(',a\n');
    const bIdx = csv.indexOf(',b');
    expect(aIdx).toBeLessThan(bIdx);
    expect(aIdx).toBeGreaterThan(-1);
    expect(bIdx).toBeGreaterThan(-1);
  });

  it('escapes commas, newlines and quotes in custom fields', () => {
    const csv = buildCsv(
      db({
        sideEffects: [
          {
            id: 'se1',
            loggedAt: '2026-06-08T20:00:00Z',
            dayAfterShot: 1,
            metrics: { NAUSEA: 1, FATIGUE: 1, CONSTIPATION: 1, APPETITE_SUPPRESSION: 1, MOOD: 1, ANXIETY: 1 },
            chips: ['HEADACHE'],
            customSymptoms: ['cold sweats, mid-night', 'felt "off"'],
            doseMg: 0.5,
          },
        ],
      }),
    );
    expect(csv).toContain('"cold sweats, mid-night|felt ""off"""');
  });

  it('exports the full MOOD + ANXIETY metric columns', () => {
    const csv = buildCsv(
      db({
        sideEffects: [
          {
            id: 'se1',
            loggedAt: '2026-06-08T20:00:00Z',
            dayAfterShot: 2,
            metrics: { NAUSEA: 1, FATIGUE: 2, CONSTIPATION: 1, APPETITE_SUPPRESSION: 3, MOOD: 4, ANXIETY: 5 },
            chips: [],
            customSymptoms: [],
            doseMg: 1,
          },
        ],
      }),
    );
    expect(csv).toMatch(/mood,anxiety/);
    expect(csv).toContain(',1,2,1,3,4,5,');
  });

  it('exports weight and refill history sections', () => {
    const csv = buildCsv(
      db({
        weightEntries: [
          {
            id: 'w1',
            loggedAt: '2026-06-01T08:00:00',
            weight: 210,
            unit: 'LB',
            note: 'doctor office',
          },
        ],
        refillHistory: [
          {
            id: 'r1',
            type: 'PICKED_UP',
            loggedAt: '2026-06-02T10:00:00',
            dosesPerPen: 4,
            lastFilledAt: '2026-06-02T10:00:00',
          },
        ],
      }),
    );
    expect(csv).toContain('2026-06-01,08:00,210,LB,doctor office,w1');
    expect(csv).toContain('2026-06-02,10:00,PICKED_UP,4,2026-06-02T10:00:00,,r1');
  });

  it('exports water log in CSV format', () => {
    const csv = buildCsv(
      db({
        waterEntries: [
          {
            id: 'wat-1',
            loggedAt: '2026-06-01T10:30:00',
            amountOz: 16,
            label: 'Bottle',
          },
        ],
      }),
    );
    expect(csv).toContain('2026-06-01,10:30,16,Bottle,wat-1');
  });

  it('exports SNAP food macros and source columns', () => {
    const csv = buildCsv(
      db({
        foods: [
          {
            id: 'snap-1',
            loggedAt: '2026-06-01T12:00:00',
            name: 'Salmon bowl',
            proteinGrams: 40,
            preset: false,
            calories: 520,
            carbsGrams: 35,
            fatGrams: 18,
            fiberGrams: 6,
            source: 'SNAP',
            snapMeta: { analyzedAt: '2026-06-01T12:00:00.000Z', hadPhoto: true },
          },
        ],
      }),
    );
    expect(csv).toMatch(/calories,carbs_g,fat_g,fiber_g,source,preset,id/);
    expect(csv).toContain('Salmon bowl,40,520,35,18,6,SNAP,false,snap-1');
  });
});

describe('buildJson', () => {
  it('produces an envelope with disclaimer and round-trippable data', () => {
    const json = buildJson(db(), new Date('2026-12-06T17:00:00.000Z'));
    const envelope = JSON.parse(json) as {
      format: string;
      disclaimer: string;
      exportedAt: string;
      data: ShotdayDb;
    };
    expect(envelope.format).toBe('shotday-data-export');
    expect(envelope.disclaimer).toBe(DATA_EXPORT_DISCLAIMER);
    expect(envelope.exportedAt).toBe('2026-12-06T17:00:00.000Z');
    expect(envelope.data.injections).toEqual([]);
    expect(envelope.data.sideEffects).toEqual([]);
    expect(parseJsonExport(json).injections).toEqual([]);
  });

  it('strips devProOverride from the exported profile', () => {
    const json = buildJson(
      db({
        profile: { ...EMPTY_DB.profile, devProOverride: true },
      }),
    );
    const parsed = parseJsonExport(json);
    expect(parsed.profile).not.toHaveProperty('devProOverride');
  });

  it('preserves event arrays', () => {
    const json = buildJson(
      db({
        injections: [
          { id: 'a', takenAt: '2026-06-08T09:00:00Z', zone: 'BELLY_UL', doseMg: 0.5 },
        ],
      }),
    );
    const parsed = parseJsonExport(json);
    expect(parsed.injections).toHaveLength(1);
    expect(parsed.injections[0]?.id).toBe('a');
    expect(parsed.weightEntries).toEqual([]);
    expect(parsed.refillHistory).toEqual([]);
  });

  it('preserves populated weight and refill history in the full backup', () => {
    const json = buildJson(
      db({
        weightEntries: [
          {
            id: 'w1',
            loggedAt: '2026-06-01T08:00:00',
            weight: 210,
            unit: 'LB',
            note: 'morning scale',
          },
        ],
        refillHistory: [
          {
            id: 'r1',
            type: 'PICKED_UP',
            loggedAt: '2026-06-02T10:00:00',
            dosesPerPen: 4,
            lastFilledAt: '2026-06-02T00:00:00',
            note: 'pharmacy pickup',
          },
        ],
      }),
    );
    const parsed = parseJsonExport(json);
    expect(parsed.weightEntries).toEqual([
      {
        id: 'w1',
        loggedAt: '2026-06-01T08:00:00',
        weight: 210,
        unit: 'LB',
        note: 'morning scale',
      },
    ]);
    expect(parsed.refillHistory).toEqual([
      {
        id: 'r1',
        type: 'PICKED_UP',
        loggedAt: '2026-06-02T10:00:00',
        dosesPerPen: 4,
        lastFilledAt: '2026-06-02T00:00:00',
        note: 'pharmacy pickup',
      },
    ]);
  });

  it('parseJsonExport still accepts legacy bare ShotdayDb JSON', () => {
    const legacy = JSON.stringify(db({ injections: [] }));
    expect(parseJsonExport(legacy).schemaVersion).toBe(EMPTY_DB.schemaVersion);
  });
});
