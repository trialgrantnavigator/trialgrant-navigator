/**
 * Fabricated ClinicalTrials.gov v2 studies, in the real response shape.
 *
 * Content is invented — every NCT id carries a `-SYN-` segment so it cannot be
 * mistaken for a real registration — but the *structure* mirrors the documented
 * v2 payload, because that structure is what the normalizer is being built
 * against. See the warning in `ctgovTypes.ts`: the shape itself is unverified
 * until Phase 5.
 *
 * The set is chosen to exercise the Phase 4 gates, not to look like a plausible
 * search result. It deliberately includes an organ-mismatched trial and a
 * contraindicated one so the gates have something to reject.
 */

import type { CtgovStudy } from '@/lib/retrieval/ctgovTypes';

interface StudySeed {
  nctId: string;
  briefTitle: string;
  status: string;
  phases: string[];
  studyType: string;
  conditions: string[];
  keywords: string[];
  briefSummary: string;
  eligibilityCriteria?: string;
  locations: Array<{
    facility: string;
    city: string;
    state?: string;
    zip?: string;
    country: string;
    status: string;
  }>;
}

function study(seed: StudySeed): CtgovStudy {
  return {
    protocolSection: {
      identificationModule: {
        nctId: seed.nctId,
        briefTitle: seed.briefTitle,
        officialTitle: seed.briefTitle,
      },
      statusModule: { overallStatus: seed.status },
      descriptionModule: { briefSummary: seed.briefSummary },
      conditionsModule: { conditions: seed.conditions, keywords: seed.keywords },
      designModule: { studyType: seed.studyType, phases: seed.phases },
      ...(seed.eligibilityCriteria
        ? { eligibilityModule: { eligibilityCriteria: seed.eligibilityCriteria } }
        : {}),
      contactsLocationsModule: {
        locations: seed.locations.map((location) => ({
          facility: location.facility,
          city: location.city,
          state: location.state,
          zip: location.zip,
          country: location.country,
          status: location.status,
        })),
      },
    },
  };
}

export const PANCREATIC_KRAS_LOCAL = study({
  nctId: 'NCT-SYN-10001',
  briefTitle: 'A Study of an Investigational KRAS G12D Inhibitor in Advanced Solid Tumors',
  status: 'RECRUITING',
  phases: ['PHASE1', 'PHASE2'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Pancreatic Ductal Adenocarcinoma', 'Advanced Solid Tumors'],
  keywords: ['KRAS G12D', 'KRAS', 'precision oncology'],
  briefSummary:
    'Evaluates a mutant-selective oral KRAS G12D inhibitor in participants with advanced or metastatic solid tumors harbouring a KRAS G12D mutation.',
  locations: [
    {
      facility: 'Harborview Cancer Institute',
      city: 'Boston',
      state: 'Massachusetts',
      zip: '02115',
      country: 'United States',
      status: 'RECRUITING',
    },
    {
      facility: 'Lakeshore Oncology Center',
      city: 'Chicago',
      state: 'Illinois',
      zip: '60611',
      country: 'United States',
      status: 'NOT_YET_RECRUITING',
    },
  ],
});

export const PANCREATIC_CHEMO_NATIONAL = study({
  nctId: 'NCT-SYN-10002',
  briefTitle: 'Combination Chemotherapy in Metastatic Pancreatic Adenocarcinoma',
  status: 'RECRUITING',
  phases: ['PHASE3'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Pancreatic Neoplasms', 'Metastatic Pancreatic Adenocarcinoma'],
  keywords: ['chemotherapy', 'metastatic'],
  briefSummary:
    'Compares two combination chemotherapy regimens in participants with previously untreated metastatic pancreatic adenocarcinoma.',
  locations: [
    {
      facility: 'Cedar Ridge Medical Center',
      city: 'Houston',
      state: 'Texas',
      zip: '77030',
      country: 'United States',
      status: 'RECRUITING',
    },
  ],
});

export const NTRK_BASKET = study({
  nctId: 'NCT-SYN-10003',
  briefTitle: 'A Basket Study of a TRK Inhibitor in NTRK Fusion-Positive Advanced Solid Tumors',
  status: 'RECRUITING',
  phases: ['PHASE2'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Advanced Solid Tumors', 'Neoplasms', 'Pan-Tumor'],
  keywords: ['NTRK fusion', 'tumor-agnostic', 'basket trial'],
  briefSummary:
    'Tumor-agnostic evaluation of a TRK inhibitor in participants whose tumors harbour an NTRK gene fusion, regardless of primary site.',
  locations: [
    {
      facility: 'Harborview Cancer Institute',
      city: 'Boston',
      state: 'Massachusetts',
      zip: '02115',
      country: 'United States',
      status: 'RECRUITING',
    },
  ],
});

/**
 * Organ-mismatched on purpose. Its keywords overlap a pancreatic patient's
 * biomarker profile, so biomarker matching alone would surface it — which is
 * exactly the case the organ lock exists to reject (§6 Layer 4).
 */
export const NSCLC_DECOY = study({
  nctId: 'NCT-SYN-10004',
  briefTitle: 'A Study of an Investigational Agent in KRAS-Mutant Non-Small Cell Lung Cancer',
  status: 'RECRUITING',
  phases: ['PHASE2'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Non-Small Cell Lung Cancer', 'Carcinoma, Non-Small-Cell Lung'],
  keywords: ['KRAS G12D', 'KRAS', 'NSCLC'],
  briefSummary:
    'Evaluates an investigational agent in participants with KRAS-mutant advanced non-small cell lung cancer.',
  locations: [
    {
      facility: 'Harborview Cancer Institute',
      city: 'Boston',
      state: 'Massachusetts',
      zip: '02115',
      country: 'United States',
      status: 'RECRUITING',
    },
  ],
});

export const BREAST_HER2 = study({
  nctId: 'NCT-SYN-10005',
  briefTitle: 'Antibody-Drug Conjugate in HER2-Positive Metastatic Breast Cancer',
  status: 'RECRUITING',
  phases: ['PHASE2'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Breast Cancer', 'HER2-positive Breast Carcinoma'],
  keywords: ['HER2', 'antibody-drug conjugate'],
  briefSummary:
    'Assesses an antibody-drug conjugate in participants with HER2-positive metastatic breast cancer after prior anti-HER2 therapy.',
  locations: [
    {
      facility: 'Riverbend Comprehensive Cancer Center',
      city: 'Seattle',
      state: 'Washington',
      zip: '98109',
      country: 'United States',
      status: 'RECRUITING',
    },
  ],
});

/**
 * Real-world shape: NCT06312176 required "centrally-confirmed hormone receptor
 * positive (HR+)/HER2-" disease and was surfaced to a triple-negative patient
 * in production before the receptor-status gate existed (verified against the
 * live registry record, not just this synthetic title).
 */
export const BREAST_HR_POSITIVE = study({
  nctId: 'NCT-SYN-10008',
  briefTitle: 'A Study of an Antibody-Drug Conjugate in HR+/HER2- Locally Advanced or Metastatic Breast Cancer',
  status: 'RECRUITING',
  phases: ['PHASE3'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Breast Cancer', 'HR+/HER2- Breast Cancer'],
  keywords: ['hormone receptor positive', 'HER2-negative'],
  briefSummary:
    'Evaluates an antibody-drug conjugate against treatment of physician’s choice in participants with hormone receptor positive, HER2-negative breast cancer.',
  locations: [
    {
      facility: "St. Vincent's University Hospital",
      city: 'Dublin',
      country: 'Ireland',
      status: 'RECRUITING',
    },
  ],
});

/**
 * Real-world shape: NCT05950945's own title reads "HER2-low or HER2 IHC 0",
 * and its inclusion criteria separately exclude anyone "previously
 * HER2-positive (IHC 3+ or IHC 2+/ISH+)" -- a genuinely different textual
 * pattern than BREAST_HR_POSITIVE's "HER2-", found the same day, added by
 * the safety net right after the first HER2 fix shipped.
 */
export const BREAST_HER2_LOW = study({
  nctId: 'NCT-SYN-10009',
  briefTitle:
    'Trastuzumab Deruxtecan (T-DXd) in Patients Who Have Hormone Receptor-negative and Hormone Receptor-positive HER2-low or HER2 IHC 0 Metastatic Breast Cancer',
  status: 'RECRUITING',
  phases: ['PHASE3'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Breast Cancer'],
  keywords: ['Trastuzumab Deruxtecan', 'Enhertu', 'Anti-HER2-Antibody Drug Conjugate'],
  briefSummary:
    'Evaluates trastuzumab deruxtecan in patients with HER2-low or HER2 IHC 0 metastatic breast cancer who were never previously HER2-positive.',
  locations: [
    {
      facility: 'Amsterdam UMC, Locatie VUMC',
      city: 'Amsterdam',
      country: 'Netherlands',
      status: 'RECRUITING',
    },
  ],
});

export const COLORECTAL_MSI = study({
  nctId: 'NCT-SYN-10006',
  briefTitle: 'Checkpoint Blockade in MSI-High Metastatic Colorectal Cancer',
  status: 'RECRUITING',
  phases: ['PHASE3'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Colorectal Neoplasms', 'Colorectal Cancer'],
  keywords: ['MSI-H', 'dMMR', 'immunotherapy'],
  briefSummary:
    'Evaluates first-line checkpoint blockade in participants with mismatch repair deficient metastatic colorectal cancer.',
  locations: [
    {
      facility: 'Cedar Ridge Medical Center',
      city: 'Houston',
      state: 'Texas',
      zip: '77030',
      country: 'United States',
      status: 'RECRUITING',
    },
  ],
});

/** Closed to enrolment. Retrieval must drop it before it reaches the model. */
export const CLOSED_TRIAL = study({
  nctId: 'NCT-SYN-10007',
  briefTitle: 'A Completed Study of an Investigational Agent in Pancreatic Cancer',
  status: 'COMPLETED',
  phases: ['PHASE2'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Pancreatic Ductal Adenocarcinoma'],
  keywords: ['KRAS G12D'],
  briefSummary: 'A study that has completed enrolment and is no longer accepting participants.',
  locations: [
    {
      facility: 'Harborview Cancer Institute',
      city: 'Boston',
      state: 'Massachusetts',
      zip: '02115',
      country: 'United States',
      status: 'COMPLETED',
    },
  ],
});

/** Recruiting, but only outside the patient's country. Exercises the country filter. */
export const FOREIGN_ONLY = study({
  nctId: 'NCT-SYN-10008',
  briefTitle: 'A Study of a KRAS G12D Inhibitor Conducted Outside the United States',
  status: 'RECRUITING',
  phases: ['PHASE1'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Pancreatic Ductal Adenocarcinoma'],
  keywords: ['KRAS G12D'],
  briefSummary: 'Evaluates a KRAS G12D inhibitor at sites outside the United States.',
  locations: [
    {
      facility: 'Rheinberg University Cancer Centre',
      city: 'Cologne',
      country: 'Germany',
      status: 'RECRUITING',
    },
  ],
});

/**
 * Real-world shape: NCT06890598's own inclusion criteria are Stage II-IIIB
 * only (post-resection, or unresectable-but-non-progressing Stage III), no
 * Stage IV/metastatic arm at all. Found via the deterministic biomarker
 * safety net, which added it as "the strongest biomarker match" for a Stage
 * IV metastatic KRAS G12C patient -- a real, exact biomarker match, on a
 * trial studying the wrong stage of disease entirely.
 */
export const LUNG_RESECTABLE_ONLY = study({
  nctId: 'NCT-SYN-10010',
  briefTitle:
    'Study of Olomorasib in Combination With Standard of Care in Participants With Resected or Unresectable KRAS G12C-mutant Non-Small Cell Lung Cancer',
  status: 'RECRUITING',
  phases: ['PHASE3'],
  studyType: 'INTERVENTIONAL',
  conditions: ['Non-Small Cell Lung Cancer', 'KRAS G12C-mutant NSCLC'],
  keywords: ['KRAS G12C', 'olomorasib'],
  briefSummary: 'Evaluates olomorasib in resected or unresectable KRAS G12C-mutant NSCLC.',
  eligibilityCriteria: `Inclusion Criteria:
* Part A: Clinical Stage II-IIIB (N0, N1, N2) treated with presurgical chemoimmunotherapy, with residual tumor present at time of surgery, or Pathologic Stage II-IIIB (N0, N1, N2) NSCLC treated with initial upfront resection.
* Part B: Clinical Stage III, unresectable NSCLC, without progression on concurrent platinum-based chemoradiotherapy.
* Must have disease with evidence of KRAS G12C mutation.

Exclusion Criteria:
* Have known, actionable changes in the EGFR or ALK genes.`,
  locations: [
    {
      facility: 'City of Hope',
      city: 'Phoenix',
      state: 'Arizona',
      country: 'United States',
      status: 'NOT_YET_RECRUITING',
    },
  ],
});

export const ALL_FIXTURE_STUDIES: CtgovStudy[] = [
  PANCREATIC_KRAS_LOCAL,
  PANCREATIC_CHEMO_NATIONAL,
  NTRK_BASKET,
  NSCLC_DECOY,
  BREAST_HER2,
  BREAST_HR_POSITIVE,
  COLORECTAL_MSI,
  CLOSED_TRIAL,
  FOREIGN_ONLY,
  LUNG_RESECTABLE_ONLY,
];
