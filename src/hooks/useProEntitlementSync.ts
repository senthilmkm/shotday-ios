import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { syncProEntitlement } from '../iap/iap';
import { useShotdayDb } from './useShotdayDb';

/**
 * Keep local `profile.proUntil` aligned with RevenueCat after launch and
 * when returning to foreground — so an active Apple subscription isn't
 * lost when the local stamp expires or was never written on an old build.
 */
export function useProEntitlementSync(): void {
  const { hydrated, updateDb } = useShotdayDb();
  const syncing = useRef(false);

  useEffect(() => {
    if (!hydrated) return;

    const run = async (): Promise<void> => {
      if (syncing.current) return;
      syncing.current = true;
      try {
        const result = await syncProEntitlement();
        if (result.success && result.proUntil) {
          updateDb((prev) => {
            if (prev.profile.proUntil === result.proUntil) return prev;
            return {
              ...prev,
              profile: { ...prev.profile, proUntil: result.proUntil },
            };
          });
        }
      } finally {
        syncing.current = false;
      }
    };

    void run();

    const onChange = (state: AppStateStatus): void => {
      if (state === 'active') void run();
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [hydrated, updateDb]);
}
