/**
 * Tests for `matchedBiomarkers`, the shared signal behind the "Biomarker
 * match" badge (`matching/score.ts`) and the retrieval relevance fallback.
 *
 * The real-registry case below (NCT05727904) is what found the bug: a
 * general melanoma immunotherapy trial with no biomarker requirement at all
 * was labelled "Biomarker match" for a BRAF V600E patient, because the
 * registry's own free-text keyword tags include "BRAF v600" — not because
 * the trial targets it. Its only actual mention of BRAF, in the real
 * eligibility criteria, is an exclusion about prior therapy.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import { evaluateRelevance, matchedBiomarkers } from './relevance';

function candidate(overrides: Partial<TrialCandidate> = {}): TrialCandidate {
  return {
    candidateId: 'NCT00000001',
    nctId: 'NCT00000001',
    localTrialId: null,
    source: 'clinicaltrials_gov',
    tiers: ['tierA_national'],
    title: 'A study',
    phase: 'Phase 2',
    studyType: 'INTERVENTIONAL',
    primaryPurpose: 'TREATMENT',
    minAgeYears: null,
    maxAgeYears: null,
    eligibleSex: 'ALL',
    eligibilityCriteria: '',
    conditions: [],
    biomarkers: [],
    recruitingStatus: 'recruiting',
    briefSummary: '',
    sites: [],
    studyUrl: '',
    lastSyncedUtc: null,
    synthetic: false,
    ...overrides,
  };
}

describe('matchedBiomarkers', () => {
  it('does not credit a keyword tag whose only mention is an exclusion criterion', () => {
    // Shaped on the real NCT05727904 record: "BRAF v600" and "BRAF/MEK" are
    // registry keyword tags, but the trial is a general melanoma
    // immunotherapy study, and its own eligibility text mentions BRAF only
    // under Exclusion Criteria (prior BRAF-targeted therapy), never Inclusion.
    const c = candidate({
      title: 'Study to Investigate Lifileucel Regimen Plus Pembrolizumab Compared With Pembrolizumab Alone',
      conditions: ['Metastatic Melanoma', 'Unresectable Melanoma', 'Melanoma'],
      biomarkers: ['BRAF/MEK', 'BRAF v600', 'Pembrolizumab', 'ICI'],
      eligibilityCriteria: `Inclusion Criteria:
* Histologically confirmed Stage IIIC, IIID, or IV unresectable or metastatic melanoma.
* ECOG performance status of 0 or 1.

Exclusion Criteria:
* Participant received more than 1 prior line of therapy.
* Participants with a BRAF V600 mutation-positive tumor received prior adjuvant/neoadjuvant ICI therapy only.`,
    });
    expect(matchedBiomarkers(['BRAF V600E'], c)).toEqual([]);
  });

  it('still credits a keyword-only gene match when there is no eligibility text to check', () => {
    // The pattern real trials commonly rely on: a bare gene tag in keywords
    // with nothing else to say. This must keep working — this is the
    // legitimate case the noisy field also serves.
    const c = candidate({ biomarkers: ['KRAS'] });
    expect(matchedBiomarkers(['KRAS G12D'], c)).toEqual(['KRAS G12D']);
  });

  it('still credits a keyword-only gene match confirmed by the trial’s own inclusion criteria', () => {
    const c = candidate({
      biomarkers: ['KRAS'],
      eligibilityCriteria: `Inclusion Criteria:
* Documented KRAS G12D mutation by local or central testing.

Exclusion Criteria:
* Pregnancy.`,
    });
    expect(matchedBiomarkers(['KRAS G12D'], c)).toEqual(['KRAS G12D']);
  });

  it('still credits a gene named directly in the title or conditions, regardless of eligibility text', () => {
    const c = candidate({
      title: 'A Study to Evaluate KIN-2787 in Participants With BRAF and/or NRAS Mutation Positive Solid Tumors',
      eligibilityCriteria: `Inclusion Criteria:
* Metastatic or advanced stage solid tumor.

Exclusion Criteria:
* Known participants who have received local therapy with surgery and/or radiation.`,
    });
    expect(matchedBiomarkers(['BRAF V600E'], c)).toEqual(['BRAF V600E']);
  });

  it('still credits an exact variant-level keyword match unconditionally', () => {
    // A full variant, not just the bare gene, is specific enough to trust
    // from the noisy keyword field even with no eligibility text.
    const c = candidate({ biomarkers: ['KRAS G12D'] });
    expect(matchedBiomarkers(['KRAS G12D'], c)).toEqual(['KRAS G12D']);
  });

  // Real case: NCT05512364, "Elacestrant for Treating ER+/HER2- Breast
  // Cancer Patients With ctDNA Relapse" -- its own conditions literally read
  // "HER2-negative Breast Cancer" and its inclusion criteria require
  // "HER2-negative ... as per American Society of Clinical Oncology
  // guidelines". A bare substring check credited this as a HER2 match for a
  // HER2-positive patient, and the deterministic safety net then added it as
  // the "strongest biomarker match found in this search" -- a confidently
  // wrong recommendation, not just a missed one.
  it('does not credit a gene mentioned only in its negated ("-negative"/shorthand "-") form', () => {
    const c = candidate({
      title: 'Elacestrant for Treating ER+/HER2- Breast Cancer Patients With ctDNA Relapse (TREAT ctDNA)',
      conditions: ['ER-positive Breast Cancer', 'HER2-negative Breast Cancer'],
      eligibilityCriteria: `Inclusion Criteria:
* Histologically confirmed ER positive, HER2-negative breast cancer, according to local pathologist.`,
    });
    expect(matchedBiomarkers(['HER2'], c)).toEqual([]);
  });

  it('still credits HER2 when the trial genuinely targets it, unaffected by the negation guard', () => {
    const c = candidate({
      title: 'A Study of Tucatinib in HER2-Positive Breast Cancer',
      conditions: ['HER2-positive Breast Cancer'],
      biomarkers: ['HER2'],
    });
    expect(matchedBiomarkers(['HER2'], c)).toEqual(['HER2']);
  });

  // The negation guard has to hold for every biomarker, not just HER2 --
  // gene-mutation status is at least as often written "wild-type" or "not
  // detected" as "negative".
  it('does not credit a gene described only as wild-type or not detected', () => {
    const wildType = candidate({
      title: 'A Study of an EGFR Inhibitor in KRAS Wild-Type Colorectal Cancer',
      conditions: ['KRAS Wild-Type Colorectal Cancer'],
    });
    expect(matchedBiomarkers(['KRAS'], wildType)).toEqual([]);

    const notDetected = candidate({
      title: 'Study A',
      briefSummary: 'Enrolls patients in whom a KRAS mutation was not detected by central testing.',
    });
    expect(matchedBiomarkers(['KRAS'], notDetected)).toEqual([]);
  });

  // Real case (NCT06998940, found 2026-10-02 on a KRAS G12D pancreatic
  // sample): "...Pancreatic Cancer Without KRAS Mutations", summary "KRAS
  // wild type (WT)" and later "KRAS WT pancreatic ductal adenocarcinoma".
  // Eligibility requires KRAS wild type, so a KRAS G12D patient is excluded,
  // yet it was badged "Biomarker match" under Best matches: neither
  // "without" before the gene nor the "WT" abbreviation after it read as
  // negation, and one un-negated mention is enough to count.
  it('does not credit a gene negated as "without <gene>" or abbreviated "<gene> WT"', () => {
    const krasWt = candidate({
      title:
        'Studying Chemotherapy With or Without Panitumumab for Unresectable, Locally Advanced, or Metastatic Pancreatic Cancer Without KRAS Mutations',
      conditions: ['Locally Advanced Pancreatic Adenocarcinoma', 'Metastatic Pancreatic Adenocarcinoma'],
      briefSummary:
        'This phase III trial compares the effect of adding panitumumab to standard chemotherapy versus standard chemotherapy alone in treating patients with KRAS wild type (WT) pancreatic ductal adenocarcinoma. Adding panitumumab to standard chemotherapy may be effective in treating patients with unresectable, locally advanced, or metastatic KRAS WT pancreatic ductal adenocarcinoma.',
    });
    expect(matchedBiomarkers(['KRAS G12D'], krasWt)).toEqual([]);
    expect(matchedBiomarkers(['KRAS'], krasWt)).toEqual([]);

    expect(matchedBiomarkers(['KRAS'], candidate({ title: 'Study A', briefSummary: 'For patients with no KRAS mutation.' }))).toEqual([]);
    expect(matchedBiomarkers(['KRAS'], candidate({ title: 'Study A', briefSummary: 'For KRAS WT colorectal cancer.' }))).toEqual([]);
  });

  it('still credits a gene mutation genuinely targeted, unaffected by the broader negation guard', () => {
    const c = candidate({
      title: 'A Study of Sotorasib in KRAS G12C-Mutant Non-Small Cell Lung Cancer',
      conditions: ['KRAS G12C-Mutant NSCLC'],
    });
    expect(matchedBiomarkers(['KRAS G12C'], c)).toEqual(['KRAS G12C']);
  });

  // Same class of bug as the HER2-low case (fixed separately in
  // receptorStatus.ts's dedicated gate), found by checking whether it
  // recurred for other markers with a real "-low" tier: a TMB-High patient
  // matched a TMB-Low-specific trial, and an MSI-H patient matched an
  // MSI-Low-specific one, both via the gene-splitting path ("TMB-High" ->
  // "tmb", "MSI-H" -> "msi") that neither "wild-type" nor "not detected" nor
  // a bare trailing hyphen covers -- confirmed live that TMB-Low is a real,
  // actively-used trial eligibility category (16 currently-recruiting
  // trials reference it), not a hypothetical.
  it('does not credit TMB-High or MSI-H against a trial specifically for the "-low" tier', () => {
    const tmbLow = candidate({
      title: 'Study in TMB-Low Solid Tumors',
      conditions: ['TMB-Low Solid Tumors'],
    });
    expect(matchedBiomarkers(['TMB-High'], tmbLow)).toEqual([]);

    const msiLow = candidate({
      title: 'Study in MSI-Low Colorectal Cancer',
      conditions: ['MSI-Low Colorectal Cancer'],
    });
    expect(matchedBiomarkers(['MSI-H'], msiLow)).toEqual([]);
  });

  it('still credits TMB-High and MSI-H when the trial genuinely targets them', () => {
    const tmbHigh = candidate({
      title: 'Study of Pembrolizumab in TMB-High Solid Tumors',
      conditions: ['TMB-High Solid Tumors'],
    });
    expect(matchedBiomarkers(['TMB-High'], tmbHigh)).toEqual(['TMB-High']);

    const msiH = candidate({
      title: 'Study of Nivolumab in MSI-High Colorectal Cancer',
      conditions: ['MSI-High Colorectal Cancer'],
    });
    expect(matchedBiomarkers(['MSI-H'], msiH)).toEqual(['MSI-H']);
  });

  // Found by checking whether the day's bug pattern generalized further:
  // when a patient's marker names a SPECIFIC variant but the trial's exact
  // wording doesn't match verbatim, the code fell back to the bare gene
  // symbol -- discarding the variant specificity the patient's own marker
  // had. Real case: NCT06706713 requires "EGFR Exon 20 Insertion" --  a
  // different, non-overlapping mutation from exon 19 deletion, needing an
  // entirely different drug -- and a plain "does EGFR appear" check can't
  // tell them apart. Confirmed the same shape for KRAS (G12C vs a real
  // G12D-only trial) and BRAF (V600E vs a real "BRAF non-V600" trial
  // category -- 17 currently-recruiting trials reference it).
  it('does not credit a gene match when the trial names a different specific variant', () => {
    const egfrExon20 = candidate({
      title: 'Study of BEBT-109 in Subjects With EGFR Exon 20 Insertion Mutations Non-Small Cell Lung Cancer',
      conditions: ['Non-Small Cell Lung Cancer', 'EGFR Exon 20 Insertion Mutation'],
    });
    expect(matchedBiomarkers(['EGFR exon 19 deletion'], egfrExon20)).toEqual([]);

    const krasG12d = candidate({
      title: 'Study of a KRAS G12D Inhibitor in Solid Tumors',
      conditions: ['KRAS G12D-Mutant Solid Tumors'],
    });
    expect(matchedBiomarkers(['KRAS G12C'], krasG12d)).toEqual([]);

    const brafNonV600 = candidate({
      title: 'Study of a Pan-RAF Inhibitor in BRAF Non-V600 Mutant Cancers',
      conditions: ['BRAF Non-V600 Solid Tumors'],
    });
    expect(matchedBiomarkers(['BRAF V600E'], brafNonV600)).toEqual([]);
  });

  it('still credits the exact variant, and a generic gene mention with no competing variant', () => {
    const exactMatch = candidate({
      title: 'Study of Sunvozertinib in EGFR Exon 19 Deletion NSCLC',
      conditions: ['EGFR Exon 19 Deletion NSCLC'],
    });
    expect(matchedBiomarkers(['EGFR exon 19 deletion'], exactMatch)).toEqual(['EGFR exon 19 deletion']);

    const genericGene = candidate({
      title: 'A Study of an EGFR Inhibitor in EGFR-Mutant Solid Tumors',
      conditions: ['EGFR-Mutant Solid Tumors'],
    });
    expect(matchedBiomarkers(['EGFR exon 19 deletion'], genericGene)).toEqual(['EGFR exon 19 deletion']);
  });
});

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: null,
  biologicalSex: 'male',
  cancerType: 'Prostate Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['BRCA2'],
  priorTherapyLines: 2,
  priorTreatments: '',
  country: 'United States',
  countryCode: 'US',
  locationText: 'Miami, FL',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

describe('evaluateRelevance: HEALTH_SERVICES_RESEARCH', () => {
  // Real case, found in a deliberate recheck of the Profile #2 "good trial,
  // not surfaced" pattern: NCT04038502, "Carboplatin or Olaparib for BRCA
  // Deficient Prostate Cancer" -- a genuine randomized treatment trial for
  // exactly this patient's biomarker -- is tagged HEALTH_SERVICES_RESEARCH
  // by the registry and never reached the pool at all, blanket-excluded
  // alongside genuinely non-treatment categories like SUPPORTIVE_CARE.
  it('keeps an interventional treatment trial mistagged as health-services research', () => {
    const c = candidate({
      primaryPurpose: 'HEALTH_SERVICES_RESEARCH',
      studyType: 'INTERVENTIONAL',
      conditions: ['Metastatic Castrate Resistant Prostate Cancer'],
      biomarkers: ['BRCA2'],
    });
    expect(evaluateRelevance(c, PATIENT)).toEqual({ keep: true, reason: null });
  });

  it('still excludes a genuinely non-interventional health-services-research study', () => {
    // The category is real and still means something for a study that isn't
    // assigning patients to receive anything -- a care-delivery or
    // health-economics study, for example.
    const c = candidate({
      primaryPurpose: 'HEALTH_SERVICES_RESEARCH',
      studyType: 'OBSERVATIONAL',
      conditions: ['Metastatic Castrate Resistant Prostate Cancer'],
    });
    expect(evaluateRelevance(c, PATIENT)).toEqual({ keep: false, reason: 'non_treatment_purpose' });
  });

  it('still excludes every other non-treatment purpose unconditionally', () => {
    // Only HEALTH_SERVICES_RESEARCH gets the interventional-status escape
    // hatch; a DEVICE_FEASIBILITY or SUPPORTIVE_CARE study is not a cancer
    // treatment trial regardless of study design.
    const c = candidate({ primaryPurpose: 'DEVICE_FEASIBILITY', studyType: 'INTERVENTIONAL' });
    expect(evaluateRelevance(c, PATIENT)).toEqual({ keep: false, reason: 'non_treatment_purpose' });
  });
});
