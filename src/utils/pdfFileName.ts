export function sanitizePdfFileName(name: string): string {
  const base = name.trim().replace(/\.pdf$/i, '');
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const safe = cleaned.length > 0 ? cleaned : 'Shotday-export';
  return `${safe}.pdf`;
}
