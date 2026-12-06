import {
  buildHomeComfortInsight,
  buildWeeklyWrapStats,
  daysSinceFirstInjection,
  firstWeekCalmCopy,
  shouldShowShotReminderPrompt,
} from './homeComfort';
import { DEFAULT_PROFILE, EMPTY_DB, type ShotdayDb, type UserProfile } from '../types/domain';

function dbWith(
  over: Partial<Omit<ShotdayDb, 'profile'>> & { profile?: Partial<UserProfile> } = {},
): ShotdayDb {
  const { profile, ...rest } = over;
  return JSON.parse(
    JSON.stringify({
      ...EMPTY_DB,
      ...rest,
      profile: {
        ...DEFAULT_PROFILE,
        onboardingComplete: true,
        shotDay: 'SUNDAY',
        ...(profile ?? {}),
      },
    }),
  ) as ShotdayDb;
}

const inj = (id: string, iso: string) => ({
  id,
  takenAt: iso,
  zone: 'BELLY_UL' as const,
  doseMg: 0.25,
});

describe('daysSinceFirstInjection', () => {
  it('returns null with no injections', () => {
    expect(daysSinceFirstInjection([], new Date('2026-06-10T12:00:00'))).toBeNull();
  });

  it('uses the earliest injection, not the latest', () => {
    const now = new Date(2026, 5, 10, 12, 0, 0); // Jun 10 local
    const days = daysSinceFirstInjection(
      [
        inj('b', new Date(2026, 5, 8, 10, 0, 0).toISOString()),
        inj('a', new Date(2026, 5, 3, 10, 0, 0).toISOString()),
      ],
      now,
    );
    expect(days).toBe(7);
  });
});

describe('firstWeekCalmCopy', () => {
  it('covers day bands without empty strings', () => {
    for (const d of [0, 1, 2, 3, 4, 5, 6]) {
      const copy = firstWeekCalmCopy(d);
      expect(copy.headline.length).toBeGreaterThan(3);
      expect(copy.detail.length).toBeGreaterThan(10);
    }
  });
});

describe('buildWeeklyWrapStats', () => {
  it('counts shots and protein days in the last 7 local calendar days', () => {
    // Wednesday Jun 10, 2026 local
    const now = new Date(2026, 5, 10, 15, 0, 0);
    const db = dbWith({
      injections: [
        inj('in', new Date(2026, 5, 7, 10, 0, 0).toISOString()), // in window
        inj('out', new Date(2026, 5, 1, 10, 0, 0).toISOString()), // outside 7d
      ],
      foods: [
        {
          id: 'f1',
          name: 'Eggs',
          proteinGrams: 20,
          fiberGrams: 4,
          preset: true,
          loggedAt: new Date(2026, 5, 9, 12, 0, 0).toISOString(),
        },
        {
          id: 'f2',
          name: 'Yogurt',
          proteinGrams: 15,
          preset: true,
          loggedAt: new Date(2026, 5, 10, 8, 0, 0).toISOString(),
        },
        {
          id: 'f3',
          name: 'Old',
          proteinGrams: 30,
          fiberGrams: 8,
          preset: true,
          loggedAt: new Date(2026, 4, 1, 8, 0, 0).toISOString(),
        },
      ],
    });
    const stats = buildWeeklyWrapStats(db, now);
    expect(stats.shotsLast7).toBe(1);
    expect(stats.proteinDaysLast7).toBe(2);
    expect(stats.fiberDaysLast7).toBe(1);
    expect(stats.avgFiberOnLoggedDays).toBe(4);
    expect(stats.nextShotLabel).toContain('Sunday');
  });

  it('labels next shot as tomorrow on Saturday when shotDay is Sunday', () => {
    const sat = new Date(2026, 5, 6, 12, 0, 0); // Saturday
    const stats = buildWeeklyWrapStats(dbWith({}), sat);
    expect(stats.nextShotLabel).toBe('tomorrow (Sunday)');
  });
});

describe('buildHomeComfortInsight priority', () => {
  const wed = new Date(2026, 5, 10, 12, 0, 0); // Wed

  it('prefers first-week calm over other tips', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 8, 10, 0, 0).toISOString())],
      profile: {
        hasSeenFirstShotTrialPrompt: true,
        hasSeenFreeForeverTip: false,
        hasDismissedFirstWeekCalm: false,
      },
    });
    const insight = buildHomeComfortInsight(db, wed, false);
    expect(insight?.kind).toBe('FIRST_WEEK');
    expect(insight?.badge).toMatch(/WEEK 1/);
  });

  it('shows Food Snap tip after week-1, before free-forever', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      profile: {
        hasSeenFirstShotTrialPrompt: true,
        hasSeenFreeForeverTip: false,
        hasDismissedFirstWeekCalm: true,
        hasSeenFoodSnapHomeTip: false,
      },
    });
    const insight = buildHomeComfortInsight(db, wed, false);
    expect(insight?.kind).toBe('FOOD_SNAP');
    expect(insight?.cta).toMatch(/Fuel/);
  });

  it('shows free-forever tip after Food Snap tip is seen', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      profile: {
        hasSeenFirstShotTrialPrompt: true,
        hasSeenFreeForeverTip: false,
        hasDismissedFirstWeekCalm: true,
        hasSeenFoodSnapHomeTip: true,
      },
    });
    expect(buildHomeComfortInsight(db, wed, false)?.kind).toBe('FREE_FOREVER');
  });

  it('never shows free-forever tip to Pro users', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      profile: {
        hasSeenFirstShotTrialPrompt: true,
        hasSeenFreeForeverTip: false,
        hasDismissedFirstWeekCalm: true,
        hasSeenFoodSnapHomeTip: true,
      },
    });
    expect(buildHomeComfortInsight(db, wed, true)).toBeNull();
  });

  it('shows weekly wrap on shot-day eve only', () => {
    const sat = new Date(2026, 5, 6, 12, 0, 0); // Sat, shotDay Sunday
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      foods: [
        {
          id: 'f-fiber',
          name: 'Oats',
          proteinGrams: 5,
          fiberGrams: 6,
          preset: false,
          loggedAt: new Date(2026, 5, 5, 9, 0, 0).toISOString(),
        },
      ],
      profile: {
        hasDismissedFirstWeekCalm: true,
        hasSeenFreeForeverTip: true,
        hasSeenFoodSnapHomeTip: true,
        shotDay: 'SUNDAY',
      },
    });
    const insight = buildHomeComfortInsight(db, sat, false);
    expect(insight?.kind).toBe('WEEKLY_WRAP');
    expect(insight?.detail).toMatch(/next shot tomorrow/);
    expect(insight?.detail).toMatch(/fiber/i);
  });

  it('does not show weekly wrap mid-week', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      profile: {
        hasDismissedFirstWeekCalm: true,
        hasSeenFreeForeverTip: true,
        hasSeenFoodSnapHomeTip: true,
      },
    });
    expect(buildHomeComfortInsight(db, wed, false)).toBeNull();
  });
});

describe('shouldShowShotReminderPrompt', () => {
  it('shows after first shot even if trial invite was never marked seen', () => {
    // HomeScreen waits while the trial sheet is eligible; this gate must
    // not permanently block Paywall-skip / legacy installs.
    const db = dbWith({
      injections: [inj('1', '2026-06-01T12:00:00.000Z')],
      profile: { lifetimeInjectionsCount: 1, hasSeenFirstShotTrialPrompt: false },
    });
    expect(shouldShowShotReminderPrompt(db, false)).toBe(true);
  });

  it('shows after trial flag is set', () => {
    const db = dbWith({
      injections: [inj('1', '2026-06-01T12:00:00.000Z')],
      profile: { lifetimeInjectionsCount: 1, hasSeenFirstShotTrialPrompt: true },
    });
    expect(shouldShowShotReminderPrompt(db, false)).toBe(true);
  });

  it('never shows again after seen', () => {
    const db = dbWith({
      injections: [inj('1', '2026-06-01T12:00:00.000Z')],
      profile: {
        lifetimeInjectionsCount: 2,
        hasSeenShotReminderPrompt: true,
        hasSeenFirstShotTrialPrompt: true,
      },
    });
    expect(shouldShowShotReminderPrompt(db, false)).toBe(false);
  });
});

describe('free-forever tip gate', () => {
  const wed = new Date(2026, 5, 10, 12, 0, 0);

  it('can show after onboarding Paywall alone (legacy free path)', () => {
    const db = dbWith({
      injections: [inj('1', new Date(2026, 5, 1, 10, 0, 0).toISOString())],
      profile: {
        hasSeenFirstShotTrialPrompt: false,
        hasSeenOnboardingPaywall: true,
        hasSeenFreeForeverTip: false,
        hasDismissedFirstWeekCalm: true,
        hasSeenFoodSnapHomeTip: true,
      },
    });
    expect(buildHomeComfortInsight(db, wed, false)?.kind).toBe('FREE_FOREVER');
  });
});
