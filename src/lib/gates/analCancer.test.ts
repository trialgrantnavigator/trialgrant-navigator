/**
 * Anal cancer had no organ profile (found 2026-10-12, an open gap in
 * progress.md). A pasted report's "anal squamous cell carcinoma" left the
 * cancer type blank, the organ lock could not run for these patients, and
 * "solid tumors" assistance programs never matched them.
 *
 * The collision cases matter more than usual here: of 253 recruiting trials
 * whose conditions mention anal/anus (ClinicalTrials.gov, 2026-10-12), most
 * are not cancer at all -- fistulas, fissures, incontinence, sphincter
 * injuries -- so a bare "anal" would repeat the Traumatic Brain Injury bug.
 */

import { describe, expect, it } from 'vitest';
import { SEED_GRANTS } from '@/data/seedGrants';
import { extractCancerType } from '@/lib/redaction/extract';
import type { GrantDoc, PatientProfile, TrialCandidate } from '@/types';
import { evaluateOrganLock, matchesCancer, organsIn } from './index';

const organs = (text: string) => [...organsIn(text)].sort();

describe('anal cancer: recognized in real registry condition text', () => {
  it.each([
    'Anal Cancer',
    'Anal Squamous Cell Carcinoma',
    'HPV-Related Anal Squamous Cell Carcinoma',
    'Anal Canal Cancer',
    'Squamous Cell Carcinoma of the Anus',
    'Squamous Cell Carcinoma of Anal Canal',
    'Malignant Neoplasm of Anal Canal',
    'Metastatic Anal Canal Carcinoma',
    'Localized Anal Margin Carcinoma',
    'Stage IIIB Anal Cancer AJCC v8',
    'Anal Neoplasms',
    'Anus Neoplasms',
    'Cancer Anal Canal',
    'Gastrointestinal Cancers - Anus',
    'Anorectal Cancer',
    'Cáncer de ano',
    'Carcinoma del canal anal',
    'Cáncer anal',
  ])('%s', (text) => {
    expect(organsIn(text).has('anal')).toBe(true);
  });
});

describe('anal cancer: non-cancer and precancer conditions stay out', () => {
  it.each([
    'Anal Fistula',
    'Perianal Fistula Due to Crohn\'s Disease',
    'Fistula-in-Ano',
    'Chronic Anal Fissure',
    'Anal Incontinence',
    'Obstetric Anal Sphincter Injury',
    'Anorectal Malformations',
    'Anal HSIL',
    'Anal High Grade Squamous Intraepithelial Lesion',
    'Anal Intraepithelial Neoplasia',
    'Anal Dysplasia',
    'Anal HPV Infection',
    'Proctectomy With Ileal Pouch-Anal Anastomosis',
    'Postoperative Pain Analysis',
    'Cáncer año 2020',
  ])('%s', (text) => {
    expect(organs(text)).toEqual([]);
  });
});

describe('anal cancer: read from a pasted report', () => {
  it.each([
    ['Diagnosis: Anal squamous cell carcinoma, Stage IIIB.', 'Anal Squamous Cell Carcinoma'],
    ['Diagnosis: Squamous cell carcinoma of the anal canal.', 'Anal Squamous Cell Carcinoma'],
    ['Diagnosis: Squamous cell carcinoma of the anus, p16 positive.', 'Anal Squamous Cell Carcinoma'],
    ['I was diagnosed with anal cancer last year.', 'Anal Cancer'],
  ])('%s', (text, expected) => {
    expect(extractCancerType(text)).toBe(expected);
  });

  it('labels it so the organ lock recognizes it', () => {
    expect(organs('Anal Squamous Cell Carcinoma')).toEqual(['anal']);
    expect(organs('Anal Cancer')).toEqual(['anal']);
  });

  // The organ lock joins a trial's conditions with " | " before matching.
  it('does not join two separate conditions into one', () => {
    expect(organs('Rectal Cancer | Anal Canal')).toEqual(['colorectal']);
  });

  it('does not read an anal fistula history as a cancer type', () => {
    expect(extractCancerType('History: anal fistula repair 2019. No malignancy.')).toBeNull();
  });
});

function candidate(conditions: string[]): TrialCandidate {
  return {
    candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'A study', phase: 'Phase 2', studyType: 'INTERVENTIONAL',
    primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL',
    eligibilityCriteria: '', conditions, biomarkers: [], recruitingStatus: 'recruiting',
    briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
  };
}

describe('anal cancer: organ lock and programs', () => {
  it('removes a rectal-only trial for an anal cancer patient', () => {
    expect(evaluateOrganLock(candidate(['Rectal Cancer']), 'Anal Squamous Cell Carcinoma').verdict).toBe('mismatch');
  });

  it('keeps an anal cancer trial for an anal cancer patient', () => {
    expect(evaluateOrganLock(candidate(['Anal Cancer', 'HPV-Related Anal Squamous Cell Carcinoma']), 'Anal Cancer').verdict).toBe('match');
  });

  it('matches "solid tumors" assistance programs', () => {
    const profile = {
      relationship: 'self', age: 58, biologicalSex: 'female', cancerType: 'Anal Cancer',
      cancerStage: 'Stage IIIB', biomarkers: [], priorTherapyLines: null, priorTreatments: '',
      country: 'United States', countryCode: 'US', locationText: 'Denver, Colorado',
      travelWillingness: 'willing_with_grant', language: 'en',
    } as PatientProfile;
    const grant: GrantDoc = { ...SEED_GRANTS[0]!, eligible_cancers: ['Solid tumors'] };
    expect(matchesCancer(grant, profile)).toBe(true);
  });
});
