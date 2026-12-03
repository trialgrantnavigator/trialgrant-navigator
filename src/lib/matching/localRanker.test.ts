/**
 * Regression coverage for the deterministic local ranker.
 *
 * This module had no test file before this change, unlike every sibling in
 * src/lib/ — part of why two real defects shipped unnoticed: a pan-tumor
 * basket trial announcing itself by an unrelated organ (conditions[0] is
 * registry order, not relevance), and a "biomarker match" tier that required
 * two co-occurring biomarker hits, which an exact gene+variant match on a
 * single-mutation trial almost never produced.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import { createLocalRanker } from './localRanker';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D', 'TP53 R273H', 'CDKN2A'],
  priorTherapyLines: null,
  priorTreatments: '',
  country: 'United States',
  countryCode: 'US',
  locationText: 'Chicago, IL 60661',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function makeCandidate(overrides: Partial<TrialCandidate>): TrialCandidate {
  return {
    candidateId: 'NCT00000001',
    nctId: 'NCT00000001',
    localTrialId: null,
    source: 'clinicaltrials_gov',
    tiers: ['tierA_national'],
    title: 'Sample Study',
    phase: 'Phase 1',
    studyType: 'Interventional',
    primaryPurpose: 'TREATMENT',
    minAgeYears: null,
    maxAgeYears: null,
    eligibleSex: 'ALL',
    eligibilityCriteria: '',
    conditions: ['Pancreatic Cancer'],
    biomarkers: [],
    recruitingStatus: 'recruiting',
    briefSummary: '',
    sites: [],
    studyUrl: 'https://clinicaltrials.gov/study/NCT00000001',
    lastSyncedUtc: null,
    synthetic: true,
    ...overrides,
  };
}

describe('createLocalRanker — condition naming', () => {
  it('names the condition matching the patient organ, not whichever the registry listed first', async () => {
    // Reproduces the observed defect: a multi-condition registry entry lists
    // an unrelated organ first.
    const candidate = makeCandidate({
      conditions: ['Non-Small Cell Lung Cancer', 'Pancreatic Cancer', 'Colorectal Cancer'],
      biomarkers: ['KRAS'],
      title: 'Study of a KRAS Inhibitor',
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rationale).toContain('Pancreatic Cancer');
    expect(result?.rationale).not.toContain('Non-Small Cell Lung Cancer');
  });

  it('describes a pan-tumor basket trial as pan-tumor rather than naming an unrelated organ', async () => {
    const candidate = makeCandidate({
      conditions: ['Non-Small Cell Lung Cancer', 'Advanced Solid Tumors'],
      biomarkers: ['KRAS G12D'],
      title: 'Phase 1 Study in Unresectable, Advanced, and/or Metastatic Solid Tumors',
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rationale).toContain('solid tumors, regardless of primary site');
    expect(result?.rationale).not.toContain('Non-Small Cell Lung Cancer');
  });

  it('falls back to the first listed condition when none names a recognized organ', async () => {
    const candidate = makeCandidate({ conditions: ['Rare Genetic Syndrome X'] });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rationale).toContain('Rare Genetic Syndrome X');
  });

  it('translates the pan-tumor phrase in Spanish output', async () => {
    const candidate = makeCandidate({
      conditions: ['Non-Small Cell Lung Cancer', 'Advanced Solid Tumors'],
      biomarkers: ['KRAS G12D'],
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'es');

    expect(result?.rationale).toContain('tumores sólidos, independientemente del sitio primario');
  });
});

describe('createLocalRanker — rating tier', () => {
  it('rates a trial with exactly one actionable biomarker hit as a biomarker match', async () => {
    // The real-world case that surfaced this: a trial written around one
    // specific gene, matching only one of the patient's several biomarkers.
    const candidate = makeCandidate({
      conditions: ['Pancreatic Cancer'],
      biomarkers: ['KRAS'],
      title: 'Study of a KRAS G12D Inhibitor',
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rating).toBe('BIOMARKER MATCH');
  });

  it('rates a trial with two actionable biomarker hits as a biomarker match', async () => {
    const candidate = makeCandidate({
      conditions: ['Pancreatic Cancer'],
      biomarkers: ['KRAS', 'TP53'],
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rating).toBe('BIOMARKER MATCH');
  });

  it('rates a trial with no actionable biomarker overlap as worth reviewing, not a condition match', async () => {
    const candidate = makeCandidate({
      conditions: ['Pancreatic Cancer'],
      biomarkers: ['BRAF V600E'],
    });

    const [result] = await createLocalRanker().match(PATIENT, [candidate], 'en');

    expect(result?.rating).toBe('WORTH REVIEWING');
  });

  it('does not credit a non-actionable biomarker result (wild-type) as a hit', async () => {
    const patient: PatientProfile = { ...PATIENT, biomarkers: ['BRCA1 wild-type'] };
    const candidate = makeCandidate({ conditions: ['Pancreatic Cancer'], biomarkers: ['BRCA1'] });

    const [result] = await createLocalRanker().match(patient, [candidate], 'en');

    expect(result?.rating).toBe('WORTH REVIEWING');
  });
});

describe('createLocalRanker — line-of-therapy filtering', () => {
  // Reproduces a real result: a treatment-naive-only trial was a top-3 match
  // for a patient with a documented prior line, because this path never read
  // eligibility text at all -- lineOfTherapy.ts existed, and only the model
  // path ever consulted it.
  it('excludes a treatment-naive-only trial for a patient with a documented prior line', async () => {
    const patient: PatientProfile = { ...PATIENT, priorTherapyLines: 1, priorTreatments: 'osimertinib' };
    const candidate = makeCandidate({
      eligibilityCriteria:
        'Inclusion Criteria:\nPatient must not have had any prior systemic treatment for metastatic disease.', // NCT04181060's actual wording
    });

    const results = await createLocalRanker().match(patient, [candidate], 'en');

    expect(results).toHaveLength(0);
  });

  it('excludes a prior-therapy-required trial for a treatment-naive patient', async () => {
    const patient: PatientProfile = { ...PATIENT, priorTherapyLines: 0, priorTreatments: '' };
    const candidate = makeCandidate({
      eligibilityCriteria: 'Inclusion Criteria:\nAt least 2 prior lines of therapy required.',
    });

    const results = await createLocalRanker().match(patient, [candidate], 'en');

    expect(results).toHaveLength(0);
  });

  it('keeps a trial whose criteria do not mention line of therapy at all', async () => {
    const patient: PatientProfile = { ...PATIENT, priorTherapyLines: 1, priorTreatments: 'osimertinib' };
    const candidate = makeCandidate({ eligibilityCriteria: 'Inclusion Criteria:\nAge 18 or older.' });

    const results = await createLocalRanker().match(patient, [candidate], 'en');

    expect(results).toHaveLength(1);
  });

  // A trial with both an untreated cohort and a treated cohort fits either
  // patient -- the same "compatible" verdict the model path already applies.
  it('keeps a trial whose criteria accept either an untreated or a previously treated patient', async () => {
    const patient: PatientProfile = { ...PATIENT, priorTherapyLines: 1, priorTreatments: 'osimertinib' };
    const candidate = makeCandidate({
      eligibilityCriteria: 'Inclusion Criteria:\nTreatment-naive or have received prior therapy.',
    });

    const results = await createLocalRanker().match(patient, [candidate], 'en');

    expect(results).toHaveLength(1);
  });

  it('does not filter on line of therapy when the patient has not stated any', async () => {
    const patient: PatientProfile = { ...PATIENT, priorTherapyLines: null };
    const candidate = makeCandidate({
      eligibilityCriteria:
        'Inclusion Criteria:\nPatient must not have had any prior systemic treatment for metastatic disease.',
    });

    const results = await createLocalRanker().match(patient, [candidate], 'en');

    expect(results).toHaveLength(1);
  });
});

describe('createLocalRanker — same search, same list', () => {
  it('returns the same trials in the same order whatever order the registry sent them', async () => {
    // Found 2026-10-15 by searching the beta profiles twice and shuffling
    // the pool: equally scored trials kept the registry's order, so with
    // more ties than the 25 shown, which ones made the cut depended on
    // the order the registry happened to return them in.
    const pool = Array.from({ length: 30 }, (_, i) => {
      const id = `NCT${String(i + 1).padStart(8, '0')}`;
      return makeCandidate({ candidateId: id, nctId: id, studyUrl: `https://clinicaltrials.gov/study/${id}` });
    });
    const ids = async (candidates: TrialCandidate[]) =>
      (await createLocalRanker().match(PATIENT, candidates, 'en')).map((t) => t.nctId);

    const forward = await ids(pool);
    expect(await ids([...pool].reverse())).toEqual(forward);
  });
});
