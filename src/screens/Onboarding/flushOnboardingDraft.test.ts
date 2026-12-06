import { DEFAULT_PROFILE, EMPTY_DB, type ShotdayDb } from '../../types/domain';
import type { OnboardingDraft } from './OnboardingDraftContext';
import { flushOnboardingDraft } from './flushOnboardingDraft';

const baseDraft: OnboardingDraft = {
  drug: 'OZEMPIC',
  customDrugName: '',
  currentDoseMg: 0.25,
  currentDoseLabel: '0.25 mg',
  doseStartedAt: new Date('2026-03-01T12:00:00.000Z'),
  shotDay: 'SUNDAY',
  weight: 180,
  weightUnit: 'LB',
  weightStr: '180',
  notificationsEnabled: true,
};

describe('flushOnboardingDraft', () => {
  it('writes profile, dose history, and weight without completing onboarding', () => {
    const next = flushOnboardingDraft(EMPTY_DB, baseDraft);
    expect(next.profile.onboardingComplete).toBe(false);
    expect(next.profile.drug).toBe('OZEMPIC');
    expect(next.profile.shotDay).toBe('SUNDAY');
    expect(next.profile.currentDoseMg).toBe(0.25);
    expect(next.profile.weight).toBe(180);
    expect(next.doseHistory).toHaveLength(1);
    expect(next.weightEntries).toHaveLength(1);
    expect(next.injections).toEqual([]);
  });

  it('skips dose and weight rows when those steps were skipped', () => {
    const next = flushOnboardingDraft(EMPTY_DB, {
      ...baseDraft,
      currentDoseMg: 0,
      currentDoseLabel: '',
      weight: 0,
      weightStr: '',
    });
    expect(next.doseHistory).toHaveLength(0);
    expect(next.weightEntries).toHaveLength(0);
    expect(next.profile.currentDoseMg).toBe(0);
    expect(next.profile.weight).toBe(0);
  });

  it('does not wipe existing injections on flush', () => {
    const prev: ShotdayDb = {
      ...EMPTY_DB,
      profile: { ...DEFAULT_PROFILE, onboardingComplete: false },
      injections: [
        {
          id: 'keep-me',
          takenAt: '2026-01-01T12:00:00.000Z',
          zone: 'BELLY_UL',
          doseMg: 0.25,
        },
      ],
    };
    const next = flushOnboardingDraft(prev, baseDraft);
    expect(next.injections).toHaveLength(1);
    expect(next.injections[0]?.id).toBe('keep-me');
  });

  it('no-ops when shot day is missing', () => {
    const next = flushOnboardingDraft(EMPTY_DB, { ...baseDraft, shotDay: null });
    expect(next).toBe(EMPTY_DB);
  });
});
