import { describe, expect, it } from 'vitest';
import { extractBiomarkers } from './extract';

// Found 2026-10-08 writing beta sample profiles: clauses were split on
// commas and semicolons only, so a negative result in one sentence threw
// away every positive finding in the next sentence on the same line.
describe('a negative result in one sentence does not erase the next sentence', () => {
  it('keeps BRCA1 after "HER2 negative."', () => {
    expect(extractBiomarkers('Biomarkers: ER negative, PR negative, HER2 negative. BRCA1 mutation.')).toContain('BRCA1');
  });

  it('keeps PIK3CA after "HER2 negative."', () => {
    expect(extractBiomarkers('Biomarkers: ER positive, PR positive, HER2 negative. PIK3CA mutation.')).toContain('PIK3CA');
  });

  it('keeps HER2-positive before "ER negative."', () => {
    expect(extractBiomarkers('Biomarkers: HER2 positive (IHC 3+). ER negative.')).toContain('HER2');
  });

  it('still reads a negative result as negative', () => {
    expect(extractBiomarkers('Biomarkers: HER2 negative. ER positive.')).not.toContain('HER2');
  });

  it('does not split inside a decimal or a protein change', () => {
    expect(extractBiomarkers('KRAS p.G12D mutation detected, VAF 12.5%.')).toEqual(['KRAS G12D']);
  });
});
