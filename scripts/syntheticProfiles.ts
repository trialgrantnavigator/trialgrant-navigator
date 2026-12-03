/**
 * Synthetic patient profiles shared by scripts/profileBatch.ts (deterministic
 * layer, local ranker) and scripts/verifyPipelineBatch.ts (real AI). One
 * generator, so the two scripts are testing the same cases rather than two
 * hand-maintained lists that quietly drift apart — the same discipline
 * progress.md already asks for elsewhere (CANONICAL_ORGAN_LABEL, etc.).
 *
 * 2 variants x all 27 recognized organs = 54 profiles. Pass a `limit` to
 * take the first N (cheap for a real-AI run) rather than maintaining a
 * second, smaller list.
 */

import { CANONICAL_ORGAN_LABEL, type OrganKey } from '../src/lib/gates/organProfiles';
import type { PatientProfile } from '../src/types';

interface Site {
  country: string;
  countryCode: string;
  locationText: string;
}

const SITES: Site[] = [
  { country: 'United States', countryCode: 'US', locationText: 'Phoenix, AZ 85001' },
  { country: 'United Kingdom', countryCode: 'GB', locationText: 'Manchester' },
  { country: 'Ireland', countryCode: 'IE', locationText: 'Cork' },
  { country: 'Australia', countryCode: 'AU', locationText: 'Melbourne' },
  { country: 'Canada', countryCode: 'CA', locationText: 'Vancouver, BC' },
  { country: 'Germany', countryCode: 'DE', locationText: 'Berlin' },
];

// One representative, real biomarker per organ where a common one exists —
// reused from real bugs/cases already found this project, not invented.
// Left blank for organs with no single dominant biomarker in practice.
const ORGAN_BIOMARKER: Partial<Record<OrganKey, string>> = {
  lung: 'EGFR Exon 19 Deletion',
  breast: 'HER2-positive',
  pancreatic: 'KRAS G12D',
  colorectal: 'MSI-High',
  prostate: 'BRCA2',
  ovarian: 'BRCA1',
  melanoma: 'BRAF V600E',
  renal: 'VHL',
  leukemia: 'FLT3',
  cns: 'IDH1',
  lymphoma: 'CD20',
  liver: 'AFP-elevated',
  head_neck: 'HPV16-positive',
  thyroid: 'RET fusion',
  uterine: 'POLE-mutated',
  cervical: 'PD-L1-positive',
  gastric: 'HER2-positive',
  bladder: 'FGFR3',
  sarcoma: 'NTRK fusion',
  neuroendocrine: 'SSTR-positive',
  skin: 'BRAF V600E',
  // myeloma deliberately has no entry — tests the no-biomarker path for a
  // heavily pretreated organ.
};

const STAGES = ['Stage I', 'Stage II', 'Stage III', 'Stage IV', 'Not sure / not stated'];

export function buildSyntheticProfiles(limit?: number): PatientProfile[] {
  const organs = Object.keys(CANONICAL_ORGAN_LABEL) as OrganKey[];
  const profiles: PatientProfile[] = [];

  organs.forEach((organ, i) => {
    const site = SITES[i % SITES.length]!;
    const biomarker = ORGAN_BIOMARKER[organ];
    const cancerType = CANONICAL_ORGAN_LABEL[organ];
    const stage = STAGES[i % 2 === 0 ? 3 : 2]!; // alternate Stage IV / Stage III

    // Variant A: biomarker present (or none, for the organs with no entry), mid/late stage, no prior treatment stated.
    profiles.push({
      relationship: 'self',
      age: 55,
      biologicalSex: i % 2 === 0 ? 'female' : 'male',
      cancerType,
      cancerStage: stage,
      biomarkers: biomarker ? [biomarker] : [],
      country: site.country,
      countryCode: site.countryCode,
      locationText: site.locationText,
      priorTherapyLines: null,
      priorTreatments: '',
      travelWillingness: 'willing_with_grant',
      language: 'en',
    });

    // Variant B: same organ, opposite end of the stage/treatment spectrum —
    // heavily pretreated, next country in rotation, to vary the pool shape.
    const site2 = SITES[(i + 1) % SITES.length]!;
    profiles.push({
      relationship: 'self',
      age: 68,
      biologicalSex: i % 2 === 0 ? 'male' : 'female',
      cancerType,
      cancerStage: 'Not sure / not stated',
      biomarkers: biomarker ? [biomarker] : [],
      country: site2.country,
      countryCode: site2.countryCode,
      locationText: site2.locationText,
      priorTherapyLines: 2,
      priorTreatments: 'Prior chemotherapy and one targeted agent',
      travelWillingness: 'willing_with_grant',
      language: 'en',
    });
  });

  return limit ? profiles.slice(0, limit) : profiles;
}
