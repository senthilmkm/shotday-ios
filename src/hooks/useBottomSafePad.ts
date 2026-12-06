import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Bottom padding so sheet/footer actions clear the home indicator on every iPhone.
 * `extra` is the visual gap above the safe inset (default 16).
 */
export function useBottomSafePad(extra = 16): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 8) + extra;
}
