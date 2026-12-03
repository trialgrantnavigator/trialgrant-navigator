import { describe, expect, it } from 'vitest';
import { suggestCompletion } from './inlineComplete';

const OPTIONS = ['Pancreatic Cancer', 'Prostate Cancer', 'Lung Cancer'];

describe('suggestCompletion', () => {
  it('completes a partial, case-insensitive prefix', () => {
    expect(suggestCompletion('panc', OPTIONS)).toBe('Pancreatic Cancer');
    expect(suggestCompletion('PANC', OPTIONS)).toBe('Pancreatic Cancer');
    expect(suggestCompletion('Pan', OPTIONS)).toBe('Pancreatic Cancer');
  });

  it('returns null for an empty prefix -- nothing to complete against', () => {
    expect(suggestCompletion('', OPTIONS)).toBeNull();
  });

  it('returns null once the typed text already matches an option exactly', () => {
    expect(suggestCompletion('Pancreatic Cancer', OPTIONS)).toBeNull();
    expect(suggestCompletion('pancreatic cancer', OPTIONS)).toBeNull();
  });

  it('returns null for a prefix no option starts with', () => {
    expect(suggestCompletion('xyz', OPTIONS)).toBeNull();
  });

  // "Pancreatic" and "Prostate" both start with "P" -- the ambiguous prefix
  // must resolve to one option, not throw or return something unmatched.
  it('resolves an ambiguous prefix to one option deterministically', () => {
    const result = suggestCompletion('P', OPTIONS);
    expect(OPTIONS).toContain(result);
  });

  it('is stable: the same prefix always resolves to the same option', () => {
    const results = new Set(Array.from({ length: 5 }, () => suggestCompletion('P', OPTIONS)));
    expect(results.size).toBe(1);
  });
});
