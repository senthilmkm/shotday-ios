import {
  FALLBACK_MONTHLY_PRICE_STRING,
  FALLBACK_MONTHLY_USD,
  FALLBACK_YEARLY_PRICE_STRING,
  FALLBACK_YEARLY_USD,
  formatPriceSummary,
  GENERIC_PRICE_SUMMARY,
  parsePriceAmount,
  PRO_PRICE_SUMMARY,
  savingsLabelForProducts,
  yearlySavingsLabel,
  yearlySavingsPercent,
} from './pricing';

describe('locked price copy', () => {
  it('exposes $9.99/month or $34.99/year', () => {
    expect(FALLBACK_MONTHLY_PRICE_STRING).toBe('$9.99');
    expect(FALLBACK_YEARLY_PRICE_STRING).toBe('$34.99');
    expect(PRO_PRICE_SUMMARY).toBe('$9.99/month or $34.99/year');
  });
});

describe('parsePriceAmount', () => {
  it('parses USD display strings', () => {
    expect(parsePriceAmount('$9.99')).toBe(9.99);
    expect(parsePriceAmount('$34.99')).toBe(34.99);
    expect(parsePriceAmount('US$9.99')).toBe(9.99);
  });

  it('returns null for garbage', () => {
    expect(parsePriceAmount('')).toBeNull();
    expect(parsePriceAmount('free')).toBeNull();
  });
});

describe('yearlySavingsPercent', () => {
  it('computes 71% for locked 1.1.0 prices ($9.99 / $34.99)', () => {
    // 9.99 * 12 = 119.88; 1 - 34.99/119.88 ≈ 0.7081 → 71
    expect(yearlySavingsPercent(FALLBACK_MONTHLY_USD, FALLBACK_YEARLY_USD)).toBe(71);
    expect(yearlySavingsLabel(FALLBACK_MONTHLY_USD, FALLBACK_YEARLY_USD)).toBe('Save 71%');
  });

  it('returns null when yearly is not a savings', () => {
    expect(yearlySavingsPercent(9.99, 200)).toBeNull();
    expect(yearlySavingsPercent(0, 34.99)).toBeNull();
  });
});

describe('savingsLabelForProducts', () => {
  it('uses fallback price strings when numeric prices omitted', () => {
    expect(savingsLabelForProducts('$9.99', '$34.99')).toBe('Save 71%');
  });

  it('prefers numeric StoreKit prices when provided', () => {
    expect(savingsLabelForProducts('$9.99', '$34.99', 9.99, 34.99)).toBe('Save 71%');
  });
});

describe('formatPriceSummary', () => {
  it('formats live localized prices when available', () => {
    expect(formatPriceSummary('$9.99', '$29.99')).toBe('$9.99/month or $29.99/year');
    expect(formatPriceSummary('₺209.99', '₺999.99')).toBe('₺209.99/month or ₺999.99/year');
  });

  it('handles single-plan availability', () => {
    expect(formatPriceSummary(null, '$29.99')).toBe('$29.99/year');
    expect(formatPriceSummary('$9.99', null)).toBe('$9.99/month');
  });

  it('returns price-agnostic fallback when no live prices are loaded', () => {
    expect(formatPriceSummary(null, null)).toBe(GENERIC_PRICE_SUMMARY);
  });
});
