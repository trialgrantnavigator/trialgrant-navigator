/**
 * Disease stage in the ranking (2026-11-04). Titles and conditions below are
 * real ones, from trials the 31-profile scan moved down or left alone.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import { rankCandidates } from './score';
import { stageSettingFit } from './stageSetting';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 58,
  biologicalSex: 'female',
  cancerType: 'Triple-Negative Breast Cancer',
  cancerStage: 'Stage IV',
  biomarkers: ['triple-negative'],
  priorTherapyLines: null,
  priorTreatments: '',
  country: 'United States',
  countryCode: 'US',
  locationText: 'Pittsburgh, PA',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

const site = (local: boolean): TrialSite => ({
  facility: 'Site', city: local ? 'Pittsburgh' : 'Seattle', state: null, country: 'United States',
  countryCode: 'US', postalCode: null, status: 'recruiting',
  lat: null, lon: null, distanceMiles: null, isLocalRecruiting: local,
});

function trial(id: string, title: string, conditions: string[], local = false): TrialCandidate {
  return {
    candidateId: id, nctId: id, localTrialId: null, source: 'clinicaltrials_gov',
    tiers: [local ? 'tier0_local' : 'tierA_national'], title, phase: 'Phase 2',
    studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null,
    eligibleSex: 'ALL', eligibilityCriteria: '', conditions, biomarkers: [],
    recruitingStatus: 'recruiting', briefSummary: '', sites: [site(local)],
    studyUrl: '', lastSyncedUtc: null, synthetic: false,
  };
}

const at = (cancerStage: string) => ({ ...PATIENT, cancerStage });

describe('stageSettingFit for a Stage IV patient', () => {
  it.each([
    ['Neoadjuvant INBRX-106 in Combination With Pembrolizumab for Stage II/III TNBC Patients', ['Triple Negative Breast Cancer']],
    ['Testing Higher Dose Radiation Therapy for Locally Advanced Pancreatic Cancer', ['Pancreatic Adenocarcinoma']],
    ['Trial of Nadofaragene Firadenovec vs. Observation in Participants With Intermediate Risk Non-Muscle Invasive Bladder Cancer', ['Intermediate Risk Non-Muscle Invasive Bladder Cancer']],
    ['Shorter Chemo-Immunotherapy Without Anthracycline Drugs for Early-Stage Triple Negative Breast Cancer', ['Anatomic Stage I Breast Cancer AJCC v8', 'Anatomic Stage II Breast Cancer AJCC v8']],
    ['Atezolizumab + Sacituzumab Govitecan to Prevent Recurrence in TNBC (ASPRIA)', ['Triple Negative Breast Cancer', 'Residual Cancer']],
  ])('moves down %s', (title, conditions) => {
    expect(stageSettingFit(PATIENT, trial('NCT1', title, conditions))).toBe('mismatch');
  });

  it.each([
    ['Sacituzumab Govitecan +/- Pembrolizumab in Metastatic TNBC', ['Triple Negative Breast Cancer']],
    ['A Study of BL-B01D1 in Locally Advanced or Metastatic Breast Cancer', ['Breast Cancer']],
    ['Adding Surgery and Radiation to the Usual Treatment for HER2-Positive Breast Cancer That Had Already Spread at Diagnosis', ['Anatomic Stage IV Breast Cancer AJCC v8']],
    ['A Study of Datopotamab Deruxtecan in Breast Cancer', ['Anatomic Stage II Breast Cancer AJCC v8', 'Anatomic Stage IV Breast Cancer AJCC v8']],
    ['Study of a New Drug in Stage I-IV Breast Cancer', ['Breast Cancer']],
    ['A Study of Izalontamab Brengitecan Versus Chemotherapy in Breast Cancer', ['Triple Negative Breast Cancer']],
  ])('leaves alone %s', (title, conditions) => {
    expect(stageSettingFit(PATIENT, trial('NCT1', title, conditions))).toBe('neutral');
  });
});

describe('stageSettingFit for a Stage I or II patient', () => {
  it('moves down trials only for metastatic or advanced disease', () => {
    expect(stageSettingFit(at('Stage II'), trial('NCT1', 'Sacituzumab Govitecan +/- Pembrolizumab in Metastatic TNBC', ['Triple Negative Breast Cancer']))).toBe('mismatch');
    expect(stageSettingFit(at('Stage IB'), trial('NCT1', 'A Phase 1 Study of LNCB74 in Advanced Solid Tumors', ['Breast Cancer']))).toBe('mismatch');
  });

  it('leaves alone a recurrence-prevention trial for stage I-III (NCT05464082, the scan\'s one wrong catch)', () => {
    const t = trial('NCT05464082', 'Functional Precision Oncology to Predict, Prevent, and Treat Early Metastatic Recurrence of TNBC', ['Breast Cancer Recurrent']);
    expect(stageSettingFit(at('Stage II'), t)).toBe('neutral');
  });

  it('leaves alone early-stage trials', () => {
    expect(stageSettingFit(at('Stage II'), trial('NCT1', 'Neoadjuvant Pembrolizumab for Stage II/III TNBC', ['Triple Negative Breast Cancer']))).toBe('neutral');
  });
});

describe('stageSettingFit without a plain stage', () => {
  it('is neutral for Stage III, no stage, or blood cancers', () => {
    const early = trial('NCT1', 'Adjuvant Pembrolizumab After Surgery', ['Breast Cancer']);
    const metastatic = trial('NCT2', 'Metastatic TNBC', ['Breast Cancer']);
    for (const stage of ['Stage III', 'Stage IIIB', '']) {
      expect(stageSettingFit(at(stage), early)).toBe('neutral');
      expect(stageSettingFit(at(stage), metastatic)).toBe('neutral');
    }
  });
});

describe('ranking', () => {
  it('puts a far-away metastatic trial above a nearby before-surgery one for a Stage IV patient', () => {
    const nearbyEarly = trial('NCT00000001', 'Neoadjuvant Chemo-Immunotherapy for Stage II/III Triple Negative Breast Cancer', ['Triple Negative Breast Cancer'], true);
    const farMetastatic = trial('NCT00000002', 'Sacituzumab Govitecan in Metastatic Triple Negative Breast Cancer', ['Triple Negative Breast Cancer'], false);
    expect(rankCandidates(PATIENT, [nearbyEarly, farMetastatic]).map((c) => c.candidateId)).toEqual(['NCT00000002', 'NCT00000001']);
  });

  it('still keeps the moved-down trial in the list', () => {
    const early = trial('NCT00000001', 'Adjuvant Therapy After Surgery for Breast Cancer', ['Breast Cancer'], true);
    expect(rankCandidates(PATIENT, [early])).toHaveLength(1);
  });
});

// Muse test, 2026-11-06: a newly diagnosed Stage II patient's first trial was
// for a cancer that came back in the same breast (NCT06129747), and a newly
// diagnosed Stage III throat patient's was "1L ... R/M OPSCC" (NCT06295731),
// which needs cancer "considered incurable by local therapies".
describe('a trial for cancer that came back, for a patient with no treatment yet', () => {
  const untreated = (cancerStage: string): PatientProfile =>
    ({ cancerStage, priorTherapyLines: 0 }) as PatientProfile;
  const titled = (title: string) => ({ title, conditions: [] }) as unknown as TrialCandidate;

  it.each([
    ['Stage II', 'Repeat Breast Conserving Surgery Followed by Daily Partial Breast Irradiation in Ipsilateral Breast Tumor Recurrence'],
    ['Stage III', 'Ordastobart (INBRX-106) Add-on to Pembrolizumab in 1L HPV+ PD-L1+ R/M OPSCC (HexAgon-HN)'],
    ['', 'Sacituzumab Govitecan in Recurrent Glioblastoma'],
  ])('moves down for %s: %s', (stage, title) => {
    expect(stageSettingFit(untreated(stage), titled(title))).toBe('mismatch');
  });

  it('leaves a Stage IV patient: "recurrent or metastatic" includes new metastatic disease', () => {
    expect(stageSettingFit(untreated('Stage IV'), titled('Pembrolizumab for Recurrent or Metastatic Head and Neck Cancer'))).toBe('neutral');
  });

  it('needs a stated zero: blank is not the same as untreated', () => {
    const blank = { cancerStage: 'Stage III', priorTherapyLines: null } as PatientProfile;
    expect(stageSettingFit(blank, titled('A Trial in Recurrent Glioblastoma'))).toBe('neutral');
  });

  it.each([
    'Adjuvant Therapy to Prevent Recurrence of Breast Cancer',
    'Reducing the Risk of Recurrence After Surgery',
    'EMDR for Fear of Cancer Recurrence in Patients with Familial Melanoma',
    'Radiation for Newly Diagnosed or Recurrent Glioma',
    'Primary and Recurrent Ovarian Cancer Surgery',
  ])('leaves a title that is not only about recurrent disease: %s', (title) => {
    expect(stageSettingFit(untreated('Stage II'), titled(title))).toBe('neutral');
  });
});

describe('locoregionally advanced disease', () => {
  it('counts as an earlier setting for a Stage IV patient', () => {
    const trial = { title: 'E7 TCR-T Cell Induction Therapy for Locoregionally Advanced HPV-associated Cancers', conditions: [] } as unknown as TrialCandidate;
    expect(stageSettingFit({ cancerStage: 'Stage IV', priorTherapyLines: null } as PatientProfile, trial)).toBe('mismatch');
  });
});
