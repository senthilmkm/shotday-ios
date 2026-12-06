import {
  FREE_FOREVER_FEATURES,
  FREE_FOREVER_SUMMARY,
  PRO_ONLY_FEATURES,
  PRO_PAYWALL_BENEFITS,
  PRO_PAYWALL_BULLETS,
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
      'See how medication levels change through the week',
      'Daily tips that match your shot week',
      'Helpful reminders at the right time',
      'Weekly progress you can see',
      'A PDF report ready for your doctor visit',
      'Unlimited Food Snap estimates',
    ]);
  });

  it('paywall free summary lists core logging without Pro extras', () => {
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).toMatch(/shot/);
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).toMatch(/food snap/);
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).toMatch(/calorie|fiber/);
    expect(FREE_FOREVER_SUMMARY.join(' ').toLowerCase()).not.toContain('doctor');
    expect(PRO_PAYWALL_BENEFITS.map((b) => b.title).join(' ').toLowerCase()).toMatch(/food snap/);
  });

  it('paywall bullets stay short and include Food Snap + Pro insights', () => {
    expect(PRO_PAYWALL_BULLETS).toHaveLength(5);
    expect(PRO_PAYWALL_BULLETS.join(' ').toLowerCase()).toMatch(/food snap/);
    expect(PRO_PAYWALL_BULLETS.join(' ').toLowerCase()).toMatch(/pdf/);
    expect(PRO_PAYWALL_BULLETS.join(' ').toLowerCase()).toMatch(/calorie|fiber/);
    expect(PRO_PAYWALL_BULLETS.join(' ').toLowerCase()).toMatch(/weekly progress|medication|smart alerts/);
  });
});


