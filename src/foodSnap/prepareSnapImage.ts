/**
 * Compress + size-guard meal photos before posting to the Shotday proxy.
 * Server cap is 10MB base64 length; we stay under a safer client budget.
 */

import * as ImageManipulator from 'expo-image-manipulator';

/** Match proxy 413 gate with headroom for JSON overhead. */
export const MAX_SNAP_BASE64_CHARS = 8 * 1024 * 1024;

export type PrepareSnapImageInput = {
  uri: string;
  /** Picker-provided base64 (no data: prefix). Used when already small enough. */
  base64?: string | null;
  width?: number | null;
  height?: number | null;
};

export type PrepareSnapImageResult =
  | { ok: true; base64: string }
  | { ok: false; reason: 'TOO_LARGE' | 'READ_FAILED' };

function stripDataUrl(raw: string): string {
  const m = raw.match(/^data:image\/[a-zA-Z+]+;base64,(.+)$/);
  return m?.[1] ? m[1] : raw;
}

async function manipulateToBase64(
  uri: string,
  maxWidth: number,
  compress: number,
): Promise<string | null> {
  try {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: maxWidth } }],
      {
        compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    return result.base64 ? stripDataUrl(result.base64) : null;
  } catch {
    return null;
  }
}

/**
 * Returns JPEG base64 under MAX_SNAP_BASE64_CHARS, or a typed failure.
 * Tries picker base64 first, then progressive resize/compress passes.
 */
export async function prepareSnapImage(
  input: PrepareSnapImageInput,
): Promise<PrepareSnapImageResult> {
  const existing = input.base64 ? stripDataUrl(input.base64) : '';
  if (existing && existing.length <= MAX_SNAP_BASE64_CHARS) {
    return { ok: true, base64: existing };
  }

  if (!input.uri) {
    return { ok: false, reason: existing ? 'TOO_LARGE' : 'READ_FAILED' };
  }

  const passes: Array<{ maxWidth: number; compress: number }> = [
    { maxWidth: 1280, compress: 0.7 },
    { maxWidth: 1024, compress: 0.55 },
    { maxWidth: 800, compress: 0.4 },
    { maxWidth: 640, compress: 0.3 },
  ];

  for (const pass of passes) {
    const base64 = await manipulateToBase64(input.uri, pass.maxWidth, pass.compress);
    if (!base64) continue;
    if (base64.length <= MAX_SNAP_BASE64_CHARS) {
      return { ok: true, base64 };
    }
  }

  return { ok: false, reason: 'TOO_LARGE' };
}
