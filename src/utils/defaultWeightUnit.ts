import type { WeightUnit } from '../types/domain';

const IMPERIAL_REGIONS = new Set(['US', 'LR', 'MM']);

/**
 * Picks a sensible default weight unit from the device locale:
 *   - US (and LR/MM) → 'LB'
 *   - UK, Australia, Canada, EU, and rest of world → 'KG'
 *   - Missing/ambiguous region → 'LB'
 */
export function defaultWeightUnitForLocale(localeOverride?: string): WeightUnit {
  try {
    const locale =
      localeOverride ?? Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    const parts = locale.replace(/_/g, '-').split('-');
    // Look for a 2-letter uppercase region subtag (e.g. en-GB, en-AU, fr-FR, en-Latn-CA)
    const region = parts
      .slice(1)
      .find((part) => /^[A-Za-z]{2}$/.test(part))
      ?.toUpperCase();
    if (!region) return 'LB';
    return IMPERIAL_REGIONS.has(region) ? 'LB' : 'KG';
  } catch {
    return 'LB';
  }
}
