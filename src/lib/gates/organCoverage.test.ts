/**
 * Tests for the expanded organ profiles.
 *
 * Written after a coverage failure: the organ vocabulary only knew twelve
 * cancers, so a leiomyosarcoma search returned "No trials found" while the
 * registry listed two dozen open US trials. The collision cases matter as
 * much as the coverage ones — a term that is too broad turns the organ lock
 * from a safety check into a source of wrong-organ results.
 */

import { describe, expect, it } from 'vitest';
import { SEED_GRANTS } from '@/data/seedGrants';
import { isRelevant } from '@/lib/retrieval/relevance';
import type { GrantDoc, PatientProfile, TrialCandidate } from '@/types';
import { evaluateOrganLock, matchesCancer, organsIn } from './index';

const organs = (text: string) => [...organsIn(text)].sort();

describe('newly recognized cancer types', () => {
  const cases: Array<[string, string]> = [
    ['Diffuse Large B-Cell Lymphoma', 'lymphoma'],
    ['Hodgkin Lymphoma', 'lymphoma'],
    ['Multiple Myeloma', 'myeloma'],
    ['Myelodysplastic Syndrome', 'mds'],
    ['Hepatocellular Carcinoma', 'liver'],
    ['Cholangiocarcinoma', 'biliary'],
    ['Head and Neck Squamous Cell Carcinoma', 'head_neck'],
    ['Oropharyngeal Cancer', 'head_neck'],
    ['Papillary Thyroid Carcinoma', 'thyroid'],
    ['Endometrial Carcinoma', 'uterine'],
    ['Cervical Cancer', 'cervical'],
    ['Esophageal Adenocarcinoma', 'esophageal'],
    ['Leiomyosarcoma', 'sarcoma'],
    ['Osteosarcoma', 'sarcoma'],
    ['Gastrointestinal Stromal Tumor', 'sarcoma'],
    ['Pleural Mesothelioma', 'mesothelioma'],
    ['Neuroendocrine Tumor', 'neuroendocrine'],
    ['Testicular Germ Cell Tumor', 'testicular'],
    ['Merkel Cell Carcinoma', 'skin'],
  ];

  it.each(cases)('recognizes %s as %s', (text, organ) => {
    expect(organsIn(text).has(organ as never)).toBe(true);
  });
});

describe('terms chosen to avoid wrong-organ collisions', () => {
  it('does not read colorectal liver metastases as liver cancer', () => {
    expect(organs('Colorectal Cancer Liver Metastases')).toEqual(['colorectal']);
  });

  it('does not read neck anatomy as cervical cancer', () => {
    expect(organs('Cervical Lymph Node Metastases')).toEqual([]);
  });

  it('reads the registry’s "Uterine Cervical Neoplasms" as cervical, not uterine', () => {
    expect(organs('Uterine Cervical Neoplasms')).toEqual(['cervical']);
  });

  it('does not read parathyroid as thyroid', () => {
    expect(organs('Parathyroid Carcinoma')).toEqual([]);
  });

  it('counts a gastroesophageal junction trial for both stomach and esophagus', () => {
    expect(organs('Gastroesophageal Junction Adenocarcinoma')).toEqual(['esophageal', 'gastric']);
  });

  it('still reads pancreatic ductal adenocarcinoma as pancreatic only', () => {
    expect(organs('Pancreatic Ductal Adenocarcinoma')).toEqual(['pancreatic']);
  });

  it('keeps a uterine leiomyosarcoma in both of its profiles', () => {
    expect(organs('Uterine Leiomyosarcoma')).toEqual(['sarcoma', 'uterine']);
  });

  // Found running real diagnoses through the live pipeline: a Traumatic
  // Brain Injury trial -- not cancer at all -- was a Glioblastoma search's
  // literal top result, because 'brain' and 'cns' were bare words with
  // nothing requiring an oncology term anywhere nearby.
  it('does not read a traumatic brain injury trial as CNS cancer', () => {
    expect(organs('Traumatic Brain Injury')).toEqual([]);
    expect(organs('Chronic Traumatic Brain Injury')).toEqual([]);
    expect(organs('Severe Traumatic Brain Injury and Intracranial Hemorrhage')).toEqual([]);
  });

  it('does not read a stroke or seizure trial as CNS cancer', () => {
    expect(organs('Acute Ischemic Stroke')).toEqual([]);
    expect(organs('Refractory Epilepsy and Seizure Disorders')).toEqual([]);
  });

  // The fix must not cost real recall: an oncology word next to "brain" or
  // "CNS", in either word order, still has to match.
  it('still recognizes brain and CNS cancer phrased either word order', () => {
    expect(organs('Brain Tumor')).toEqual(['cns']);
    expect(organs('Metastatic Brain Cancer')).toEqual(['cns']);
    expect(organs('Brain Metastases From Solid Tumors')).toEqual(['cns']);
    expect(organs('Tumors of the Brain and Spinal Cord')).toEqual(['cns']);
    expect(organs('CNS Lymphoma')).toEqual(['cns', 'lymphoma']);
    expect(organs('Primary CNS Neoplasms')).toEqual(['cns']);
  });

  it('still recognizes the named CNS cancer types unaffected by the fix', () => {
    expect(organs('Glioblastoma Multiforme')).toEqual(['cns']);
    expect(organs('Low-Grade Astrocytoma')).toEqual(['cns']);
    expect(organs('Meningioma')).toEqual(['cns']);
  });
});

function candidate(conditions: string[], over: Partial<TrialCandidate> = {}): TrialCandidate {
  return {
    candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'A study', phase: 'Phase 2', studyType: 'INTERVENTIONAL',
    primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL',
    eligibilityCriteria: '', conditions, biomarkers: [], recruitingStatus: 'recruiting',
    briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
    ...over,
  };
}

describe('organ lock now runs for these patients', () => {
  it('removes a pancreatic trial for a liver cancer patient', () => {
    expect(evaluateOrganLock(candidate(['Pancreatic Cancer']), 'Hepatocellular Carcinoma').verdict).toBe('mismatch');
  });

  it('keeps a junction trial for an esophageal patient', () => {
    expect(evaluateOrganLock(candidate(['Gastroesophageal Junction Adenocarcinoma']), 'Esophageal Adenocarcinoma').verdict).toBe('match');
  });

  it('keeps a lymphoma trial for a lymphoma patient', () => {
    expect(evaluateOrganLock(candidate(['Diffuse Large B-Cell Lymphoma']), 'DLBCL, Diffuse Large B-Cell Lymphoma').verdict).toBe('match');
  });
});

const PROFILE: PatientProfile = {
  relationship: 'self', age: 55, biologicalSex: 'female', cancerType: 'Leiomyosarcoma',
  cancerStage: 'Stage IV', biomarkers: [], priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Bloomington, Indiana',
  travelWillingness: 'willing_with_grant', language: 'en',
};

describe('relevance', () => {
  it('keeps a soft tissue sarcoma trial for a leiomyosarcoma patient with no biomarkers', () => {
    // The original failure: this returned false, and so did every other trial.
    expect(isRelevant(candidate(['Soft Tissue Sarcoma']), PROFILE)).toBe(true);
  });

  it('falls back to the registry’s own condition search for a cancer still not profiled', () => {
    const adrenal = { ...PROFILE, cancerType: 'Adrenocortical Carcinoma' };
    expect(isRelevant(candidate(['Adrenocortical Carcinoma'], { tiers: ['tierA_national'] }), adrenal)).toBe(true);
  });

  it('does not let the fallback admit a biomarker-basket result with no overlap', () => {
    const adrenal = { ...PROFILE, cancerType: 'Adrenocortical Carcinoma' };
    expect(isRelevant(candidate(['Advanced Solid Tumors'], { tiers: ['tierC_pantumor'] }), adrenal)).toBe(false);
  });
});

describe('grant matching for blood cancers', () => {
  const grant = (eligible_cancers: string[]): GrantDoc => ({ ...SEED_GRANTS[0]!, eligible_cancers });
  const lymphoma = { ...PROFILE, cancerType: 'Diffuse Large B-Cell Lymphoma' };

  it('matches a blood-cancer program for a lymphoma patient', () => {
    expect(matchesCancer(grant(['Blood cancer']), lymphoma)).toBe(true);
  });

  it('does not match a solid-tumor program for a lymphoma patient', () => {
    expect(matchesCancer(grant(['Solid tumors']), lymphoma)).toBe(false);
  });

  it('matches a solid-tumor program for a sarcoma patient', () => {
    expect(matchesCancer(grant(['Solid tumors']), PROFILE)).toBe(true);
  });
});

// ClinicalTrials.gov spells it both ways (NCT06214572: "Gall Bladder
// Cancer"). Before 2026-10-17 the two-word form matched the bladder term,
// so a gallbladder trial passed a bladder patient's organ lock and failed
// a gallbladder patient's.
describe('gall bladder is biliary, not bladder', () => {
  it.each(['Gall Bladder Cancer', 'Gall-bladder carcinoma', 'Gallbladder Cancer'])('%s', (condition) => {
    expect([...organsIn(condition)]).toEqual(['biliary']);
  });

  it('still reads bladder cancer as bladder, including beside gallbladder', () => {
    expect([...organsIn('Urinary Bladder Neoplasms')]).toEqual(['bladder']);
    expect([...organsIn('Bladder and gallbladder cancers')].sort()).toEqual(['biliary', 'bladder']);
  });
});
