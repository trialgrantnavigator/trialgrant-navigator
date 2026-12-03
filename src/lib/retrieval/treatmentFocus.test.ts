import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import { evaluateRelevance } from './relevance';

// Connor, 2026-10-12: results "focus on trials that test a treatment".
// Measured over 5 cancers' US searches: 112 studies registered PREVENTION
// or HEALTH_SERVICES_RESEARCH with no phase were passing; all 112 were read
// and none treats cancer (navigation, screening outreach, education,
// telehealth, exercise, wound care, polyp technique, precancerous cysts).
// Phased ones stay: two real metastatic TNBC drug trials are labeled
// HEALTH_SERVICES_RESEARCH.

const profile: PatientProfile = {
  relationship: 'self', age: 55, biologicalSex: 'female', cancerType: 'Breast Cancer', cancerStage: 'Stage IV',
  biomarkers: [], priorTherapyLines: null, priorTreatments: '', country: 'United States', countryCode: 'US',
  locationText: '', travelWillingness: 'willing_with_grant', language: 'en',
};

const trial = (title: string, primaryPurpose: string, phase: string): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: ['tierA_national'],
  title, phase, studyType: 'INTERVENTIONAL', primaryPurpose, minAgeYears: 18, maxAgeYears: null, eligibleSex: 'ALL',
  eligibilityCriteria: '', conditions: ['Breast Cancer'], biomarkers: [], recruitingStatus: 'recruiting',
  briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});

describe('treatment focus: unphased prevention and care-delivery studies', () => {
  it.each([
    ['Navigation Interventions for Patients With Breast Cancer and High-risk Social Determinants of Health', 'HEALTH_SERVICES_RESEARCH'], // NCT07781800
    ['A Study of Language Interpretation Solutions for People With Breast Cancer', 'HEALTH_SERVICES_RESEARCH'], // NCT06721065
    ['Rowing Following Breast Cancer Chemotherapy', 'PREVENTION'], // NCT05848141
    ['Increasing Breast and Colorectal Cancer Screening in the Community', 'PREVENTION'], // NCT07748377
  ])('hides %s', (title, purpose) => {
    expect(evaluateRelevance(trial(title, purpose, 'Not Applicable'), profile)).toEqual({ keep: false, reason: 'non_treatment_purpose' });
  });

  it('hides them however the registry writes "no phase"', () => {
    for (const phase of ['', 'NA', 'N/A']) {
      expect(evaluateRelevance(trial('Patient Care Outreach, Navigation, Technology and Support 2.0', 'HEALTH_SERVICES_RESEARCH', phase), profile).keep).toBe(false);
    }
  });
});

describe('treatment focus: what stays', () => {
  it('keeps the phased drug trials mislabeled as health services research', () => {
    expect(evaluateRelevance(trial('Bortezomib Followed by Pembrolizumab and Cisplatin in metTNBC', 'HEALTH_SERVICES_RESEARCH', 'Early Phase 1'), profile).keep).toBe(true); // NCT04265872
    expect(evaluateRelevance(trial('Neratinib in Combination With Ruxolitinib in Patients With mTNBC', 'HEALTH_SERVICES_RESEARCH', 'Early Phase 1'), profile).keep).toBe(true); // NCT06008275
  });

  it('keeps unphased treatment studies (surgery, radiation)', () => {
    expect(evaluateRelevance(trial('Omission of Surgery After Neoadjuvant Therapy', 'TREATMENT', 'Not Applicable'), profile).keep).toBe(true);
  });

  it('keeps phased prevention studies (left to the AI and the reader)', () => {
    expect(evaluateRelevance(trial('Rash & Diarrhea Prophylaxis With Capivasertib', 'PREVENTION', 'Phase 2'), profile).keep).toBe(true);
  });
});

// "Wildtype" as one word (2026-10-12): NCT05886049 ("NPM1 Mutated/FLT3
// Wildtype") was badged a FLT3 biomarker match for a FLT3-ITD patient.
describe('one-word "wildtype" in trial text', () => {
  it('is not a biomarker match for a patient with the mutation', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = trial('A Phase 1b Study of Menin Inhibitor SNDX-5613 With Daunorubicin and Cytarabine in Newly Diagnosed AML and NPM1 Mutated/FLT3 Wildtype or MLL/KMT2A Rearranged Disease', 'TREATMENT', 'Phase 1');
    expect(matchedBiomarkers(['FLT3', 'NPM1'], t)).toEqual(['NPM1']);
  });
});

describe('a status word belongs to its own gene', () => {
  it('still reads one "wild-type" as covering a bare gene list ("KRAS/NRAS wild-type")', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = trial('Cetuximab in KRAS/NRAS Wild-Type Metastatic Colorectal Cancer', 'TREATMENT', 'Phase 2');
    expect(matchedBiomarkers(['KRAS G12D'], t)).toEqual([]);
  });
});

// RADIANT (NCT06139107) splits one phrase across two keywords: "...receptor
// 2 (HER2)" | "Negative breast cancers". Found on the real-trial comparison
// for the condition-boundary fix, 2026-10-12.
describe('a status word continuing into the next keyword', () => {
  it('is still read as that gene\'s status', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = { ...trial('RADIANT: Pre-op Radiation With Abemaciclib and Letrozole', 'TREATMENT', 'Phase 1'),
      biomarkers: ['Node-negative hormone-receptor (HR) positive/ human epidermal growth factor receptor 2 (HER2)', 'Negative breast cancers'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Postmenopausal women with HR-positive, HER2-negative breast cancer\nExclusion Criteria:\n* None' };
    expect(matchedBiomarkers(['HER2'], t)).toEqual([]);
  });
});

// Wide biomarker scan (2026-10-12): NCT06162221 enrolls any RAS mutation and
// names both G12D and G12C, but a G12D patient got no match: any *other*
// named variant counted as competing, even beside the patient's own.
describe('a trial naming the patient\'s own variant among others', () => {
  it('is a match', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = { ...trial('Study of RAS(ON) Inhibitors in Patients With Advanced RAS-mutated NSCLC', 'TREATMENT', 'Phase 1'),
      conditions: ['Non-Small Cell Lung Cancer, NSCLC', 'KRAS, NRAS, HRAS-mutated NSCLC', 'KRAS G12C-mutated Solid Tumors, Lung Cancer', 'Lung Cancer Stage IV, Advanced Solid Tumor, Cancer', 'RAS G12D-mutated NSCLC'],
      biomarkers: ['NSCLC', 'KRAS G12C', 'RAS Mutation', 'KRAS G12X', 'RAS G12D'],
      eligibilityCriteria: 'Inclusion criteria:\n* Must have pathologically documented, locally advanced or metastatic RAS-mutated NSCLC (Subprotocol B)\n* RAS G12D-mutated NSCLC (Subprotocol D)\nExclusion criteria:\n* None' };
    expect(matchedBiomarkers(['KRAS G12D'], t)).toEqual(['KRAS G12D']);
  });

  it('but a G12C-only trial is still not a G12D match', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = trial('Adagrasib Plus Pembrolizumab in NSCLC With a KRAS G12C Mutation', 'TREATMENT', 'Phase 3');
    expect(matchedBiomarkers(['KRAS G12D'], t)).toEqual([]);
  });
});

// Found on the real-trial comparison for the own-variant rule: NCT06627647
// requires the *absence* of sensitizing EGFR mutations "(including ...
// L858R ...)" in its eligibility; the variant there is an exclusion.
describe('the patient\'s variant named in eligibility prose', () => {
  it('does not make a match', async () => {
    const { matchedBiomarkers } = await import('./relevance');
    const t = { ...trial('Rilvegostomig or Pembrolizumab Plus Chemotherapy for First-Line Non-Squamous NSCLC', 'TREATMENT', 'Phase 3'),
      conditions: ['Non-Small Cell Lung Cancer'], biomarkers: ['TIGIT', 'EGFR, ALK and ROS1 testing'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Absence of sensitizing EGFR mutations (including, but not limited to, exon 19 deletion and exon 21 L858R, exon 21 L861Q, exon 18 G719X) and ALK and ROS1 rearrangements\nExclusion Criteria:\n* None' };
    expect(matchedBiomarkers(['EGFR L858R'], t)).toEqual([]);
  });
});
