/** The results line on what was and wasn't health-checked (Muse test, 2026-11-06). */

import { describe, expect, it } from 'vitest';
import { STRINGS } from '@/ui/strings';
import { healthCoverage } from './healthCoverage';

describe('healthCoverage', () => {
  it('says which details the search had', () => {
    expect(healthCoverage(undefined)).toBe('none');
    expect(healthCoverage({ hiv: false, ejectionFraction: null })).toBe('none');
    expect(healthCoverage({ hiv: true, ejectionFraction: null })).toBe('hiv');
    expect(healthCoverage({ hiv: false, ejectionFraction: 40 })).toBe('heart');
    expect(healthCoverage({ hiv: true, ejectionFraction: 40 })).toBe('both');
  });

  it('has a line for each in both languages, and never implies anyone qualifies', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const key of ['none', 'hiv', 'heart', 'both'] as const) {
        expect(STRINGS[lang].healthCoverageNote[key].length).toBeGreaterThan(30);
        expect(STRINGS[lang].healthCoverageNote[key]).not.toMatch(/qualif|eligible|elegible/i);
      }
    }
  });
});
