/**
 * Dead-simple “what to do next” on Home for every user (free + Pro).
 * Advances as the user logs today — never nags a completed action.
 */

import { dateOnly, daysSinceLastShot } from './dateMath';
import { totalProteinForDay } from './food';
import { totalWaterForDay } from './water';
import type { ShotdayDb } from '../types/domain';

export type NextStepAction = 'SHOT' | 'SYMPTOMS' | 'FOOD' | 'NONE';

export interface HomeNextStep {
  badge: string;
  headline: string;
  detail: string;
  cta: string;
  action: NextStepAction;
  /** When action is FOOD, which Fuel tab to open. */
  foodTab?: 'PROTEIN' | 'WATER';
}

function loggedProteinToday(db: ShotdayDb, now: Date): boolean {
  return totalProteinForDay(db.foods, now) > 0;
}

function loggedWaterToday(db: ShotdayDb, now: Date): boolean {
  return totalWaterForDay(db.waterEntries ?? [], now).oz > 0;
}

function loggedSymptomsToday(db: ShotdayDb, now: Date): boolean {
  const today = dateOnly(now).getTime();
  return (db.sideEffects ?? []).some((e) => dateOnly(new Date(e.loggedAt)).getTime() === today);
}

function fuelStep(
  proteinDone: boolean,
  waterDone: boolean,
  troughTone: boolean,
): HomeNextStep {
  if (!proteinDone) {
    return {
      badge: troughTone ? 'TROUGH DAY' : 'TODAY',
      headline: troughTone
        ? 'Food noise can feel louder — prioritize protein'
        : 'Log protein next',
      detail: troughTone
        ? 'That’s the weekly curve, not failure. A few grams still count.'
        : 'Hit protein while appetite is quiet. Muscle needs the fuel.',
      cta: 'Log protein ›',
      action: 'FOOD',
      foodTab: 'PROTEIN',
    };
  }
  if (!waterDone) {
    return {
      badge: 'TODAY',
      headline: 'Protein logged — add water next',
      detail: 'Hydration helps with nausea and constipation on GLP-1s.',
      cta: 'Log water ›',
      action: 'FOOD',
      foodTab: 'WATER',
    };
  }
  return {
    badge: 'CAUGHT UP',
    headline: 'You’re set for today',
    detail: 'Come back tomorrow — or log more anytime from Fuel and Symptoms.',
    cta: '',
    action: 'NONE',
  };
}

export function buildHomeNextStep(db: ShotdayDb, now: Date = new Date()): HomeNextStep {
  const since = daysSinceLastShot(db.injections, now);
  const proteinDone = loggedProteinToday(db, now);
  const waterDone = loggedWaterToday(db, now);
  const symptomsDone = loggedSymptomsToday(db, now);

  if (since === null) {
    return {
      badge: 'START HERE',
      headline: 'Log your first shot',
      detail: 'One tap on the body map. That starts your weekly rhythm.',
      cta: 'Log shot ›',
      action: 'SHOT',
    };
  }

  if (since >= 7) {
    return {
      badge: 'SHOT WINDOW',
      headline: 'Time for your weekly shot',
      detail: 'Log it when you take it so your cycle stays honest.',
      cta: 'Log shot ›',
      action: 'SHOT',
    };
  }

  // Shot day: fuel first (symptoms usually start day 1+).
  if (since === 0) {
    return fuelStep(proteinDone, waterDone, false);
  }

  // Peak / early post-shot: symptoms once, then fuel.
  if (since >= 1 && since <= 2) {
    if (!symptomsDone) {
      return {
        badge: 'CHECK-IN',
        headline: 'How are you feeling?',
        detail: 'A 20-second log helps you spot patterns after peak days.',
        cta: 'Log symptoms ›',
        action: 'SYMPTOMS',
      };
    }
    return fuelStep(proteinDone, waterDone, false);
  }

  // Trough window: protein matters most.
  if (since >= 5 && since <= 6) {
    return fuelStep(proteinDone, waterDone, true);
  }

  // Mid-cycle steady days.
  return fuelStep(proteinDone, waterDone, false);
}
