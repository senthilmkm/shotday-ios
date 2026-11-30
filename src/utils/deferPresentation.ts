/**
 * Defer the next Modal / Alert / Share presentation until the current
 * UIKit dismissal finishes. Nested Alert.alert or Modal→Modal in the
 * same tick is often silently dropped on iOS.
 */
export function deferPresentation(fn: () => void, ms = 350): void {
  setTimeout(fn, ms);
}
