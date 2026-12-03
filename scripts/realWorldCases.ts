/**
 * Real, currently-recruiting trials this project has verified by hand,
 * each with the profile it was matched to. Shared by
 * scripts/realWorldTrials.ts (deterministic check) and
 * scripts/compareTemperature.ts (real-AI comparison) so the two can't drift.
 */

import type { PatientProfile } from '../src/types';

export interface RealWorldCase {
  label: string;
  targetNctId: string;
  source: string; // where this profile/match came from — never invented
  profile: PatientProfile;
}

export const CASES: RealWorldCase[] = [
  {
    label: 'Colorectal / MSI-High / UK',
    targetNctId: 'NCT05855200',
    source:
      'progress.md Profile #2 (2026-09-25/27): perioperative dostarlimab for untreated Stage III dMMR/MSI-H colorectal cancer. Manually verified against the real UCL Hospitals London site and the trial\'s own inclusion criteria; confirmed as the AI\'s genuine top pick on the 2026-09-27 re-run.',
    profile: {
      relationship: 'self', age: 58, biologicalSex: 'female',
      cancerType: 'Colon Cancer', cancerStage: 'Stage III',
      biomarkers: ['MSI-High'],
      country: 'United Kingdom', countryCode: 'GB', locationText: 'London',
      priorTherapyLines: null, priorTreatments: '',
      travelWillingness: 'willing_with_grant', language: 'en',
    },
  },
  {
    label: 'Melanoma / BRAF V600E / Spain',
    targetNctId: 'NCT04913285',
    source:
      'progress.md Profile #4 (2026-09-25): "a genuine BRAF/NRAS-targeted trial," confirmed live as the correctly-labelled top "Biomarker match" result after the named-variant extraction fix.',
    profile: {
      relationship: 'self', age: 61, biologicalSex: 'male',
      cancerType: 'Melanoma', cancerStage: 'Stage IV',
      biomarkers: ['BRAF V600E'],
      country: 'Spain', countryCode: 'ES', locationText: 'Madrid',
      priorTherapyLines: null, priorTreatments: '',
      travelWillingness: 'willing_with_grant', language: 'en',
    },
  },
  {
    label: 'Breast / HER2-positive / Netherlands',
    targetNctId: 'NCT06162559',
    source:
      'progress.md Profile #4 (2026-09-27, HER2+/Netherlands finding): "a genuinely AI-written rationale ... matching every prior live verification of that same trial as a real, accurate match." Re-checked today: NCT06162559 is a neoadjuvant (pre-surgical, treatment-naive) HER2-positive breast trial recruiting in the Netherlands — confirmed directly via the live registry record, not assumed from memory.',
    profile: {
      relationship: 'self', age: 49, biologicalSex: 'female',
      cancerType: 'Breast Cancer', cancerStage: 'Stage II',
      biomarkers: ['HER2-positive'],
      country: 'Netherlands', countryCode: 'NL', locationText: 'Amsterdam',
      priorTherapyLines: null, priorTreatments: '',
      travelWillingness: 'willing_with_grant', language: 'en',
    },
  },
  {
    label: 'Pancreatic / KRAS G12D / Germany',
    targetNctId: 'NCT07522073',
    source:
      'progress.md Profile #10 (2026-09-25 baseline, and the 2026-10-01 pre-launch review): the top "Best matches" trial for Munich, Germany — verified real, recruiting, matching KRAS G12D, and specifically requiring "no prior systemic treatment in the metastatic setting" per its own live eligibility text.',
    profile: {
      relationship: 'self', age: 64, biologicalSex: 'male',
      cancerType: 'Pancreatic Cancer', cancerStage: 'Stage IV',
      biomarkers: ['KRAS G12D'],
      country: 'Germany', countryCode: 'DE', locationText: 'Munich',
      priorTherapyLines: null, priorTreatments: '',
      travelWillingness: 'willing_with_grant', language: 'en',
    },
  },
  {
    label: 'Lung / EGFR Exon 19 Deletion / US (new today)',
    targetNctId: 'NCT04181060',
    source:
      'Found and read directly today (2026-10-02), not from prior project history: "Osimertinib With or Without Bevacizumab as Initial Treatment for Patients With EGFR-Mutant Lung Cancer." Real inclusion criteria read in full: advanced/Stage IV non-squamous NSCLC, EGFR sensitizing mutation (exon 19 deletion or L858R, among others), "must not have had any prior systemic treatment for metastatic disease," age 18+, ECOG 0-2, recruiting in the United States. Confirmed RECRUITING today.',
    profile: {
      relationship: 'self', age: 57, biologicalSex: 'female',
      cancerType: 'Non-Small Cell Lung Cancer', cancerStage: 'Stage IV',
      biomarkers: ['EGFR Exon 19 Deletion'],
      country: 'United States', countryCode: 'US', locationText: 'Boston, MA 02115',
      priorTherapyLines: null, priorTreatments: '',
      travelWillingness: 'willing_with_grant', language: 'en',
    },
  },
];
