import { Alert, Share } from 'react-native';

/**
 * Open the system share sheet for a text payload.
 * Returns true when the sheet completed without throwing.
 * On iOS, user cancel typically resolves (not rejects) — we only Alert on real failures.
 */
export async function sharePlainText(
  message: string,
  title?: string,
): Promise<boolean> {
  try {
    await Share.share({
      message,
      ...(title ? { title } : {}),
    });
    return true;
  } catch {
    Alert.alert('Couldn’t share', 'Try again in a moment.');
    return false;
  }
}
