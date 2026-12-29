/**
 * Subscription price helpers — keep ASC / fallbacks / Paywall save-% in sync.
 *
 * Locked 1.1.0 USD defaults: $9.99/mo · $34.99/yr
 * Save % = round(100 * (1 - yearly / (monthly * 12)))
 *   → 9.99×12=119.88 → (1 - 34.99/119.88) ≈ 70.81% → **71%**
 */

export const FALLBACK_MONTHLY_USD = 9.99;
export const FALLBACK_YEARLY_USD = 34.99;

/** Pre-formatted USD strings for fallbacks and non-StoreKit copy. */
export const FALLBACK_MONTHLY_PRICE_STRING = `$${FALLBACK_MONTHLY_USD.toFixed(2)}`;
export const FALLBACK_YEARLY_PRICE_STRING = `$${FALLBACK_YEARLY_USD.toFixed(2)}`;

/**
 * Locked marketing line for surfaces outside live StoreKit prices
 * (Home, Settings, trial sheet, Welcome). Keep in sync with ASC.
 */
export const PRO_PRICE_SUMMARY = `${FALLBACK_MONTHLY_PRICE_STRING}/month or ${FALLBACK_YEARLY_PRICE_STRING}/year`;

export const GENERIC_PRICE_SUMMARY = 'monthly or annual plans via Apple';

/**
 * Formats a localized price summary from live StoreKit products
 * (e.g. "$9.99/month or $29.99/year" or "₺209.99/month or ₺999.99/year").
 * Returns `GENERIC_PRICE_SUMMARY` when live prices are unavailable.
 */
export function formatPriceSummary(
  monthlyPriceString?: string | null,
  yearlyPriceString?: string | null,
): string {
  const parts: string[] = [];
  if (monthlyPriceString) parts.push(`${monthlyPriceString}/month`);
  if (yearlyPriceString) parts.push(`${yearlyPriceString}/year`);
  return parts.length > 0 ? parts.join(' or ') : GENERIC_PRICE_SUMMARY;
}

/** Parse a display price like "$9.99" / "US$34.99" into a number. */
export function parsePriceAmount(priceString: string): number | null {
  const cleaned = priceString.replace(/,/g, '');
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match?.[1]) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Percent saved by paying yearly vs twelve monthly charges.
 * Returns null when inputs are invalid or yearly is not cheaper.
 */
export function yearlySavingsPercent(monthlyPrice: number, yearlyPrice: number): number | null {
  if (!(monthlyPrice > 0) || !(yearlyPrice > 0)) return null;
  const yearOfMonthly = monthlyPrice * 12;
  if (yearlyPrice >= yearOfMonthly) return null;
  return Math.round((1 - yearlyPrice / yearOfMonthly) * 100);
}

/** Short Paywall / marketing label, e.g. "Save 71%". */
export function yearlySavingsLabel(monthlyPrice: number, yearlyPrice: number): string | null {
  const pct = yearlySavingsPercent(monthlyPrice, yearlyPrice);
  if (pct == null || pct <= 0) return null;
  return `Save ${pct}%`;
}

export function savingsLabelForProducts(
  monthlyPriceString: string | null | undefined,
  yearlyPriceString: string | null | undefined,
  monthlyPrice?: number | null,
  yearlyPrice?: number | null,
): string | null {
  const monthly =
    monthlyPrice != null && monthlyPrice > 0
      ? monthlyPrice
      : parsePriceAmount(monthlyPriceString ?? '');
  const yearly =
    yearlyPrice != null && yearlyPrice > 0
      ? yearlyPrice
      : parsePriceAmount(yearlyPriceString ?? '');
  if (monthly == null || yearly == null) return null;
  return yearlySavingsLabel(monthly, yearly);
}
