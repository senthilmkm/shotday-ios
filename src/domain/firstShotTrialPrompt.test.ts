import { shouldShowFirstShotTrialPrompt } from './firstShotTrialPrompt';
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
        ...(profile ?? {}),
      },
    }),
  ) as ShotdayDb;
}

const oneShot = {
  id: 'inj-1',
  takenAt: '2026-12-01T12:00:00.000Z',
  zone: 'BELLY_UL' as const,
  doseMg: 0.25,
};

describe('shouldShowFirstShotTrialPrompt', () => {
  it('shows for free user with exactly one lifetime shot', () => {
    const db = dbWith({
      injections: [oneShot],
      profile: { lifetimeInjectionsCount: 1, hasSeenFirstShotTrialPrompt: false },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(true);
  });

  it('never shows for Pro users', () => {
    const db = dbWith({
      injections: [oneShot],
      profile: { lifetimeInjectionsCount: 1 },
    });
    expect(shouldShowFirstShotTrialPrompt(db, true)).toBe(false);
  });

  it('never shows before onboarding is complete', () => {
    const db = dbWith({
      injections: [oneShot],
      profile: { onboardingComplete: false, lifetimeInjectionsCount: 1 },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(false);
  });

  it('never shows again after the flag is set', () => {
    const db = dbWith({
      injections: [oneShot],
      profile: { lifetimeInjectionsCount: 1, hasSeenFirstShotTrialPrompt: true },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(false);
  });

  it('still shows after onboarding Paywall was skipped (better timing)', () => {
    const db = dbWith({
      injections: [oneShot],
      profile: {
        lifetimeInjectionsCount: 1,
        hasSeenFirstShotTrialPrompt: false,
        hasSeenOnboardingPaywall: true,
      },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(true);
  });

  it('does not show with zero shots', () => {
    const db = dbWith({
      injections: [],
      profile: { lifetimeInjectionsCount: 0 },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(false);
  });

  it('does not ambush long-time free users (lifetime > 1)', () => {
    const db = dbWith({
      injections: [oneShot, { ...oneShot, id: 'inj-2', takenAt: '2026-12-08T12:00:00.000Z' }],
      profile: { lifetimeInjectionsCount: 2 },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(false);
  });

  it('uses lifetime count even if current injections array was trimmed', () => {
    // Edge: data inconsistency — still require a visible first shot present.
    const db = dbWith({
      injections: [],
      profile: { lifetimeInjectionsCount: 1 },
    });
    expect(shouldShowFirstShotTrialPrompt(db, false)).toBe(false);
  });
});
