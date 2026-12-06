import type { RefillHistoryEntry, RefillSchedule, ShotdayDb } from '../types/domain';
import { dateOnly } from './dateMath';
import { defaultDosesPerPen } from './refill';

function pushHistory(
  history: RefillHistoryEntry[],
  entry: Omit<RefillHistoryEntry, 'id'>,
  suffix: string,
): RefillHistoryEntry[] {
  return [
    ...history,
    {
      id: `refill-${Date.now()}-${suffix}`,
      type: entry.type,
      loggedAt: entry.loggedAt,
      dosesPerPen: entry.dosesPerPen,
      lastFilledAt: entry.lastFilledAt,
      note: entry.note,
    },
  ];
}

/**
 * First-time setup or edit of doses-per-pen / last-filled.
 * Returns null when inputs are invalid (caller shows the Alert).
 */
export function applyRefillSetup(
  db: ShotdayDb,
  input: { dosesPerPen: number; filledDate: Date; now?: Date },
): ShotdayDb | null {
  const dosesPerPen = Math.round(input.dosesPerPen);
  if (!Number.isFinite(dosesPerPen) || dosesPerPen <= 0) return null;
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const lastFilledAt = dateOnly(input.filledDate).toISOString();
  const prior = db.refill;
  const nextRefill: RefillSchedule = {
    dosesPerPen,
    lastFilledAt,
    refillRequested: prior?.refillRequested ?? false,
  };

  let refillHistory = [...db.refillHistory];
  if (!prior) {
    refillHistory = pushHistory(
      refillHistory,
      {
        type: 'SETUP',
        loggedAt: nowIso,
        dosesPerPen,
        lastFilledAt,
      },
      'setup',
    );
  } else {
    if (prior.lastFilledAt !== lastFilledAt) {
      refillHistory = pushHistory(
        refillHistory,
        {
          type: 'LAST_FILLED_CHANGED',
          loggedAt: nowIso,
          dosesPerPen,
          lastFilledAt,
        },
        'last-filled',
      );
    }
    if (prior.dosesPerPen !== dosesPerPen) {
      refillHistory = pushHistory(
        refillHistory,
        {
          type: 'CONFIG_CHANGED',
          loggedAt: nowIso,
          dosesPerPen,
          lastFilledAt,
        },
        'config',
      );
    }
  }

  return {
    ...db,
    refill: nextRefill,
    refillHistory,
  };
}

/** Toggle “Refill requested” — only when tracking is already configured. */
export function applyRefillRequested(db: ShotdayDb, requested: boolean, now: Date = new Date()): ShotdayDb {
  if (!db.refill) return db;
  if (db.refill.refillRequested === requested) return db;
  const next: ShotdayDb = {
    ...db,
    refill: { ...db.refill, refillRequested: requested },
  };
  if (requested) {
    next.refillHistory = pushHistory(
      db.refillHistory,
      {
        type: 'REQUESTED',
        loggedAt: now.toISOString(),
        dosesPerPen: db.refill.dosesPerPen,
        lastFilledAt: db.refill.lastFilledAt,
      },
      'requested',
    );
  }
  return next;
}

/**
 * Mark refill picked up — resets count to a full pen starting today.
 * Uses `dosesPerPenOverride` when the form has a valid pending value.
 */
export function applyRefillPickedUp(
  db: ShotdayDb,
  input: { dosesPerPenOverride?: number; now?: Date } = {},
): ShotdayDb {
  const now = input.now ?? new Date();
  const pickedUpDayIso = dateOnly(now).toISOString();
  const fromForm =
    input.dosesPerPenOverride != null &&
    Number.isFinite(input.dosesPerPenOverride) &&
    input.dosesPerPenOverride > 0
      ? Math.round(input.dosesPerPenOverride)
      : null;
  const dosesPerPen =
    fromForm ?? db.refill?.dosesPerPen ?? defaultDosesPerPen(db.profile.drug);

  return {
    ...db,
    refill: {
      dosesPerPen,
      lastFilledAt: pickedUpDayIso,
      refillRequested: false,
    },
    refillHistory: pushHistory(
      db.refillHistory,
      {
        type: 'PICKED_UP',
        loggedAt: now.toISOString(),
        dosesPerPen,
        lastFilledAt: pickedUpDayIso,
      },
      'picked-up',
    ),
  };
}

/** Disable refill tracking (clears schedule; keeps history for exports). */
export function applyRefillDisabled(db: ShotdayDb): ShotdayDb {
  if (!db.refill) return db;
  return { ...db, refill: null };
}
