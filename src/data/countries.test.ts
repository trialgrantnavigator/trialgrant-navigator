import { describe, expect, it } from 'vitest';
import { COUNTRIES, OFFERED_COUNTRIES, isOfferedCountry } from './countries';
import { extractCountry } from '@/lib/redaction/extract';

describe('US only at launch (2026-12-07)', () => {
  it('offers only the United States', () => {
    expect(OFFERED_COUNTRIES.map(([name]) => name)).toEqual(['United States']);
    expect(isOfferedCountry('United States')).toBe(true);
    expect(isOfferedCountry('Ireland')).toBe(false);
  });

  it('still recognizes other countries in text, so the person can be told', () => {
    expect(COUNTRIES.length).toBeGreaterThan(OFFERED_COUNTRIES.length);
    expect(extractCountry('Patient is from Dublin, Ireland.')).toBe('Ireland');
  });
});
