import { DATA_EXPORT_DISCLAIMER } from '../copy/disclaimers';
import { EMPTY_DB } from '../types/domain';
import { buildDataExportHtml } from './exportPdf';

describe('buildDataExportHtml', () => {
  it('includes profile and empty sections for a fresh db', () => {
    const html = buildDataExportHtml(EMPTY_DB, new Date('2026-06-20T09:00:00'));
    expect(html).toContain('Shotday data export');
    expect(html).toContain('Profile');
    expect(html).toContain('None logged.');
    expect(html).toContain(DATA_EXPORT_DISCLAIMER);
    expect(html).toContain('class="disclaimer"');
  });

  it('lists recent injections', () => {
    const html = buildDataExportHtml(
      {
        ...EMPTY_DB,
        profile: {
          ...EMPTY_DB.profile,
          drug: 'MOUNJARO',
          currentDoseMg: 2.5,
          currentDoseLabel: '2.5 mg',
        },
        injections: [
          {
            id: 'i1',
            takenAt: '2026-06-10T12:00:00.000Z',
            zone: 'THIGH_L',
            doseMg: 2.5,
          },
        ],
      },
      new Date('2026-06-20T09:00:00'),
    );
    expect(html).toContain('Mounjaro');
    expect(html).not.toContain('MOUNJARO');
    expect(html).toContain('2.5 mg');
    expect(html).toContain('THIGH_L');
    expect(html).toContain('Dose history');
  });

  it('includes fiber grams and optional fiber/calorie guides on food rows', () => {
    const html = buildDataExportHtml(
      {
        ...EMPTY_DB,
        profile: {
          ...EMPTY_DB.profile,
          dailyCalorieGoalKcal: 1800,
          dailyFiberGoalG: 25,
        },
        foods: [
          {
            id: 'f1',
            loggedAt: '2026-06-19T12:00:00.000Z',
            name: 'Chicken bowl',
            proteinGrams: 38,
            calories: 520,
            fiberGrams: 12,
            preset: false,
            source: 'SNAP',
          },
        ],
      },
      new Date('2026-06-20T09:00:00'),
    );
    expect(html).toContain('Daily calorie guide: 1800 kcal');
    expect(html).toContain('Daily fiber guide: 25 g');
    expect(html).toContain('12 g fiber');
    expect(html).toContain('520 kcal');
    expect(html).toContain('Food / protein / fiber');
  });
});
