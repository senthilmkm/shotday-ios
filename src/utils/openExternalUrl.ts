import { Alert, Linking } from 'react-native';

/**
 * Open an https/app URL. Shows a short Alert when the system cannot open it
 * (instead of a silent `.catch(() => {})`).
 */
export function openExternalUrl(
  url: string,
  opts?: { label?: string; fallbackHint?: string },
): void {
  const label = opts?.label ?? 'link';
  Linking.openURL(url).catch(() => {
    Alert.alert(
      `Couldn’t open ${label}`,
      opts?.fallbackHint ?? 'Check your connection and try again.',
    );
  });
}

/** Open iOS Settings for this app (notifications / permissions). */
export function openSystemSettings(): void {
  Linking.openSettings().catch(() => {
    Alert.alert(
      'Couldn’t open Settings',
      'Open the iOS Settings app, then find Shotday to manage permissions.',
    );
  });
}
