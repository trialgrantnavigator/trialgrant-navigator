import { describe, expect, it } from 'vitest';
import { cleanBetaFeedback, cleanBetaSearch } from './betaFeedback';

describe('beta feedback: only what the form allows is stored', () => {
  it('keeps answers, note, name, sample and result ids', () => {
    expect(cleanBetaFeedback({
      relevant: 'some', costHelp: 'yes', note: '  The 2nd trial looked off.  ', name: 'Pat',
      sampleId: 'lung-egfr', sample: { cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', age: 58, country: 'United States', location: 'Houston, TX' },
      trialIds: ['NCT01234567', 'NCT01234567', 'NCI-2024-00001'], programIds: ['acs_hope_lodge'], aiRanked: true, language: 'en',
    })).toEqual({
      relevant: 'some', costHelp: 'yes', note: 'The 2nd trial looked off.', name: 'Pat',
      sampleId: 'lung-egfr', sample: { cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', age: 58, country: 'United States', location: 'Houston, TX' },
      trialIds: ['NCT01234567', 'NCI-2024-00001'], programIds: ['acs_hope_lodge'], aiRanked: true, language: 'en', searchId: null,
    });
  });

  it('drops a profile that did not come from a sample', () => {
    const out = cleanBetaFeedback({ relevant: 'yes', sample: { cancerType: 'X', stage: '', age: 40, country: 'US', location: 'Y' } });
    expect(out?.sample).toBeNull();
    expect(out?.sampleId).toBeNull();
  });

  it('ignores unknown answers and fields, and caps lengths', () => {
    const out = cleanBetaFeedback({ relevant: 'definitely', note: 'x'.repeat(5000), name: 'y'.repeat(200), report: 'full report text', trialIds: ['<script>'] });
    expect(out).not.toHaveProperty('relevant');
    expect(out).toMatchObject({ trialIds: [] });
    expect(out?.note).toHaveLength(2000);
    expect(out?.name).toHaveLength(60);
    expect(out).not.toHaveProperty('report');
  });

  it('leaves an unanswered question out entirely: Firestore rejects undefined (live, 2026-10-09)', () => {
    const out = cleanBetaFeedback({ relevant: 'some', note: 'test' });
    expect(out).not.toHaveProperty('costHelp');
    expect(Object.values(out ?? {}).some((v) => v === undefined)).toBe(false);
  });

  it('stores nothing when there is no answer and no note', () => {
    expect(cleanBetaFeedback({ name: 'Pat', trialIds: ['NCT01234567'] })).toBeNull();
    expect(cleanBetaFeedback(null)).toBeNull();
  });
});

describe('beta searches: every result list is recorded', () => {
  it('keeps the searched fields and ranked ids, never free text', () => {
    const out = cleanBetaSearch({
      searchId: 'abc12345-xyz', sampleId: 'lung-egfr', sampleUnedited: true,
      profile: { cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', age: 58, sex: 'female', biomarkers: ['EGFR exon 19 deletion'], country: 'United States', location: 'Houston, TX', reportText: 'should not be kept' },
      trialIds: ['NCT00000002', 'NCT00000001'], programIds: ['acs_hope_lodge'], aiRanked: false, language: 'en', report: 'nor this',
    });
    expect(out?.trialIds).toEqual(['NCT00000002', 'NCT00000001']);
    expect(out?.profile).not.toHaveProperty('reportText');
    expect(out).not.toHaveProperty('report');
    expect(Object.values(out ?? {}).some((v) => v === undefined)).toBe(false);
  });

  it('keeps removed trials with a known reason only (2026-10-23)', () => {
    const out = cleanBetaSearch({
      searchId: 'abc12345-xyz',
      removed: [
        { id: 'NCT00000003', reason: 'stage_mismatch' },
        { id: 'NCT00000004', reason: 'made up reason' },
        { id: 'not an id!', reason: 'organ_mismatch' },
        'junk',
      ],
      heldBackIds: ['NCT00000005'],
    });
    expect(out?.removed).toEqual([{ id: 'NCT00000003', reason: 'stage_mismatch' }]);
    expect(out?.heldBackIds).toEqual(['NCT00000005']);
    expect(cleanBetaSearch({ searchId: 'abc12345-xyz' })?.removed).toEqual([]);
    expect(cleanBetaSearch({ searchId: 'abc12345-xyz', fallbackReason: 'network_error' })?.fallbackReason).toBe('network_error');
    expect(cleanBetaSearch({ searchId: 'abc12345-xyz', fallbackReason: 'anything else' })?.fallbackReason).toBeNull();
  });

  it('needs a search id to link feedback to', () => {
    expect(cleanBetaSearch({ trialIds: ['NCT00000001'] })).toBeNull();
    expect(cleanBetaFeedback({ relevant: 'yes', searchId: 'abc12345-xyz' })?.searchId).toBe('abc12345-xyz');
  });
});
