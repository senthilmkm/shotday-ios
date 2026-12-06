import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { sanitizePdfFileName } from './pdfFileName';

/**
 * Render HTML → PDF in cache, then open the native share sheet.
 * Requires a native build that includes expo-print + expo-sharing.
 */
export async function shareHtmlAsPdf(html: string, fileName: string): Promise<void> {
  const safeName = sanitizePdfFileName(fileName);
  const { uri } = await Print.printToFileAsync({ html });

  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    throw new Error('pdf_cache_unavailable');
  }

  const dest = `${cacheDir}${safeName}`;
  const existing = await FileSystem.getInfoAsync(dest);
  if (existing.exists) {
    await FileSystem.deleteAsync(dest, { idempotent: true });
  }
  await FileSystem.copyAsync({ from: uri, to: dest });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('sharing_unavailable');
  }

  await Sharing.shareAsync(dest, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: safeName,
  });
}
