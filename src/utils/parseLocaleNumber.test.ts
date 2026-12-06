import { parseLocaleNumber } from './parseLocaleNumber';

describe('parseLocaleNumber', () => {
  it('parses plain integers and decimals', () => {
    expect(parseLocaleNumber('1800')).toBe(1800);
    expect(parseLocaleNumber('72.5')).toBe(72.5);
    expect(parseLocaleNumber('  12  ')).toBe(12);
  });

  it('treats a single comma with 1–2 fraction digits as decimal', () => {
    expect(parseLocaleNumber('72,5')).toBe(72.5);
    expect(parseLocaleNumber('1,50')).toBe(1.5);
  });

  it('strips US thousands commas', () => {
    expect(parseLocaleNumber('1,500')).toBe(1500);
    expect(parseLocaleNumber('1,500.25')).toBe(1500.25);
  });

  it('treats a lone .xxx (3 digits) as EU thousands', () => {
    expect(parseLocaleNumber('1.500')).toBe(1500);
  });

  it('keeps short decimal dots as decimals', () => {
    expect(parseLocaleNumber('1.5')).toBe(1.5);
    expect(parseLocaleNumber('72.25')).toBe(72.25);
  });

  it('handles European thousands + decimal', () => {
    expect(parseLocaleNumber('1.500,25')).toBe(1500.25);
  });

  it('accepts a numeric suffix after the value', () => {
    expect(parseLocaleNumber('350kcal')).toBe(350);
  });

  it('returns NaN for empty or junk', () => {
    expect(Number.isNaN(parseLocaleNumber(''))).toBe(true);
    expect(Number.isNaN(parseLocaleNumber('abc'))).toBe(true);
  });

  it('preserves a leading minus', () => {
    expect(parseLocaleNumber('-2,5')).toBe(-2.5);
  });
});
