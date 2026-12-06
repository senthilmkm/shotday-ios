/**
 * Parse a user-typed number that may use `.` or `,` as decimal / thousands
 * separators (US `1,500.5` / EU `1.500,5` / simple `72,5`).
 *
 * Returns NaN when the string is empty or not a finite number.
 */
export function parseLocaleNumber(raw: string): number {
  let t = raw.trim().replace(/\s/g, '').replace(/^\+/,'');
  if (t.length === 0) return Number.NaN;

  const negative = t.startsWith('-');
  if (negative) t = t.slice(1);
  if (t.length === 0) return Number.NaN;

  const lastComma = t.lastIndexOf(',');
  const lastDot = t.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      // 1.234,56 → European
      t = t.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56 → US
      t = t.replace(/,/g, '');
    }
  } else if (lastComma >= 0) {
    const parts = t.split(',');
    if (parts.length === 2 && parts[1]!.length > 0 && parts[1]!.length <= 2) {
      // 72,5 or 1,50 → decimal comma
      t = `${parts[0]}.${parts[1]}`;
    } else {
      // 1,500 or 1,500,000 → thousands
      t = t.replace(/,/g, '');
    }
  } else if ((t.match(/\./g) ?? []).length > 1) {
    // 1.500.000 / 1.500.5 — last segment is fractional
    const parts = t.split('.');
    const frac = parts.pop()!;
    t = `${parts.join('')}.${frac}`;
  } else if (lastDot >= 0) {
    const parts = t.split('.');
    // Single dot with exactly 3 trailing digits → EU thousands (1.500 → 1500),
    // not a US decimal with trailing zeros (users type 1.5 for that).
    if (parts.length === 2 && parts[1]!.length === 3 && /^\d+$/.test(parts[1]!)) {
      t = parts.join('');
    }
  }

  // Strip any leftover non-numeric junk after a valid prefix (e.g. "350kcal")
  const match = /^(\d+(?:\.\d+)?)/.exec(t);
  if (!match) return Number.NaN;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return Number.NaN;
  return negative ? -n : n;
}
