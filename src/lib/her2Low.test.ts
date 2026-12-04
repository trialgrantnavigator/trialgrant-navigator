/**
 * HER2-low (Muse, 2026-12-03): typed "HER2-low" was not read, and an IHC 1+
 * score read only as HER2-negative. HER2-low is its own trial group
 * (trastuzumab deruxtecan) and also HER2-negative, so it must be read, must
 * never count as HER2-positive in the safety checks, and must match only
 * trials that name it.
 */
import { describe, expect, it } from 'vitest';
import type { TrialCandidate } from '@/types';
import { extractBiomarkers } from './redaction/extract';
import { evaluateHer2Status, evaluateReceptorStatus } from './gates/receptorStatus';
import { matchedBiomarkers } from './retrieval/relevance';

function candidate(overrides: Partial<TrialCandidate> = {}): TrialCandidate {
  return {
    candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null,
    source: 'clinicaltrials_gov', tiers: ['tierA_national'],
    title: 'A study', phase: 'Phase 2', studyType: 'Interventional',
    primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null,
    eligibleSex: 'ALL', eligibilityCriteria: '',
    conditions: ['Breast Cancer'], biomarkers: [],
    recruitingStatus: 'recruiting', briefSummary: '', sites: [],
    studyUrl: '', lastSyncedUtc: null, synthetic: false,
    ...overrides,
  };
}

const sorted = (text: string) => [...extractBiomarkers(text)].sort();

describe('reading HER2-low', () => {
  it.each([
    'Metastatic HER2-low breast cancer.',
    'ER positive, HER2 low, stage IV',
    'low HER2 expression',
    'HER2: Negative (IHC 1+)',
    'HER2 IHC 2+, FISH not amplified',
  ])('reads HER2-low, and HER2-negative with it: %s', (text) => {
    expect(extractBiomarkers(text)).toEqual(expect.arrayContaining(['HER2-low', 'HER2-negative']));
  });

  it.each([
    ['HER2 IHC 0', ['HER2-negative']],
    ['HER2-ultralow breast cancer', []],
    ['not HER2-low', []],
    ['HER2 IHC 2+ (equivocal); reflex FISH pending.', []],
    ['HER2 positive. HER2-low.', []],
  ])('leaves HER2-low unread where it is not stated plainly: %s', (text, want) => {
    expect(sorted(text)).toEqual([...want].sort());
  });
});

describe('HER2-low is never HER2-positive in the safety check', () => {
  it('keeps a HER2-low trial open to a HER2-low patient', () => {
    const trial = candidate({ title: 'Trastuzumab Deruxtecan in HER2-low Metastatic Breast Cancer' });
    expect(evaluateHer2Status(trial, ['HER2-low', 'HER2-negative'])).toBe('compatible');
  });

  it('keeps a HER2-negative trial open to a HER2-low patient', () => {
    const trial = candidate({ title: 'A Study in HR-positive, HER2-negative Advanced Breast Cancer' });
    expect(evaluateHer2Status(trial, ['HER2-low', 'HER2-negative'])).toBe('compatible');
  });
});

describe('HER2-low matches only trials that name it', () => {
  it('counts a trial naming HER2-low', () => {
    const trial = candidate({ title: 'Trastuzumab Deruxtecan in HER2-low Metastatic Breast Cancer' });
    expect(matchedBiomarkers(['HER2-low', 'HER2-negative'], trial)).toEqual(['HER2-low']);
  });

  it('does not count a HER2-positive trial', () => {
    const trial = candidate({ title: 'Tucatinib in HER2-positive Metastatic Breast Cancer' });
    expect(matchedBiomarkers(['HER2-low', 'HER2-negative'], trial)).toEqual([]);
  });

  it('counts HER2-low named only in the inclusion criteria', () => {
    const trial = candidate({
      eligibilityCriteria: 'Inclusion Criteria:\n- HER2-low (IHC 1+ or IHC 2+/ISH-) breast cancer\nExclusion Criteria:\n- Prior T-DXd',
    });
    expect(matchedBiomarkers(['HER2-low'], trial)).toEqual(['HER2-low']);
  });
});

describe('a HER2-low mention that excludes it is not a match', () => {
  it('skips "never previously ... HER2-low" (NCT06750484)', () => {
    const trial = candidate({
      eligibilityCriteria: 'Inclusion Criteria:\n- HER2 0 (including 0 ultralow) in all prior biopsies and never previously HER2-positive (IHC 3+ or ISH+) or HER2-low (1+, or 2+ ISH-) on prior pathology testing\nExclusion Criteria:\n- None',
    });
    expect(matchedBiomarkers(['HER2-low'], trial)).toEqual([]);
  });

  it('still counts "including, but not limited to: ... (if HER2-low)"', () => {
    const trial = candidate({
      eligibilityCriteria: 'Inclusion Criteria:\n- Must have received standard therapies including, but not limited to: PARP inhibitors (if BRCA mutated), trastuzumab deruxtecan (if HER2-low)\nExclusion Criteria:\n- None',
    });
    expect(matchedBiomarkers(['HER2-low'], trial)).toEqual(['HER2-low']);
  });
});

describe('triple-negative patients and trials naming an HR-negative group', () => {
  const tnbc = ['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative'];

  it('keeps open a trial whose title names HR-negative and HR-positive groups (NCT05950945)', () => {
    const trial = candidate({ title: 'Trastuzumab Deruxtecan (T-DXd) in Patients Who Have Hormone Receptor-negative and Hormone Receptor-positive HER2-low or HER2 IHC 0 Metastatic Breast Cancer' });
    expect(evaluateReceptorStatus(trial, 'Breast Cancer', tnbc)).toBe('compatible');
  });

  it('does not trust an HR-negative condition tag on an HR-positive trial (NCT05501704)', () => {
    const trial = candidate({
      title: 'Endocrine Therapy in Hormone Receptor-positive Breast Cancer',
      conditions: ['Hormone Receptor-positive Breast Cancer', 'Hormone Receptor Negative Breast Carcinoma'],
    });
    expect(evaluateReceptorStatus(trial, 'Breast Cancer', tnbc)).toBe('mismatch');
  });
});
