import type { ShotdayDb } from '../../types/domain';
import type { OnboardingDraft } from './OnboardingDraftContext';

/**
 * Applies onboarding draft to the local DB without flipping
 * `onboardingComplete` — that happens after the end Paywall Skip/subscribe.
 * Additive only: never clears existing collections beyond profile/dose/weight seeds.
 */
export function flushOnboardingDraft(prev: ShotdayDb, draft: OnboardingDraft): ShotdayDb {
  if (draft.shotDay === null) return prev;

  const nowIso = new Date().toISOString();
  const isOther = draft.drug === 'OTHER';
  const hasDose = draft.currentDoseMg > 0;
  const weightValid = Number.isFinite(draft.weight) && draft.weight > 0;

  return {
    ...prev,
    profile: {
      ...prev.profile,
      drug: draft.drug,
      customDrugName: isOther ? draft.customDrugName.trim() : undefined,
      currentDoseMg: hasDose ? draft.currentDoseMg : 0,
      currentDoseLabel: hasDose ? draft.currentDoseLabel : '',
      weight: weightValid ? draft.weight : 0,
      weightUnit: draft.weightUnit,
      weightUpdatedAt: weightValid ? nowIso : null,
      shotDay: draft.shotDay,
      notificationsEnabled: draft.notificationsEnabled,
      // Keep onboardingComplete false until Paywall dismiss.
      onboardingComplete: false,
    },
    doseHistory: hasDose
      ? [
          ...prev.doseHistory,
          {
            id: `dose-${Date.now()}`,
            startedAt: draft.doseStartedAt.toISOString(),
            label: draft.currentDoseLabel,
            mg: draft.currentDoseMg,
          },
        ]
      : prev.doseHistory,
    weightEntries: weightValid
      ? [
          ...prev.weightEntries,
          {
            id: `weight-${Date.now()}`,
            loggedAt: nowIso,
            weight: draft.weight,
            unit: draft.weightUnit,
            note: 'Initial setup',
          },
        ]
      : prev.weightEntries,
  };
}
