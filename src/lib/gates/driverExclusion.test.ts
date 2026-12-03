import { describe, expect, it } from 'vitest';
import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import { evaluateDriverExclusion } from './driverExclusion';
import { applySafetyGates } from './index';

// Beta, Megan 2026-10-14 and Connor 2026-10-25: the "Lung, ALK" profiles
// were shown NCT06627647, whose inclusion criteria require the absence of
// EGFR, ALK and ROS1 alterations. Nothing read eligibility text for genes.
// Every criterion below is quoted from the real registry record named.
const trial = (
  eligibilityCriteria: string,
  title = 'A Study in Non-Small Cell Lung Cancer',
  conditions = ['Non-small Cell Lung Cancer'],
): TrialCandidate => ({
  candidateId: 'NCT00000000', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title, phase: 'Phase 3', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT', minAgeYears: 18, maxAgeYears: null,
  eligibleSex: 'ALL', eligibilityCriteria, conditions, biomarkers: [], recruitingStatus: 'RECRUITING',
  briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});
const criteria = (inclusion: string[], exclusion: string[] = []) =>
  `Inclusion Criteria:\n\n${inclusion.map((c) => `* ${c}`).join('\n')}\n\nExclusion Criteria:\n\n${exclusion.map((c) => `* ${c}`).join('\n')}`;

const LUNG = 'Non-Small Cell Lung Cancer';
const CRC = 'Colorectal Adenocarcinoma';

const NCT06627647 = trial(
  criteria(
    [
      'Histologically or cytologically documented non-squamous NSCLC.',
      'Stage III B/C or IV NSCLC (based on the American Joint Committee on Cancer Edition 8) not amenable to curative treatment.',
      'Absence of sensitizing EGFR mutations (including, but not limited to, exon 19 deletion and exon 21 L858R, exon 21 L861Q, exon 18 G719X, and exon 20 S768I mutations) and ALK and ROS1 rearrangements.',
      'Absence of documented tumor genomic mutation results from tests conducted as part of standard local practice in any other actionable driver oncogenes for which there are locally approved and available targeted 1L therapies.',
      'Provision of acceptable tumor sample, to confirm tumor PD-L1 expression TC ≥ 1%.',
    ],
    [
      'Presence of small cell and neuroendocrine histology components.',
      'Any prior systemic therapy received for NSCLC except in the neoadjuvant or adjuvant setting or definitive chemoradiotherapy with the intent to cure, provided that progression has occurred > 12 months after the end of systemic therapy treatment.',
    ],
  ),
  'A Global Phase III Study of Rilvegostomig or Pembrolizumab Plus Chemotherapy for First-Line Treatment of Locally Advanced or Metastatic Non-Squamous NSCLC',
  ['Non-squamous Non-small Cell Lung Cancer'],
);

describe('driver exclusion gate: hides', () => {
  it('NCT06627647 from the lung-alk beta profile', () => {
    expect(evaluateDriverExclusion(NCT06627647, ['ALK fusion'], LUNG)).toMatchObject({ verdict: 'mismatch', gene: 'ALK' });
  });

  it('NCT06627647 from an EGFR exon 19 deletion patient', () => {
    expect(evaluateDriverExclusion(NCT06627647, ['EGFR exon 19 deletion'], LUNG).verdict).toBe('mismatch');
  });

  it('NCT06627647 from a RET fusion patient ("any other actionable driver ... 1L")', () => {
    expect(evaluateDriverExclusion(NCT06627647, ['RET fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('a trial whose exclusion criteria name the gene (NCT06467617)', () => {
    const t = trial(criteria(['Resectable NSCLC'], ['Known EGFR or ALK mutation;']));
    expect(evaluateDriverExclusion(t, ['EGFR L858R'], LUNG).verdict).toBe('mismatch');
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('a RAS/BRAF wild-type colorectal trial from a KRAS patient (NCT07896681)', () => {
    const t = trial(criteria(['Confirmed RAS and BRAF wild-type status based on molecular testing.']), 'Toripalimab Plus Cetuximab', ['Colon Cancer']);
    expect(evaluateDriverExclusion(t, ['KRAS G12D'], CRC).verdict).toBe('mismatch');
  });

  it('a generic "actionable genomic alterations" exclusion from an ALK patient (NCT06928389)', () => {
    const t = trial(criteria(['Advanced NSCLC'], ['Known actionable genomic alterations.']));
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('when the gene follows its long name ("ALK (anaplastic lymphoma kinase)" is not lymphoma, NCT06868277)', () => {
    const t = trial(criteria(['Absence of sensitizing EGFR (epidermal growth factor) mutations and ALK (anaplastic lymphoma kinase) and ROS1 (c-ros oncogene 1) rearrangements. Negative assay result is required for all non-squamous histology subtypes.']));
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('end to end, with its own drop reason', () => {
    const profile: PatientProfile = {
      relationship: 'self', age: 44, biologicalSex: 'female', cancerType: LUNG, cancerStage: 'Stage IIIB',
      biomarkers: ['ALK fusion'], country: 'United States', countryCode: 'US', locationText: 'Seattle, WA',
      priorTherapyLines: 0, priorTreatments: '', travelWillingness: 'willing_with_grant', language: 'en',
    };
    const matched: LlmMatchedTrial = {
      candidateId: NCT06627647.candidateId, nctId: NCT06627647.nctId, title: NCT06627647.title, phase: 'Phase 3',
      rating: 'GOOD CANDIDATE', rationale: 'First-line NSCLC.', hospital: '', studyUrl: '',
    };
    const report = applySafetyGates([matched], [NCT06627647], profile);
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('driver_excluded');
  });
});

describe('driver exclusion gate: keeps', () => {
  it('NCT06627647 for a patient with no driver', () => {
    expect(evaluateDriverExclusion(NCT06627647, [], LUNG).verdict).toBe('compatible');
    expect(evaluateDriverExclusion(NCT06627647, ['PD-L1 high'], LUNG).verdict).toBe('compatible');
  });

  it('NCT06627647 for KRAS G12C, which has no approved first-line targeted therapy', () => {
    expect(evaluateDriverExclusion(NCT06627647, ['KRAS G12C'], LUNG).verdict).toBe('compatible');
  });

  it('NCT06627647 for an EGFR exon 20 insertion: not "sensitizing", and EGFR is not "other"', () => {
    expect(evaluateDriverExclusion(NCT06627647, ['EGFR exon 20 insertion'], LUNG).verdict).toBe('compatible');
  });

  it('a trial for the gene: "other driver" means other than its own target (NCT06955988, EGFR C797S)', () => {
    const t = trial(criteria(['Patients with non-small cell lung cancer confirmed by tissue / cytology.'], ['Previously received antitumor therapy targeting the c797s mutation', 'Carry any other known driver gene alterations']));
    expect(evaluateDriverExclusion(t, ['EGFR L858R'], LUNG).verdict).toBe('compatible');
  });

  it('a dedicated cohort for the gene in the inclusion criteria', () => {
    const t = trial(criteria(['Cohort B: ALK-positive NSCLC'], ['Known ALK rearrangement']));
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('compatible');
  });

  it('the gene named positively in the title', () => {
    const t = trial(criteria(['NSCLC'], ['Known EGFR mutation or ALK rearrangement']), 'Lorlatinib in ALK-Positive NSCLC');
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('compatible');
  });

  it('an exception in the criterion', () => {
    const t = trial(criteria(['NSCLC'], ['Known EGFR mutation or ALK rearrangement, unless the patient has progressed on an approved targeted therapy']));
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('compatible');
  });

  it('a rule about a drug, not the gene ("prior ALK inhibitor")', () => {
    for (const rule of ['Prior treatment with an ALK inhibitor', 'Known hypersensitivity to ALK inhibitors']) {
      expect(evaluateDriverExclusion(trial(criteria(['NSCLC'], [rule])), ['ALK fusion'], LUNG).verdict).toBe('compatible');
    }
  });

  it('"sensitizing EGFR" for an exon 20 insertion (NCT05654454)', () => {
    const t = trial(criteria(['NSCLC'], ['Known sensitizing EGFR mutations or ALK translocation positive mutations']));
    expect(evaluateDriverExclusion(t, ['EGFR exon 20 insertion'], LUNG).verdict).toBe('compatible');
    expect(evaluateDriverExclusion(t, ['EGFR L858R'], LUNG).verdict).toBe('mismatch');
  });

  it('"for which approved first-line therapy is available" for a driver without one', () => {
    const t = trial(criteria(['NSCLC'], ['Tumors harboring EGFR, ALK, ROS1 or KRAS alterations for which approved first-line targeted therapy is available']));
    expect(evaluateDriverExclusion(t, ['KRAS G12C'], LUNG).verdict).toBe('compatible');
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('"no limitations for RAS mutations" (NCT05186116)', () => {
    const t = trial(criteria(['Pathological classification of primary tumor as pT1-3, without peritoneal tumor deposits, absence of mucinous component >50%, confirmed R0 resection, no limitations for RAS mutations, B-RAF wild type.']), 'LDLT in Colorectal Liver Metastasis', ['Colorectal Cancer']);
    expect(evaluateDriverExclusion(t, ['KRAS G12C'], CRC).verdict).toBe('compatible');
  });

  it('"other KRAS mutations (excluding KRASG12D)" for a G12D patient (NCT07441174)', () => {
    const t = trial(criteria(['Solid tumors'], ['Have other KRAS mutations (excluding KRASG12D mutation), and have other positive mutation sites with available marketed targeted drugs.']), 'IN10018 With RNK08954', ['Solid Tumor']);
    expect(evaluateDriverExclusion(t, ['KRAS G12D'], CRC).verdict).toBe('compatible');
  });

  it('"known RAS-, BRAF and MSI- status": a hyphen for a repeated word (NCT06722183)', () => {
    const t = trial(criteria(['Specific for FUTURE-001: Histological or cytological confirmation of colorectal adenocarcinoma that is unresectable and/or metastatic with known RAS-, BRAF and MSI- status.']), 'Futibatinib', ['Colorectal Cancer']);
    expect(evaluateDriverExclusion(t, ['KRAS G12C'], CRC).verdict).toBe('compatible');
  });

  it('a condition on another gene: "mutated NPM1 without FLT3-ITD" (NCT05025098)', () => {
    const t = trial(criteria(['AML'], ['AML with favourable cytogenetic or genetic changes in patients who are fit for intensive chemotherapy. Favourable genetics are: t(8;21)(q22;q22.1); RUNX1-RUNX1T1; inv(16)(p13.1q22) or t(16;16)(p13.1;q22); CBFB-MYH11; mutated NPM1 without FLT3-ITD or with FLT3-ITDlow; Biallelic mutated CEBPA']), 'Precision Therapy in AML', ['Acute Myeloid Leukemia']);
    expect(evaluateDriverExclusion(t, ['NPM1'], 'Acute Myeloid Leukemia').verdict).toBe('compatible');
  });

  it('another variant of the gene ("MET amplification" for MET exon 14 skipping, NCT06652048)', () => {
    const t = trial(criteria(['EGFR-sensitive mutations'], ['There are other driver gene mutations with known drug therapy (such as MET amplification, RET fusion, BRAF V600E mutation, etc.);']));
    expect(evaluateDriverExclusion(t, ['MET exon 14 skipping'], LUNG).verdict).toBe('compatible');
    expect(evaluateDriverExclusion(t, ['RET fusion'], LUNG).verdict).toBe('mismatch');
  });

  it('a criterion about testing, not the result (NCT06242418)', () => {
    const t = trial(criteria(['Stage III colon cancer'], ['Patients with BRAF mutation status']), 'REVISE', ['Colon Cancer']);
    expect(evaluateDriverExclusion(t, ['BRAF V600E'], CRC).verdict).toBe('compatible');
  });

  it('a generic clause followed by "testing" (NCT06767514)', () => {
    const t = trial(criteria(['NSCLC'], ['Histologic or cytopathologic evidence of the presence of small cell lung carcinoma for which first-line approved therapies are indicated. For patients with non-squamous histology, actionable driver mutation testing results are required before randomization.']));
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('compatible');
  });

  it('a basket criterion about another cancer (NCT06695845)', () => {
    const t = trial(criteria(['HER2 overexpression (IHC 3+)'], ['Colorectal Cancer (CRC) participants with known KRAS/NRAS and BRAF mutations.']), 'Zanidatamab in HER2-expressing Tumors', ['Solid Tumor']);
    expect(evaluateDriverExclusion(t, ['KRAS G12C'], LUNG).verdict).toBe('compatible');
    expect(evaluateDriverExclusion(t, ['KRAS G12C'], CRC).verdict).toBe('mismatch');
  });

  it('protein expression is not a mutation ("Negative for EGFR gene expression", NCT06667154)', () => {
    const t = trial(criteria(['Negative for EGFR gene expression.']));
    expect(evaluateDriverExclusion(t, ['EGFR exon 19 deletion'], LUNG).verdict).toBe('compatible');
  });

  it('HER2-positive disease (its own gate)', () => {
    const t = trial(criteria(['Breast cancer'], ['HER2 mutation']), 'A Breast Study', ['Breast Cancer']);
    expect(evaluateDriverExclusion(t, ['HER2'], 'Invasive Ductal Carcinoma (Breast)').verdict).toBe('compatible');
  });

  it('criteria with one inclusion list per part', () => {
    const t = trial(`${criteria(['Part A: NSCLC'], ['Known ALK rearrangement'])}\n\nInclusion Criteria (Part B):\n\n* ALK-positive NSCLC`);
    expect(evaluateDriverExclusion(t, ['ALK fusion'], LUNG).verdict).toBe('compatible');
  });
});
