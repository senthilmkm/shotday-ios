/**
 * Home “how am I doing today?” for Fuel guides.
 * Shame-free: MET / PROGRESS / EMPTY / OFF — never “failed”.
 *
 * Protein + water always have targets (from weight).
 * Calories + fiber are optional user-entered goals.
 */

import { caloriesForDay, dayHasLoggedCalories } from './foodCalories';
import { totalProteinForDay } from './food';
import { dayHasLoggedFiber, fiberForDay } from './foodFiber';
import { proteinProgress, proteinTargetGrams } from './protein';
import { totalWaterForDay, waterProgress, waterTargetMl, waterTargetOz } from './water';
import type { ShotdayDb } from '../types/domain';

export type DailyGuideId = 'PROTEIN' | 'WATER' | 'CALORIES' | 'FIBER';

/** Visual state for a single guide. */
export type DailyGuideState = 'MET' | 'PROGRESS' | 'EMPTY' | 'OFF';

export interface DailyGuideStatus {
  id: DailyGuideId;
  label: string;
  /** Short right-side readout, e.g. "42 / 120 g". */
  valueLabel: string;
  state: DailyGuideState;
  /** 0..1 for bar width; 0 when OFF or EMPTY. */
  progress: number;
  /** Show this row on Home (hide optional guides until useful). */
  visible: boolean;
  /** Fuel tab to open on tap. */
  foodTab: 'PROTEIN' | 'WATER';
}

export interface DailyFuelStatus {
  guides: DailyGuideStatus[];
  /** Visible guides only. */
  visibleGuides: DailyGuideStatus[];
  /** Among visible guides that are not OFF. */
  metCount: number;
  activeCount: number;
  /** One calm line for the card eyebrow area. */
  headline: string;
}

function stateFromProgress(
  hasLogged: boolean,
  pct: number,
  goalOn: boolean,
): DailyGuideState {
  if (!goalOn) return 'OFF';
  if (!hasLogged) return 'EMPTY';
  if (pct >= 1) return 'MET';
  return 'PROGRESS';
}

/**
 * Build today’s Fuel guide status for Home.
 * Calories/fiber rows stay hidden until a goal is set or something is logged today.
 */
export function buildDailyFuelStatus(db: ShotdayDb, now: Date = new Date()): DailyFuelStatus {
  let proteinTarget = 0;
  try {
    if (db.profile.weight > 0) {
      proteinTarget = proteinTargetGrams(db.profile.weight, db.profile.weightUnit);
    }
  } catch {
    proteinTarget = 0;
  }
  const proteinToday = totalProteinForDay(db.foods, now);
  const proteinPct = proteinTarget > 0 ? proteinProgress(proteinToday, proteinTarget) : 0;
  const proteinHasLogged = proteinToday > 0;
  const proteinGoalOn = proteinTarget > 0;

  const waterTarget = waterTargetOz(db.profile.weight, db.profile.weightUnit);
  const waterToday = totalWaterForDay(db.waterEntries ?? [], now);
  const waterPct = waterProgress(waterToday.oz, waterTarget);
  const waterHasLogged = waterToday.oz > 0;
  const isMetric = db.profile.weightUnit === 'KG';
  const waterTargetDisplay = isMetric
    ? waterTargetMl(db.profile.weight, db.profile.weightUnit)
    : waterTarget;
  const waterValueLabel = isMetric
    ? `${waterToday.ml.toLocaleString()} / ${waterTargetDisplay.toLocaleString()} ml`
    : `${waterToday.oz} / ${waterTargetDisplay} oz`;

  const calorieGoal = db.profile.dailyCalorieGoalKcal ?? null;
  const calorieGoalOn = calorieGoal != null && calorieGoal > 0;
  const hasKcal = dayHasLoggedCalories(db.foods, now);
  const kcalToday = hasKcal ? caloriesForDay(db.foods, now) : 0;
  const caloriePct =
    calorieGoalOn && calorieGoal > 0
      ? Math.min(1, (hasKcal ? kcalToday : 0) / calorieGoal)
      : 0;

  const fiberGoal = db.profile.dailyFiberGoalG ?? null;
  const fiberGoalOn = fiberGoal != null && fiberGoal > 0;
  const hasFiber = dayHasLoggedFiber(db.foods, now);
  const fiberToday = hasFiber ? fiberForDay(db.foods, now) : 0;
  const fiberPct =
    fiberGoalOn && fiberGoal > 0 ? Math.min(1, (hasFiber ? fiberToday : 0) / fiberGoal) : 0;

  const guides: DailyGuideStatus[] = [
    {
      id: 'PROTEIN',
      label: 'Protein',
      valueLabel: proteinGoalOn
        ? `${Math.round(proteinToday)} / ${proteinTarget} g`
        : 'Set weight ›',
      state: stateFromProgress(proteinHasLogged, proteinPct, proteinGoalOn),
      progress: proteinGoalOn ? Math.min(1, proteinPct) : 0,
      visible: true,
      foodTab: 'PROTEIN',
    },
    {
      id: 'WATER',
      label: 'Water',
      valueLabel: waterValueLabel,
      state: stateFromProgress(waterHasLogged, waterPct, true),
      progress: Math.min(1, waterPct),
      visible: true,
      foodTab: 'WATER',
    },
    {
      id: 'CALORIES',
      label: 'Calories',
      valueLabel: calorieGoalOn
        ? hasKcal
          ? `${Math.round(kcalToday).toLocaleString()} / ${Math.round(calorieGoal!).toLocaleString()}`
          : `Guide ${Math.round(calorieGoal!).toLocaleString()}`
        : hasKcal
          ? `${Math.round(kcalToday).toLocaleString()} logged`
          : 'Optional in Settings ›',
      // Without a calorie guide, logged kcal is informational only — not a miss.
      state: calorieGoalOn ? stateFromProgress(hasKcal, caloriePct, true) : 'OFF',
      progress: calorieGoalOn ? caloriePct : 0,
      visible: calorieGoalOn || hasKcal,
      foodTab: 'PROTEIN',
    },
    {
      id: 'FIBER',
      label: 'Fiber',
      valueLabel: fiberGoalOn
        ? hasFiber
          ? `${Math.round(fiberToday)} / ${Math.round(fiberGoal!)} g`
          : `Guide ${Math.round(fiberGoal!)} g`
        : hasFiber
          ? `${Math.round(fiberToday)} g logged`
          : 'Optional in Settings ›',
      state: fiberGoalOn ? stateFromProgress(hasFiber, fiberPct, true) : 'OFF',
      progress: fiberGoalOn ? fiberPct : 0,
      visible: fiberGoalOn || hasFiber,
      foodTab: 'PROTEIN',
    },
  ];

  const visibleGuides = guides.filter((g) => g.visible);
  const active = visibleGuides.filter((g) => g.state !== 'OFF');
  const metCount = active.filter((g) => g.state === 'MET').length;
  const activeCount = active.length;

  let headline: string;
  if (activeCount === 0) {
    headline = 'Log protein and water when you can — soft guides, not a test.';
  } else if (metCount === activeCount) {
    headline =
      activeCount === 1
        ? 'You’re on track with today’s guide.'
        : `All ${activeCount} daily guides look good so far.`;
  } else if (metCount === 0) {
    const next = active.find((g) => g.state !== 'MET');
    headline = next
      ? `${next.label} still open — tap to log on Fuel.`
      : 'Soft guides for today — tap a row to log.';
  } else {
    headline = `${metCount} of ${activeCount} guides on track — open Fuel for what’s left.`;
  }

  return {
    guides,
    visibleGuides,
    metCount,
    activeCount,
    headline,
  };
}
