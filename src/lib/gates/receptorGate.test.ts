import { describe, expect, it } from 'vitest';
import type { TrialCandidate } from '@/types';
import { evaluateHer2Status, evaluateReceptorStatus } from './receptorStatus';

const trial = (title: string, conditions: string[] = ['Breast Cancer']): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title, phase: 'PHASE3', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT',
  minAgeYears: 18, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
  conditions, biomarkers: [], recruitingStatus: 'RECRUITING', briefSummary: '',
  sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});

describe('receptor gates with extracted receptor status (2026-10-12)', () => {
  it('never treats an extracted HER2-negative as HER2-positive', () => {
    // Before: /^HER2\b/ matched "HER2-negative", so a HER2-negative patient
    // would have lost every HER2-negative trial.
    const her2NegTrial = trial('Elacestrant in ER+/HER2- Advanced Breast Cancer');
    expect(evaluateHer2Status(her2NegTrial, ['ER-positive', 'HER2-negative'])).toBe('compatible');
    expect(evaluateHer2Status(her2NegTrial, ['HER2'])).toBe('mismatch');
  });

  it('knows a triple-negative patient from extracted status, not only the cancer type', () => {
    const hrTrial = trial('Camizestrant in HR+/HER2- Breast Cancer');
    expect(evaluateReceptorStatus(hrTrial, 'Invasive Ductal Carcinoma (Breast)', ['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative'])).toBe('mismatch');
    expect(evaluateReceptorStatus(hrTrial, 'Invasive Ductal Carcinoma (Breast)', ['ER-positive', 'HER2-negative'])).toBe('compatible');
  });
});

describe('HR-positive patients and triple-negative-only trials (2026-10-12)', () => {
  const hrPos = ['ER-positive', 'PR-positive', 'HER2-negative'];
  it('hides a trial only for triple-negative breast cancer', () => {
    // ROSETTA Breast-01 (NCT07173751) reached the Canada ER+/HER2- beta profile.
    expect(evaluateReceptorStatus(trial('ROSETTA Breast-01: Pumitamig in Patients With Triple-Negative Breast Cancer', ['Triple Negative Breast Cancer']), 'Invasive Lobular Carcinoma (Breast)', hrPos)).toBe('mismatch');
    expect(evaluateReceptorStatus(trial('Sacituzumab in Metastatic TNBC'), 'Breast Cancer', ['HR-positive'])).toBe('mismatch');
  });

  it('keeps a trial that also names an HR-positive or HR-low group', () => {
    // NCT06966700: "Triple Negative" and "HR Low-Positive/HER2-Negative" conditions.
    expect(evaluateReceptorStatus(trial('Sac-TMT in Breast Cancer', ['Triple Negative Breast Neoplasms', 'HR Low-Positive/HER2-Negative Breast Neoplasms']), 'Breast Cancer', hrPos)).toBe('compatible');
    expect(evaluateReceptorStatus(trial('Drug X in HR+/HER2- or Triple-Negative Breast Cancer'), 'Breast Cancer', hrPos)).toBe('compatible');
  });

  // Real titles the first draft wrongly hid, from a scan of 800 recruiting breast trials.
  it.each([
    ['Safety Study of MELK Inhibitor to Treat Patients With Advanced Breast Cancer and Triple Negative Breast Cancer', ['Relapsed/Refractory Locally Advanced or Metastatic Breast Cancer']], // NCT02926690
    ['A Study of Cyclophosphamide, Methotrexate, Fluorouracil (CMF) for People With Breast Cancer', ['Breast Cancer', 'Triple Negative Breast Cancer']], // NCT07768436
    ['AG01 Antibody in Advanced Solid Tumor Malignancies', ['Triple Negative Breast Cancer', 'Hormone-Resistant Breast Cancer']], // NCT05627960
    ['Magtrace Bracketing in Breast Cancer Lesions', ['Breast Cancer With Low to Intermediate HER2 Expression', 'Triple Negative Breast Cancer']], // NCT07844473
  ])('keeps %s', (title, conditions) => {
    expect(evaluateReceptorStatus(trial(title, conditions), 'Breast Cancer', hrPos)).toBe('compatible');
  });

  it('keeps a "triple-negative or HER2-positive" trial for an HR+/HER2+ patient only', () => {
    const t = trial("Neoadjuvant Treatment in 'Triple-negative' or 'HER-2-positive' Breast Cancer", ['Breast Cancer']); // NCT06894173
    expect(evaluateReceptorStatus({ ...t, title: 'Neoadjuvant Treatment in Triple-negative or HER2-positive Breast Cancer' }, 'Breast Cancer', ['ER-positive', 'HER2'])).toBe('compatible');
    expect(evaluateReceptorStatus({ ...t, title: 'Neoadjuvant Treatment in Triple-negative or HER2-positive Breast Cancer' }, 'Breast Cancer', hrPos)).toBe('mismatch');
  });

  it('only applies when the patient is stated HR-positive', () => {
    const tnbcTrial = trial('Pembrolizumab in Triple-Negative Breast Cancer');
    expect(evaluateReceptorStatus(tnbcTrial, 'Breast Cancer', [])).toBe('compatible');
    expect(evaluateReceptorStatus(tnbcTrial, 'Breast Cancer', ['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative'])).toBe('compatible');
    expect(evaluateReceptorStatus(tnbcTrial, 'Breast Cancer', ['HER2'])).toBe('compatible');
  });
});
