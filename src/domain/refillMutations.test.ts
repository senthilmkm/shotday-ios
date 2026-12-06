import { EMPTY_DB, type ShotdayDb } from '../types/domain';
import { refillStatus } from './refill';
import {
  applyRefillDisabled,
  applyRefillPickedUp,
  applyRefillRequested,
  applyRefillSetup,
} from './refillMutations';

function db(over: Partial<ShotdayDb> = {}): ShotdayDb {
  return JSON.parse(JSON.stringify({ ...EMPTY_DB, ...over })) as ShotdayDb;
}

const filled = new Date('2026-06-01T15:30:00.000Z');
const now = new Date('2026-06-20T12:00:00.000Z');

describe('applyRefillSetup', () => {
  it('rejects non-positive doses', () => {
    expect(applyRefillSetup(db(), { dosesPerPen: 0, filledDate: filled, now })).toBeNull();
    expect(applyRefillSetup(db(), { dosesPerPen: -2, filledDate: filled, now })).toBeNull();
    expect(applyRefillSetup(db(), { dosesPerPen: NaN, filledDate: filled, now })).toBeNull();
  });

  it('first-time setup writes SETUP history and full schedule', () => {
    const next = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now });
    expect(next).not.toBeNull();
    expect(next!.refill).toEqual({
      dosesPerPen: 4,
      lastFilledAt: expect.stringMatching(/^2026-06-01/),
      refillRequested: false,
    });
    expect(next!.refillHistory).toHaveLength(1);
    expect(next!.refillHistory[0]?.type).toBe('SETUP');
    expect(refillStatus(next!.refill, [], now).unconfigured).toBe(false);
    expect(refillStatus(next!.refill, [], now).dosesRemaining).toBe(4);
  });

  it('uses Date.now when now is omitted', () => {
    const next = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled });
    expect(next?.refillHistory[0]?.loggedAt).toEqual(expect.any(String));
  });

  it('edit last-filled and doses appends both history types', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const later = new Date('2026-06-10T08:00:00.000Z');
    const next = applyRefillSetup(configured, {
      dosesPerPen: 2,
      filledDate: later,
      now: new Date('2026-06-21T12:00:00.000Z'),
    })!;
    expect(next.refill?.dosesPerPen).toBe(2);
    expect(next.refillHistory.map((e) => e.type)).toEqual([
      'SETUP',
      'LAST_FILLED_CHANGED',
      'CONFIG_CHANGED',
    ]);
  });

  it('no-op edit does not spam history', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const next = applyRefillSetup(configured, {
      dosesPerPen: 4,
      filledDate: new Date(configured.refill!.lastFilledAt),
      now: new Date('2026-06-22T12:00:00.000Z'),
    })!;
    expect(next.refillHistory).toHaveLength(1);
  });

  it('preserves refillRequested across setup edits', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const requested = applyRefillRequested(configured, true, now);
    const next = applyRefillSetup(requested, {
      dosesPerPen: 4,
      filledDate: filled,
      now: new Date('2026-06-22T12:00:00.000Z'),
    })!;
    expect(next.refill?.refillRequested).toBe(true);
  });
});

describe('applyRefillRequested', () => {
  it('no-ops when unconfigured', () => {
    const start = db();
    expect(applyRefillRequested(start, true, now)).toBe(start);
  });

  it('turns on and records REQUESTED', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const next = applyRefillRequested(configured, true, now);
    expect(next.refill?.refillRequested).toBe(true);
    expect(next.refillHistory.at(-1)?.type).toBe('REQUESTED');
  });

  it('defaults now when omitted on request toggle', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const next = applyRefillRequested(configured, true);
    expect(next.refill?.refillRequested).toBe(true);
  });

  it('turns off without a history row', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const on = applyRefillRequested(configured, true, now);
    const off = applyRefillRequested(on, false, now);
    expect(off.refill?.refillRequested).toBe(false);
    expect(off.refillHistory.filter((e) => e.type === 'REQUESTED')).toHaveLength(1);
  });

  it('no-ops when already in the requested state', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const on = applyRefillRequested(configured, true, now);
    expect(applyRefillRequested(on, true, now)).toBe(on);
  });
});

describe('applyRefillPickedUp', () => {
  it('resets to a full pen and clears refillRequested', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const requested = applyRefillRequested(configured, true, now);
    const withShots: ShotdayDb = {
      ...requested,
      injections: [
        {
          id: 'i1',
          takenAt: '2026-06-08T09:00:00.000Z',
          zone: 'BELLY_UL',
          doseMg: 0.5,
        },
        {
          id: 'i2',
          takenAt: '2026-06-15T09:00:00.000Z',
          zone: 'BELLY_UR',
          doseMg: 0.5,
        },
        {
          id: 'i3',
          takenAt: '2026-06-22T09:00:00.000Z',
          zone: 'THIGH_L',
          doseMg: 0.5,
        },
      ],
    };
    expect(refillStatus(withShots.refill, withShots.injections, now).alertLevel).toBe('INFO');

    const picked = applyRefillPickedUp(withShots, { now: new Date('2026-06-23T10:00:00.000Z') });
    expect(picked.refill?.refillRequested).toBe(false);
    expect(picked.refillHistory.at(-1)?.type).toBe('PICKED_UP');
    const status = refillStatus(picked.refill, withShots.injections, new Date('2026-06-23T10:00:00.000Z'));
    // Shots before today's fill day no longer count against the new pen.
    expect(status.dosesRemaining).toBe(4);
    expect(status.alertLevel).toBe('NONE');
  });

  it('honors a valid dosesPerPen override from the form', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const picked = applyRefillPickedUp(configured, {
      dosesPerPenOverride: 1,
      now: new Date('2026-06-23T10:00:00.000Z'),
    });
    expect(picked.refill?.dosesPerPen).toBe(1);
  });

  it('ignores invalid form overrides and keeps configured pen size', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    for (const bad of [0, -1, NaN]) {
      const picked = applyRefillPickedUp(configured, {
        dosesPerPenOverride: bad,
        now: new Date('2026-06-23T10:00:00.000Z'),
      });
      expect(picked.refill?.dosesPerPen).toBe(4);
    }
  });

  it('falls back to drug default when unconfigured and no override', () => {
    const picked = applyRefillPickedUp(db({ profile: { ...EMPTY_DB.profile, drug: 'ZEPBOUND' } }), {
      now: new Date('2026-06-23T10:00:00.000Z'),
    });
    expect(picked.refill?.dosesPerPen).toBe(1);
  });

  it('accepts empty options and defaults now', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const picked = applyRefillPickedUp(configured);
    expect(picked.refill?.dosesPerPen).toBe(4);
    expect(picked.refill?.refillRequested).toBe(false);
  });
});

describe('applyRefillDisabled', () => {
  it('clears schedule and keeps history', () => {
    const configured = applyRefillSetup(db(), { dosesPerPen: 4, filledDate: filled, now })!;
    const next = applyRefillDisabled(configured);
    expect(next.refill).toBeNull();
    expect(next.refillHistory).toHaveLength(1);
    expect(refillStatus(next.refill, [], now).unconfigured).toBe(true);
  });

  it('no-ops when already disabled', () => {
    const start = db();
    expect(applyRefillDisabled(start)).toBe(start);
  });
});
