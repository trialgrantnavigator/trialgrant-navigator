import { describe, expect, it } from 'vitest';
import { SUPPRESSION_THRESHOLD, cancerGroupOf, suppressSmall } from './metrics';

describe('cancerGroupOf', () => {
  it('coarsens a free-text diagnosis to a broad organ group', () => {
    expect(cancerGroupOf('Pancreatic Ductal Adenocarcinoma')).toBe('pancreatic');
    expect(cancerGroupOf('Invasive Ductal Carcinoma (Breast)')).toBe('breast');
    expect(cancerGroupOf('Non-Small Cell Lung Cancer')).toBe('lung');
  });

  it('never returns the diagnosis text itself', () => {
    // §4 rec 4: a rare diagnosis plus age and location is a quasi-identifier.
    // Coarsening is what stops that being reassembled from the counters.
    const detailed = 'Stage IV Pancreatic Ductal Adenocarcinoma, moderately differentiated';
    expect(cancerGroupOf(detailed)).toBe('pancreatic');
    expect(cancerGroupOf(detailed)).not.toContain('Stage');
  });

  it('keeps the server’s closed set of groups as organ profiles grow', () => {
    // New organs must map into the twelve groups the server accepts; a finer
    // group for a rarer cancer would be a sharper quasi-identifier.
    expect(cancerGroupOf('Diffuse Large B-Cell Lymphoma')).toBe('leukemia');
    expect(cancerGroupOf('Multiple Myeloma')).toBe('leukemia');
    expect(cancerGroupOf('Hepatocellular Carcinoma')).toBe('other');
    expect(cancerGroupOf('Pleural Mesothelioma')).toBe('other');
  });

  it('falls back to "other" rather than inventing a category', () => {
    expect(cancerGroupOf('Carcinoma of unknown primary')).toBe('other');
    expect(cancerGroupOf('')).toBe('other');
  });
});

describe('suppressSmall', () => {
  it('shows exact counts at or above the threshold', () => {
    expect(suppressSmall(SUPPRESSION_THRESHOLD)).toBe(String(SUPPRESSION_THRESHOLD));
    expect(suppressSmall(42)).toBe('42');
  });

  it('suppresses counts below the threshold', () => {
    for (let n = 1; n < SUPPRESSION_THRESHOLD; n += 1) {
      expect(suppressSmall(n)).toBe(`fewer than ${SUPPRESSION_THRESHOLD}`);
    }
  });

  it('never leaks a small exact figure', () => {
    // The whole point: 1 or 2 searches for a rare group in one country could
    // identify a person, so the exact number must not appear anywhere.
    expect(suppressSmall(1)).not.toContain('1');
    expect(suppressSmall(2)).not.toContain('2');
  });

  it('shows a true zero, which identifies nobody', () => {
    expect(suppressSmall(0)).toBe('0');
  });
});
