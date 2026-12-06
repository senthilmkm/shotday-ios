import { EMPTY_DB } from '../types/domain';
import { defaultMetrics } from './sideEffects';
import { doctorReportLooksThin, trackingGapsForDoctorReport } from './trackingReadiness';

describe('trackingGapsForDoctorReport', () => {
  it('lists dose, weight, shot, and symptoms for an empty profile', () => {
    const gaps = trackingGapsForDoctorReport(EMPTY_DB);
    expect(gaps.map((g) => g.id)).toEqual(['DOSE', 'WEIGHT', 'SHOT', 'SYMPTOMS']);
    expect(doctorReportLooksThin(EMPTY_DB)).toBe(true);
  });

  it('asks for a second weight when only one log exists', () => {
    const db = {
      ...EMPTY_DB,
      profile: {
        ...EMPTY_DB.profile,
        currentDoseMg: 0.5,
        currentDoseLabel: '0.5 mg',
        weight: 200,
        weightUnit: 'LB' as const,
      },
      weightEntries: [
        {
          id: 'w1',
          loggedAt: new Date().toISOString(),
          weight: 200,
          unit: 'LB' as const,
        },
      ],
      injections: [
        {
          id: 'i1',
          takenAt: new Date().toISOString(),
          zone: 'BELLY_UL' as const,
          doseMg: 0.5,
        },
      ],
      sideEffects: [
        {
          id: 's1',
          loggedAt: new Date().toISOString(),
          doseMg: 0.5,
          dayAfterShot: 1,
          metrics: defaultMetrics(),
          chips: [],
          customSymptoms: [],
        },
      ],
    };
    const gaps = trackingGapsForDoctorReport(db);
    expect(gaps.map((g) => g.id)).toEqual(['WEIGHT_TREND']);
  });

  it('returns no gaps when basics are filled', () => {
    const nowIso = new Date().toISOString();
    const db = {
      ...EMPTY_DB,
      profile: {
        ...EMPTY_DB.profile,
        currentDoseMg: 0.5,
        currentDoseLabel: '0.5 mg',
        weight: 198,
        weightUnit: 'LB' as const,
      },
      weightEntries: [
        { id: 'w1', loggedAt: nowIso, weight: 200, unit: 'LB' as const },
        { id: 'w2', loggedAt: nowIso, weight: 198, unit: 'LB' as const },
      ],
      injections: [
        {
          id: 'i1',
          takenAt: nowIso,
          zone: 'BELLY_UL' as const,
          doseMg: 0.5,
        },
      ],
      sideEffects: [
        {
          id: 's1',
          loggedAt: nowIso,
          doseMg: 0.5,
          dayAfterShot: 1,
          metrics: defaultMetrics(),
          chips: [],
          customSymptoms: [],
        },
      ],
    };
    expect(trackingGapsForDoctorReport(db)).toEqual([]);
    expect(doctorReportLooksThin(db)).toBe(false);
  });
});
