import { describe, expect, it } from 'vitest';
import type { TrialCandidate } from '@/types';
import { evaluateGeneStatus } from './geneStatus';

// Connor's AML beta search (2026-10-12): NCT05886049, "NPM1 Mutated/FLT3
// Wildtype", was shown to a FLT3-ITD patient. A trial whose title and
// conditions only ever name the patient's mutated gene as normal is not
// for them; HER2 already had this check (evaluateHer2Status).
const trial = (title: string, conditions: string[] = ['Acute Myeloid Leukemia']): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title, phase: 'Phase 1', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT', minAgeYears: 18, maxAgeYears: null,
  eligibleSex: 'ALL', eligibilityCriteria: '', conditions, biomarkers: [], recruitingStatus: 'recruiting',
  briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});

describe('gene status gate: hides', () => {
  it('a FLT3-wildtype trial from a FLT3-mutated patient (NCT05886049)', () => {
    const t = trial('A Phase 1b Study of Menin Inhibitor SNDX-5613 in Combination With Daunorubicin and Cytarabine in Newly Diagnosed Patients With Acute Myeloid Leukemia and NPM1 Mutated/FLT3 Wildtype or MLL/KMT2A Rearranged or NUP98 Alterations Disease');
    expect(evaluateGeneStatus(t, ['FLT3', 'NPM1'])).toEqual({ verdict: 'mismatch', gene: 'FLT3' });
  });

  it('a KRAS wild-type trial from a KRAS G12D patient', () => {
    const t = trial('Cetuximab in KRAS/NRAS Wild-Type Metastatic Colorectal Cancer', ['Colorectal Cancer']);
    expect(evaluateGeneStatus(t, ['KRAS G12D']).verdict).toBe('mismatch');
  });
});

describe('gene status gate: keeps', () => {
  it('when the trial also names the gene as mutated (separate cohorts)', () => {
    const t = trial('Study in FLT3-Mutated or FLT3 Wild-Type AML');
    expect(evaluateGeneStatus(t, ['FLT3']).verdict).toBe('compatible');
  });

  it("when another gene's status comes just before it (NCT05646862, first real-trial scan)", () => {
    const t = trial('Inavolisib Plus Fulvestrant Compared With Alpelisib Plus Fulvestrant in Participants With HR-Positive, HER2-Negative, PIK3CA Mutated, Locally Advanced or Metastatic Breast Cancer', ['Breast Cancer']);
    expect(evaluateGeneStatus(t, ['PIK3CA']).verdict).toBe('compatible');
  });

  it('when the next condition says wild-type, not this one (CAPELA, NCT07222215)', () => {
    const t = trial('PhII Randomized CAPecitabine + ELAcestrant vs. Capecitabine Alone in ER+ Breast Cancer (CAPELA)', ['Metastatic Breast Cancer', 'ESR1 Gene Mutation', 'ER Wildtype']);
    expect(evaluateGeneStatus(t, ['ESR1']).verdict).toBe('compatible');
  });

  it('but still reads a negation written right before the gene ("wild-type KRAS")', () => {
    expect(evaluateGeneStatus(trial('Panitumumab in Wild-Type KRAS Colorectal Cancer', ['Colorectal Cancer']), ['KRAS G12D']).verdict).toBe('mismatch');
  });

  it('when the gene is named without a status', () => {
    expect(evaluateGeneStatus(trial('Gilteritinib After Allogeneic Transplant in FLT3-ITD AML'), ['FLT3']).verdict).toBe('compatible');
    expect(evaluateGeneStatus(trial('Osimertinib After Progression on an EGFR TKI', ['Non-Small Cell Lung Cancer']), ['EGFR exon 19 deletion']).verdict).toBe('compatible');
  });

  it('for a gene the patient does not have, or has as negative', () => {
    expect(evaluateGeneStatus(trial('NPM1 Mutated/FLT3 Wildtype AML'), ['NPM1']).verdict).toBe('compatible');
    expect(evaluateGeneStatus(trial('KRAS Wild-Type Colorectal Cancer', ['Colorectal Cancer']), ['KRAS wild-type']).verdict).toBe('compatible');
  });

  it('when the wild-type gene is only in the eligibility text, not title or conditions', () => {
    const t = { ...trial('Ziftomenib Combinations in AML'), eligibilityCriteria: 'Inclusion: FLT3 wild-type cohort A' };
    expect(evaluateGeneStatus(t, ['FLT3']).verdict).toBe('compatible');
  });

  it('leaves HER2 to its own gate', () => {
    expect(evaluateGeneStatus(trial('HER2-Negative Breast Cancer', ['Breast Cancer']), ['HER2']).verdict).toBe('compatible');
  });
});
