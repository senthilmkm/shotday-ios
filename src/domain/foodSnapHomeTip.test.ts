import { shouldShowFoodSnapHomeTip } from './foodSnapHomeTip';
import { DEFAULT_PROFILE, EMPTY_DB, type ShotdayDb, type UserProfile } from '../types/domain';

function dbWith(profile: Partial<UserProfile> = {}): ShotdayDb {
  return {
    ...EMPTY_DB,
    profile: {
      ...DEFAULT_PROFILE,
      onboardingComplete: true,
      ...profile,
    },
  };
}

describe('shouldShowFoodSnapHomeTip', () => {
  it('shows once for onboarded users who have not seen it', () => {
    expect(shouldShowFoodSnapHomeTip(dbWith({ hasSeenFoodSnapHomeTip: false }))).toBe(true);
  });

  it('never nags after seen', () => {
    expect(shouldShowFoodSnapHomeTip(dbWith({ hasSeenFoodSnapHomeTip: true }))).toBe(false);
  });

  it('hides before onboarding completes', () => {
    expect(
      shouldShowFoodSnapHomeTip(dbWith({ onboardingComplete: false, hasSeenFoodSnapHomeTip: false })),
    ).toBe(false);
  });
});
