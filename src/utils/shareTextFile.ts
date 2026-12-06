import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { sanitizeExportFileName } from './exportFileName';

/**
 * Write a text payload to cache and open the native share sheet as a real
 * file (so Save to Files keeps .csv / .json). Share.share({ message }) only
 * shares inline text and often loses the extension.
 */
export async function shareTextFile(
  contents: string,
  fileName: string,
  mimeType: string,
): Promise<void> {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    throw new Error('export_cache_unavailable');
  }

  const safeName = sanitizeExportFileName(fileName);
  const dest = `${cacheDir}${safeName}`;
  const existing = await FileSystem.getInfoAsync(dest);
  if (existing.exists) {
    await FileSystem.deleteAsync(dest, { idempotent: true });
  }

  await FileSystem.writeAsStringAsync(dest, contents, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('sharing_unavailable');
  }

  await Sharing.shareAsync(dest, {
    mimeType,
    dialogTitle: safeName,
  });
}
