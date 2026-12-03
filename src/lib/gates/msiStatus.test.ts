import { describe, expect, it } from 'vitest';
import type { TrialCandidate } from '@/types';
import { evaluateMsiStatus } from './msiStatus';

// Connor's MSI-high beta search (2026-10-12) listed a "Non-MSI-H/dMMR"
// trial and two "microsatellite stable" trials. MSI status works like a
// gene result but no gate read it.
const trial = (title: string, conditions: string[] = ['Colorectal Cancer']): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title, phase: 'Phase 2', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT', minAgeYears: 18, maxAgeYears: null,
  eligibleSex: 'ALL', eligibilityCriteria: '', conditions, biomarkers: [], recruitingStatus: 'recruiting',
  briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});
const msiHigh = ['MSI-H', 'dMMR'];

describe('MSI gate: MSI-high patient', () => {
  it.each([
    ['ONO-4578 With Opdivo in Participants With Non-MSI-H/dMMR, PD-L1 Positive Advanced Colorectal Cancer'], // NCT06948448
    ['Chemotherapy and Bevacizumab With or Without INCA33890 in First-Line Metastatic Microsatellite Stable Colorectal Cancer'], // NCT07284849
    ['FOLFIRI and Bevacizumab With or Without Pelareorep for Metastatic RAS-Mutated, Microsatellite-Stable Colorectal Cancer'], // NCT07446322
    ['Botensilimab in MSS Colorectal Cancer'],
    ['Study in Mismatch Repair Proficient (pMMR) Colorectal Cancer'],
  ])('hides a microsatellite-stable-only trial: %s', (title) => {
    expect(evaluateMsiStatus(trial(title), msiHigh)).toBe('mismatch');
  });

  it('keeps an MSI-H/dMMR trial', () => {
    expect(evaluateMsiStatus(trial('AMG 436 in Participants With MSI-H/dMMR Solid Tumors', ['Solid Tumors']), msiHigh)).toBe('compatible'); // NCT07403721
  });

  it('keeps a trial that takes both', () => {
    expect(evaluateMsiStatus(trial('Pembrolizumab in MSI-H or MSS Colorectal Cancer'), msiHigh)).toBe('compatible');
  });

  it('keeps a trial that says nothing about MSI', () => {
    expect(evaluateMsiStatus(trial('Tislelizumab in People With Colorectal Cancer'), msiHigh)).toBe('compatible');
  });

  it('reads dMMR alone as MSI-high', () => {
    expect(evaluateMsiStatus(trial('Botensilimab in MSS Colorectal Cancer'), ['dMMR'])).toBe('mismatch');
  });
});

describe('MSI gate: MSS patient', () => {
  it('hides an MSI-H/dMMR-only trial', () => {
    expect(evaluateMsiStatus(trial('AMG 436 in Participants With MSI-H/dMMR Solid Tumors', ['Solid Tumors']), ['MSS'])).toBe('mismatch');
    expect(evaluateMsiStatus(trial('Cemiplimab With or Without Fianlimab in Localized MSI-H Colorectal Cancer'), ['MSS'])).toBe('mismatch');
  });

  it('does not read "Non-MSI-H/dMMR" as an MSI-high trial', () => {
    expect(evaluateMsiStatus(trial('ONO-4578 in Non-MSI-H/dMMR, PD-L1 Positive Advanced Colorectal Cancer'), ['MSS'])).toBe('compatible');
  });

  it('keeps "MSI-H or TMB-high" for an MSS patient who is TMB-high', () => {
    const t = trial('Pembrolizumab in MSI-H or TMB-High Solid Tumors', ['Solid Tumors']);
    expect(evaluateMsiStatus(t, ['MSS', 'TMB-High'])).toBe('compatible');
    expect(evaluateMsiStatus(t, ['MSS'])).toBe('mismatch');
  });
});

describe('MSI gate: no MSI status', () => {
  it('changes nothing', () => {
    expect(evaluateMsiStatus(trial('Botensilimab in MSS Colorectal Cancer'), ['KRAS G12D'])).toBe('compatible');
  });
});

// First real-trial scan (2026-10-12): baskets listing several cancers,
// where the MSI requirement belongs to one group only.
describe('MSI gate: baskets', () => {
  it('keeps NX-1607 for an MSI-high gastric patient (only its colorectal group is MSS)', () => {
    const t = trial('A Study of NX-1607 in Adults With Advanced Malignancies', ['Ovarian Cancer, Epithelial', 'Gastric Cancer', 'Diffuse Large B Cell Lymphoma (DLBCL)', 'Microsatellite Stable Colorectal Carcinoma']);
    expect(evaluateMsiStatus(t, ['MSI-H'], 'Gastric Adenocarcinoma')).toBe('compatible');
    expect(evaluateMsiStatus(t, ['MSI-H'], 'Colorectal Adenocarcinoma')).toBe('mismatch');
  });

  it('keeps MDNA11 for an MSS gastric patient, but not for MSS colorectal ("Colorectal Cancer (MSI-H)")', () => {
    const t = trial('A Beta-only IL-2 ImmunoTherapY Study', ['Non-Small Cell Lung Cancer', 'Colorectal Cancer (MSI-H)', 'Gastric Cancer', 'Endometrial Carcinoma', 'MSI-H Solid Malignant Tumor']);
    expect(evaluateMsiStatus(t, ['MSS'], 'Gastric Adenocarcinoma')).toBe('compatible');
    expect(evaluateMsiStatus(t, ['MSS'], 'Colorectal Adenocarcinoma')).toBe('mismatch');
  });

  it('still hides a single-disease trial listing the disease and its status separately (NCT07446322)', () => {
    const t = trial('FOLFIRI and Bevacizumab With or Without Pelareorep for Metastatic RAS-Mutated, Microsatellite-Stable Colorectal Cancer', ['Ras-mutated Metastatic Colorectal Cancer', 'mCRC', 'MSS Metastatic Colorectal Cancer']);
    expect(evaluateMsiStatus(t, ['MSI-H'], 'Colorectal Adenocarcinoma')).toBe('mismatch');
  });
});
