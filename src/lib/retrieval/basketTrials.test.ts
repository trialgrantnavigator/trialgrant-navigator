import { describe, expect, it } from 'vitest';
import { evaluateOrganLock } from '@/lib/gates';
import type { PatientProfile, TrialCandidate } from '@/types';
import { isRelevant } from './relevance';

// Basket trials (Connor, 2026-10-12). A trial registered only as "Advanced
// Solid Tumors" was dropped unless a biomarker overlapped, even when it
// enrolls the patient's cancer as a named group. Measured over 7 cancers'
// US searches: 163 dropped treatment trials had keywords naming the
// cancer. Brought back only when the keywords AND the inclusion criteria
// both name it. Cases are excerpts of the real records.

const profile = (cancerType: string): PatientProfile => ({
  relationship: 'self', age: 60, biologicalSex: 'female', cancerType, cancerStage: 'Stage IV',
  biomarkers: [], priorTherapyLines: null, priorTreatments: '', country: 'United States',
  countryCode: 'US', locationText: '', travelWillingness: 'willing_with_grant', language: 'en',
});

function trial(over: Partial<TrialCandidate>): TrialCandidate {
  return {
    candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'A study', phase: 'Phase 1', studyType: 'INTERVENTIONAL',
    primaryPurpose: 'TREATMENT', minAgeYears: 18, maxAgeYears: null, eligibleSex: 'ALL',
    eligibilityCriteria: '', conditions: ['Advanced Solid Tumors'], biomarkers: [], recruitingStatus: 'recruiting',
    briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
    ...over,
  };
}

// NCT06526819: inclusion lists "Squamous cell carcinoma of the anus" as a group.
const smp3124 = trial({
  nctId: 'NCT06526819', title: 'SMP-3124LP in Adults With Advanced Solid Tumors', conditions: ['Solid Tumor'],
  biomarkers: ['Triple Negative Breast Cancer (TNBC)', 'Metastatic squamous cell carcinoma of the anus (MSCCA)', 'Squamous cell carcinoma of the head and neck (SCCHN)'],
  eligibilityCriteria: `Inclusion Criteria:
1. Histologically confirmed advanced solid tumor of one of the following types:
2. Triple negative breast cancer (TNBC)
3. Squamous cell carcinoma of the anus
   - Patient with locally advanced ineligible for surgery is allowed.
4. Squamous cell carcinoma of the head and neck (SCCHN)
Exclusion Criteria:
1. Known pulmonary embolism within 3 months`,
});

// NCT06953089: a breast cohort spelled out in the inclusion criteria.
const db1311 = trial({
  nctId: 'NCT06953089', title: 'DB-1311 in Combination With BNT327 or DB-1305 in Advanced/Metastatic Solid Tumors',
  conditions: ['Advanced/Metastatic Solid Tumors'], biomarkers: ['TNBC (triple negative breast cancer)', 'NSCLC(non-small cell lung cancer)'],
  eligibilityCriteria: `Inclusion Criteria:
* For breast cancer:
  * Triple negative breast cancer (TNBC): Pathologically or cytologically documented unresectable or metastatic TNBC.
* For NSCLC: Histologically documented non-small cell lung cancer.
Exclusion Criteria:
* Prior treatment with a B7-H3 targeted agent.`,
});

describe('basket trials: brought back when keywords and inclusion name the cancer', () => {
  it('keeps SMP-3124LP for anal, breast and head and neck cancer', () => {
    expect(isRelevant(smp3124, profile('Anal Squamous Cell Carcinoma'))).toBe(true);
    expect(isRelevant(smp3124, profile('Triple-Negative Breast Cancer'))).toBe(true);
    expect(isRelevant(smp3124, profile('Head and Neck Squamous Cell Carcinoma'))).toBe(true);
  });

  it('keeps DB-1311 for breast and lung cancer', () => {
    expect(isRelevant(db1311, profile('Invasive Ductal Carcinoma (Breast)'))).toBe(true);
    expect(isRelevant(db1311, profile('Non-Small Cell Lung Cancer'))).toBe(true);
  });

  it('then passes the organ lock as a pan-tumor trial', () => {
    expect(evaluateOrganLock(smp3124, 'Anal Squamous Cell Carcinoma').verdict).toBe('pan_tumor');
  });
});

describe('basket trials: still dropped', () => {
  it('for a cancer the trial does not name', () => {
    expect(isRelevant(smp3124, profile('Pancreatic Ductal Adenocarcinoma'))).toBe(false);
  });

  it('when only the keywords name it: any solid tumor qualifies (KIVU-107)', () => {
    const kivu = trial({
      nctId: 'NCT07229313', title: 'A Study of KIVU-107 in Participants With Locally Advanced or Metastatic Solid Tumors',
      conditions: ['Advance Solid Tumors'], biomarkers: ['breast cancer', 'pancreatic cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Pathologically or histologically documented diagnosis of advanced / metastatic solid tumor malignancy that is resistant to standard therapy.\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(kivu, profile('Breast Cancer'))).toBe(false);
  });

  it('when the keyword is not a cancer ("Pulmonary Embolism" is not lung cancer)', () => {
    const vte = trial({
      nctId: 'NCT07493304', title: 'Treatment and Secondary Prevention of Venous Thromboembolism in Adult Participants With Solid Tumors',
      conditions: ['Cancer Associated Thrombosis'], biomarkers: ['Pulmonary Embolism (PE)'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Active solid tumor cancer\n* Acute pulmonary embolism confirmed by imaging\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(vte, profile('Non-Small Cell Lung Cancer'))).toBe(false);
  });

  it('when it requires a mutation the patient does not have (MTAP-deleted)', () => {
    const tng = trial({
      nctId: 'NCT05732831', title: 'Safety and Tolerability of TNG462 in Patients With MTAP-deleted Solid Tumors',
      conditions: ['Locally Advanced Solid Tumor'], biomarkers: ['breast cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Advanced breast cancer or other solid tumor with MTAP deletion\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(tng, profile('Breast Cancer'))).toBe(false);
  });

  it('when it is not a cancer-treatment study (insomnia in breast cancer)', () => {
    const insomnia = trial({
      nctId: 'NCT07721064', title: 'Evaluating the Impact of Digital Behavioral Interventions to Address Insomnia and Depression in Breast Cancer',
      conditions: ['Insomnia', 'Depression'], biomarkers: ['breast cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Diagnosed with breast cancer\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(insomnia, profile('Breast Cancer'))).toBe(false);
  });

  it('when it is screening, prevention or supportive care, not treatment', () => {
    // NCT05524480 came back for breast and cervical on the first real-trial run.
    const outreach = trial({
      nctId: 'NCT05524480', phase: 'Not Applicable',
      title: 'Accelerating the Implementation of a Breast and Cervical Cancer Screening and HPV Vaccination Intervention',
      conditions: ['Cancer'], biomarkers: ['Breast Cancer', 'Cervical Cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Latinas who have at least one unmet breast or cervical cancer prevention need, following Electronic Clinical Quality Measures.\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(outreach, profile('Breast Cancer'))).toBe(false);
    // NCT06937177: a weight drug for patients with colorectal cancer.
    const weight = trial({
      nctId: 'NCT06937177', title: 'Safely Optimizing Body Weight With Mifomelatide (TCMCB07) in Patients With Newly Diagnosed Colorectal or Pancreatic Cancer',
      conditions: ['Cancer Cachexia'], biomarkers: ['Metastatic colorectal cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n1. Newly diagnosed colorectal adenocarcinoma (CRC) or pancreatic ductal adenocarcinoma (PDAC) that is unresectable\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(weight, profile('Colorectal Adenocarcinoma'))).toBe(false);
  });

  it('when the inclusion line excludes it ("except breast cancer")', () => {
    const except = trial({
      biomarkers: ['breast cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Advanced solid tumors, except breast cancer\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(except, profile('Breast Cancer'))).toBe(false);
  });

  it('when the organ word in the inclusion is not a cancer ("adequate renal function")', () => {
    const renal = trial({
      biomarkers: ['renal cell carcinoma'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Advanced solid tumor\n* Adequate renal function\nExclusion Criteria:\n* None',
    });
    expect(isRelevant(renal, profile('Renal Cell Carcinoma'))).toBe(false);
  });

  it('when the cancer appears only in the exclusion criteria', () => {
    const excl = trial({
      biomarkers: ['breast cancer'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Advanced solid tumor\nExclusion Criteria:\n* History of breast cancer within 5 years',
    });
    expect(isRelevant(excl, profile('Breast Cancer'))).toBe(false);
  });
});
