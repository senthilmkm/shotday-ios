import type { ShotdayDb } from '../types/domain';

export type TrackingGapId = 'DOSE' | 'WEIGHT' | 'WEIGHT_TREND' | 'SHOT' | 'SYMPTOMS';

export interface TrackingGap {
  id: TrackingGapId;
  title: string;
  detail: string;
  cta: string;
}

/**
 * Soft checklist for Doctor Report / progress tracking.
 * Never blocks sharing — guides the user toward a fuller report.
 */
export function trackingGapsForDoctorReport(db: ShotdayDb, _now: Date = new Date()): TrackingGap[] {
  const gaps: TrackingGap[] = [];

  if (!(db.profile.currentDoseMg > 0)) {
    gaps.push({
      id: 'DOSE',
      title: 'Set your current dose',
      detail: 'Shows on the report so your clinician sees what you’re taking now.',
      cta: 'Set dose ›',
    });
  }

  const hasProfileWeight = db.profile.weight > 0;
  const weightLogs = db.weightEntries.length;
  if (!hasProfileWeight && weightLogs === 0) {
    gaps.push({
      id: 'WEIGHT',
      title: 'Add your weight',
      detail: 'Unlocks protein targets and a weight section on the doctor report.',
      cta: 'Add weight ›',
    });
  } else if (weightLogs < 2) {
    gaps.push({
      id: 'WEIGHT_TREND',
      title: 'Log a second weight',
      detail: 'Two weigh-ins make a real trend for appointments.',
      cta: 'Add weight ›',
    });
  }

  if (db.injections.length === 0) {
    gaps.push({
      id: 'SHOT',
      title: 'Log your first shot',
      detail: 'Injection history and missed/late detection need at least one shot.',
      cta: 'Log shot ›',
    });
  }

  if ((db.sideEffects ?? []).length === 0) {
    gaps.push({
      id: 'SYMPTOMS',
      title: 'Check in on symptoms',
      detail: 'Even “Feeling Great” gives your clinician a weekly picture.',
      cta: 'Open Symptoms ›',
    });
  }

  return gaps;
}

/** True when the report will look thin for a clinician visit. */
export function doctorReportLooksThin(db: ShotdayDb, now: Date = new Date()): boolean {
  return trackingGapsForDoctorReport(db, now).length > 0;
}
