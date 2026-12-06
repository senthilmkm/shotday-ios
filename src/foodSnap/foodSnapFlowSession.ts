/**
 * In-memory flag: Food Snap UI is active on Fuel.
 * Home uses this mutex so FirstShotTrial / reminders / review
 * sheets never stack over an in-progress Snap flow (§21.5).
 */

let active = false;

export function setFoodSnapFlowActive(next: boolean): void {
  active = next;
}

export function isFoodSnapFlowActive(): boolean {
  return active;
}
