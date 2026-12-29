import { defaultWeightUnitForLocale } from './defaultWeightUnit';

describe('defaultWeightUnitForLocale', () => {
  it('defaults to LB for US', () => {
    expect(defaultWeightUnitForLocale('en-US')).toBe('LB');
    expect(defaultWeightUnitForLocale('es_US')).toBe('LB');
  });

  it('defaults to KG for UK, Australia, Canada, and EU', () => {
    expect(defaultWeightUnitForLocale('en-GB')).toBe('KG');
    expect(defaultWeightUnitForLocale('en-AU')).toBe('KG');
    expect(defaultWeightUnitForLocale('en-CA')).toBe('KG');
    expect(defaultWeightUnitForLocale('fr-CA')).toBe('KG');
    expect(defaultWeightUnitForLocale('de-DE')).toBe('KG');
    expect(defaultWeightUnitForLocale('fr-FR')).toBe('KG');
    expect(defaultWeightUnitForLocale('nl-NL')).toBe('KG');
  });

  it('falls back to LB when no region subtag is present', () => {
    expect(defaultWeightUnitForLocale('en')).toBe('LB');
    expect(defaultWeightUnitForLocale('')).toBe('LB');
  });
});
