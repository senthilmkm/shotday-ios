import { DEFAULT_PROFILE, type UserProfile } from '../types/domain';
import {
  computeEntitlement,
  hasAccess,
  shouldShowTrialActiveBanner,
  shouldShowTrialBanner,
  trialDaysRemaining,
  withTrialStarted,
} from './entitlement';

const profile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  ...DEFAULT_PROFILE,
  onboardingComplete: true,
  ...overrides,
});

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

describe('computeEntitlement — Apple-trial-only', () => {
  it('returns FREE when not subscribed', () => {
    expect(computeEntitlement(profile({ trialStartedAt: null, proUntil: null }), new Date())).toBe(
      'FREE',
    );
  });

  it('ignores legacy local trialStartedAt (does not grant Pro)', () => {
    const start = new Date(2026, 5, 1);
    const p = profile({ trialStartedAt: start.toISOString(), proUntil: null });
    expect(computeEntitlement(p, start)).toBe('FREE');
    expect(hasAccess(computeEntitlement(p, start))).toBe(false);
  });

  it('returns PRO when proUntil is in the future', () => {
    const now = new Date(2026, 5, 15);
    const future = new Date(now.getTime() + 30 * ONE_DAY_MS);
    const p = profile({ proUntil: future.toISOString() });
    expect(computeEntitlement(p, now)).toBe('PRO');
  });

  it('returns FREE when proUntil has passed', () => {
    const now = new Date(2026, 5, 15);
    const past = new Date(now.getTime() - ONE_DAY_MS);
    const p = profile({ proUntil: past.toISOString() });
    expect(computeEntitlement(p, now)).toBe('FREE');
  });

  it('devProOverride beats every other input', () => {
    const p = profile({
      devProOverride: true,
      proUntil: null,
      trialStartedAt: null,
    });
    expect(computeEntitlement(p, new Date())).toBe('PRO');
  });
});

describe('hasAccess', () => {
  it('grants only for PRO', () => {
    expect(hasAccess('PRO')).toBe(true);
    expect(hasAccess('FREE')).toBe(false);
  });
});

describe('legacy local-trial helpers are inert', () => {
  it('trialDaysRemaining is always null', () => {
    const start = new Date(2026, 5, 1);
    expect(trialDaysRemaining(profile({ trialStartedAt: start.toISOString() }), start)).toBeNull();
  });

  it('trial banners never show', () => {
    const start = new Date(2026, 5, 1);
    const p = profile({ trialStartedAt: start.toISOString() });
    expect(shouldShowTrialBanner(p, start)).toBe(false);
    expect(shouldShowTrialActiveBanner(p, start)).toBe(false);
  });

  it('withTrialStarted is a no-op', () => {
    const now = new Date(2026, 5, 1);
    const next = withTrialStarted(profile({ trialStartedAt: null }), now);
    expect(next.trialStartedAt).toBeNull();
  });
});
