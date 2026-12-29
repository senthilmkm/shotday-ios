import React, { createContext, useContext, useMemo, useState } from 'react';
import type { DayOfWeek, DrugFamily, WeightUnit } from '../../types/domain';
import { defaultWeightUnitForLocale } from '../../utils/defaultWeightUnit';

export type OnboardingDraft = {
  drug: DrugFamily;
  customDrugName: string;
  currentDoseMg: number;
  currentDoseLabel: string;
  doseStartedAt: Date;
  shotDay: DayOfWeek | null;
  weight: number;
  weightUnit: WeightUnit;
  weightStr: string;
  notificationsEnabled: boolean;
};

type Ctx = {
  draft: OnboardingDraft;
  patch: (partial: Partial<OnboardingDraft>) => void;
};

const OnboardingDraftContext = createContext<Ctx | null>(null);

const INITIAL: OnboardingDraft = {
  drug: 'OZEMPIC',
  customDrugName: '',
  currentDoseMg: 0,
  currentDoseLabel: '',
  doseStartedAt: new Date(),
  shotDay: null,
  weight: 0,
  weightUnit: 'LB',
  weightStr: '',
  notificationsEnabled: true,
};

export function OnboardingDraftProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [draft, setDraft] = useState<OnboardingDraft>(() => ({
    ...INITIAL,
    doseStartedAt: new Date(),
    weightUnit: defaultWeightUnitForLocale(),
  }));
  const value = useMemo<Ctx>(
    () => ({
      draft,
      patch: (partial) => setDraft((prev) => ({ ...prev, ...partial })),
    }),
    [draft],
  );
  return (
    <OnboardingDraftContext.Provider value={value}>{children}</OnboardingDraftContext.Provider>
  );
}

export function useOnboardingDraft(): Ctx {
  const ctx = useContext(OnboardingDraftContext);
  if (!ctx) {
    throw new Error('useOnboardingDraft must be used within OnboardingDraftProvider');
  }
  return ctx;
}
