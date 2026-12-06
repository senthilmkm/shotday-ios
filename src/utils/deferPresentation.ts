import { InteractionManager, Platform } from 'react-native';

/**
 * Defer the next Modal / Alert / ActionSheet / Share / navigate until the
 * current UIKit dismissal finishes. Nested presentations in the same tick
 * are often silently dropped — or blank the window — on iOS.
 *
 * Returns a cancel function for unmount / superseding schedules.
 */
export function deferPresentation(fn: () => void, ms?: number): () => void {
  const delay = ms ?? (Platform.OS === 'ios' ? 400 : 0);
  let cancelled = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const task = InteractionManager.runAfterInteractions(() => {
    if (cancelled) return;
    if (delay <= 0) {
      fn();
      return;
    }
    timeoutId = setTimeout(() => {
      timeoutId = null;
      if (!cancelled) fn();
    }, delay);
  });

  return () => {
    cancelled = true;
    const cancelable = task as { cancel?: () => void } | null;
    cancelable?.cancel?.();
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };
}
