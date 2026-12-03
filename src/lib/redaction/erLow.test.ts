import { describe, expect, it } from 'vitest';
import { evaluateReceptorStatus } from '@/lib/gates/receptorStatus';
import { buildTierQueries } from '@/lib/retrieval/query';
import type { PatientProfile, TrialCandidate } from '@/types';
import { extractBiomarkers } from './extract';

// ER-low (Connor, 2026-10-12). Reports put ER at 1-10% in its own "low
// positive" band; these tumors often behave like triple-negative, and of
// 291 recruiting triple-negative trials about 65 define TNBC to include
// them (ER < 10%, "HR-low"), about 26 require < 1%, and the rest state no
// cutoff. Read as plain ER-positive, an ER-low patient lost every
// triple-negative-only trial to the HR+ gate (e08f1bf).

describe('ER-low: read from reports', () => {
  it.each([
    'Estrogen receptor: Positive (5%, weak). Progesterone receptor: Negative (0%). HER2: Negative (IHC 1+).',
    'ER: Low positive (1-10%). PR: Negative. HER2: Negative (IHC 0).',
    'ER-low positive, PR negative, HER2 negative.',
    'ER positive (8%), PR negative, HER2 negative.',
    'ER: Positive (10%). PR: Negative. HER2: Negative.',
    'ER weakly positive. PR negative. HER2 negative.',
    'ER 5% positive, PR negative, HER2 negative',
    '- Oestrogen Receptor (ER):    LOW POSITIVE (3%)\n- Progesterone Receptor (PR): NEGATIVE (0%)\n- HER2 (IHC):                 NEGATIVE (Score 1+)',
    'ER-low, HER2-negative metastatic breast cancer',
  ])('%s', (text) => {
    const out = extractBiomarkers(text);
    expect(out).toContain('ER-low');
    expect(out).not.toContain('ER-positive');
    // Not triple-negative either: that would hide HR+ trials it may fit.
    expect(out).not.toContain('triple-negative');
  });

  it('reads HR-low the same way', () => {
    const out = extractBiomarkers('HR-low, HER2-negative breast cancer');
    expect(out).toContain('HR-low');
    expect(out).not.toContain('HR-positive');
  });

  it('lets a stated low result win over a bare "ER positive" elsewhere', () => {
    const out = extractBiomarkers('Summary: ER positive breast cancer.\nER: Low positive (4%)');
    expect(out).toContain('ER-low');
    expect(out).not.toContain('ER-positive');
  });
});

describe('ER-low: what stays ER-positive', () => {
  it.each([
    'ER positive (95%), PR positive (80%), HER2 negative.',
    'ER: Positive (weak to moderate, 30%)',
    'ER positive (10-20%)',
    'ER (Allred 8/8) positive',
    // Another marker's percentage is not ER's.
    'ER positive, PR negative (5%), HER2 negative',
    'ER positive, Ki-67 8%',
    'ER positive. Ki-67: 5%.',
    // "low" about something else.
    'ER positive, low grade',
  ])('%s', (text) => {
    const out = extractBiomarkers(text);
    expect(out).toContain('ER-positive');
    expect(out).not.toContain('ER-low');
  });
});

const trial = (title: string, conditions: string[] = ['Breast Cancer']): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title, phase: 'PHASE3', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT',
  minAgeYears: 18, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
  conditions, biomarkers: [], recruitingStatus: 'RECRUITING', briefSummary: '',
  sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});

describe('ER-low: matching', () => {
  const erLow = ['ER-low', 'PR-negative', 'HER2-negative'];

  it('keeps triple-negative-only trials', () => {
    // ROSETTA Breast-01 (NCT07173751) is hidden from an ER-positive patient.
    const rosetta = trial('ROSETTA Breast-01: Pumitamig in Patients With Triple-Negative Breast Cancer', ['Triple Negative Breast Cancer']);
    expect(evaluateReceptorStatus(rosetta, 'Breast Cancer', erLow)).toBe('compatible');
    expect(evaluateReceptorStatus(rosetta, 'Breast Cancer', ['ER-positive', 'PR-negative', 'HER2-negative'])).toBe('mismatch');
  });

  it('keeps HR-positive trials too', () => {
    expect(evaluateReceptorStatus(trial('Camizestrant in HR+/HER2- Breast Cancer'), 'Breast Cancer', erLow)).toBe('compatible');
  });

  const profile = (biomarkers: string[]): PatientProfile => ({
    relationship: 'self', age: 52, biologicalSex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)',
    cancerStage: 'Stage IV', biomarkers, priorTherapyLines: null, priorTreatments: '',
    country: 'United States', countryCode: 'US', locationText: 'Atlanta, GA', travelWillingness: 'willing_with_grant', language: 'en',
  });
  const term = (b: string[], tier: string) => buildTierQueries(profile(b)).find((q) => q.tier === tier)?.params['query.term'];

  it('searches both hormone-positive and triple-negative trials, never the literal "ER-low"', () => {
    expect(term(erLow, 'tierA_national')).toBe('HER2-negative OR ER-positive OR triple negative');
    expect(term(['HR-low', 'HER2-negative', 'PIK3CA'], 'tier0_local')).toBe('PIK3CA OR HER2-negative OR HR-positive OR triple negative');
  });

  it('never runs a pan-tumor search on ER-low alone', () => {
    expect(buildTierQueries(profile(erLow)).map((q) => q.tier)).not.toContain('tierC_pantumor');
  });
});
