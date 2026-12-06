/** Keep a safe basename and required extension (.csv / .json / …). */
export function sanitizeExportFileName(name: string): string {
  const trimmed = name.trim();
  const extMatch = trimmed.match(/(\.[a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1]!.toLowerCase() : '';
  const base = ext ? trimmed.slice(0, -ext.length) : trimmed;
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const safe = cleaned.length > 0 ? cleaned : 'Shotday-export';
  return `${safe}${ext || '.txt'}`;
}
