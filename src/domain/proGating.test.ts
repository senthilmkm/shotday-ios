import {
  FREE_FOREVER_FEATURES,
  FREE_FOREVER_SUMMARY,
  PRO_ONLY_FEATURES,
  PRO_PAYWALL_BENEFITS,
} from './proGating';

describe('pro gating contract', () => {
  it('keeps core logging free forever', () => {
    expect(FREE_FOREVER_FEATURES).toEqual([
      'shot_log',
      'food_log',
      'symptom_log',
      'dose_ladder',
      'refill',
      'weight',
      'history',
      'local_reminders',
      'export',
      'trough_day',
    ]);
  });

  it('charges Pro only for coach, alerts, milestones, reports, and level curves', () => {
    expect(PRO_ONLY_FEATURES).toEqual([
      'coach',
      'alerts',
      'milestones',
      'reports',
      'levels',
    ]);
  });

  it('does not put logging features in the Pro list', () => {
    const overlap = FREE_FOREVER_FEATURES.filter((feature) =>
      (PRO_ONLY_FEATURES as readonly string[]).includes(feature),
    );
    expect(overlap).toEqual([]);
  });

  it('paywall benefits focus on Pro outcomes without gating shot logging', () => {
    expect(PRO_PAYWALL_BENEFITS.map((item) => item.title)).toEqual([
      'See when your medication peaks & fades',
      'Catch appetite-return days early',
      'Smart alerts that keep you on track',
      'Weekly milestones & progress score',
      '1-tap doctor-ready report',
    ]);
  });

  it('paywall free summary lists core logging without Pro extras', () => {
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).toMatch(/shot|trough/);
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).not.toContain('doctor');
  });
});


