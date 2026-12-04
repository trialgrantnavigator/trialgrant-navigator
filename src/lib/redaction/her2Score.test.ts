import { describe, expect, it } from 'vitest';
import { extractBiomarkers } from './extract';

// HER2 written only as an IHC score was never read (found 2026-10-12 by
// hunch tests): "HER2 IHC 3+" gave no HER2, and "ER negative, PR negative,
// HER2 IHC 1+" was not triple-negative. Standard scoring: 0 and 1+ are
// HER2-negative, 3+ is HER2-positive, 2+ depends on the ISH/FISH result.
const out = (text: string) => extractBiomarkers(text);

describe('HER2 IHC score: negative', () => {
  it.each([
    'HER2: IHC 0',
    'HER2 IHC 1+',
    'HER2 (IHC): 1+',
    'HER2/neu by IHC: score 1+',
    'HER2 IHC 2+, FISH not amplified',
    'HER2 IHC 2+, ISH negative (ratio 1.3)',
  ])('%s', (text) => {
    expect(out(text)).toContain('HER2-negative');
    expect(out(text)).not.toContain('HER2');
  });

  it('makes an ER-/PR- report with HER2 IHC 1+ triple-negative', () => {
    expect(out('ER negative, PR negative, HER2 IHC 1+.')).toContain('triple-negative');
  });
});

describe('HER2 IHC score: positive', () => {
  it.each([
    'HER2 IHC 3+',
    'HER2 3+ by IHC',
    'HER2 IHC 2+, FISH amplified (ratio 3.1)',
  ])('%s', (text) => {
    expect(out(text)).toContain('HER2');
    expect(out(text)).not.toContain('HER2-negative');
  });
});

describe('HER2 IHC score: left blank', () => {
  it.each([
    'HER2 IHC 2+ (equivocal), FISH pending',
    'HER2 IHC 2+',
    // A bare number with no IHC, score or "+" is not a stated result.
    'HER2 0',
    // A score that belongs to the next marker is not HER2's.
    'HER2 testing pending. ER IHC 3+.',
  ])('%s', (text) => {
    expect(out(text)).not.toContain('HER2');
    expect(out(text)).not.toContain('HER2-negative');
  });
});

describe('HER2: unchanged wording', () => {
  it('keeps words and score agreeing', () => {
    // IHC 1+ is HER2-low as well as HER2-negative (2026-12-03).
    expect(out('- HER2 (IHC):                 NEGATIVE (Score 1+)')).toEqual(['HER2-negative', 'HER2-low']);
    expect(out('HER2 positive (IHC 3+)')).toEqual(['HER2']);
  });
});
