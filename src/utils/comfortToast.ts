/**
 * In-memory one-shot toast message for Home after logging elsewhere.
 * Not persisted — survives only until Home consumes it.
 */

let pending: string | null = null;

export function queueComfortToast(message: string): void {
  pending = message;
}

export function consumeComfortToast(): string | null {
  const msg = pending;
  pending = null;
  return msg;
}
