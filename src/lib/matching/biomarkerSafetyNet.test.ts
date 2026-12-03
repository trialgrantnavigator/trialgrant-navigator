/**
 * Tests for the AI-omission safety net.
 *
 * Real case (Profile #2, 2026-09-25): NCT05855200, a perioperative
 * dostarlimab trial precisely matched to a Stage III dMMR/MSI-H colorectal
 * patient, ranked #1 by the deterministic scorer — ahead of every other
 * candidate, having already passed every safety gate — and the model still
 * did not select it, with no error and no visible reason. This is the one
 * "missing trial" case this project's investigation confirmed was genuinely
 * about the model's own choice, not a retrieval or gate bug.
 */

import { describe, expect, it } from 'vitest';
import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import { ensureTopBiomarkerMatchIncluded } from './biomarkerSafetyNet';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 55,
  biologicalSex: 'unspecified',
  cancerType: 'Colorectal Adenocarcinoma',
  cancerStage: 'Stage III',
  biomarkers: ['MSI-H'],
  priorTherapyLines: 0,
  priorTreatments: '',
  country: 'United Kingdom',
  countryCode: 'GB',
  locationText: 'London',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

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
    conditions: ['Colorectal Cancer'],
    biomarkers: [],
    recruitingStatus: 'recruiting',
    briefSummary: '',
    sites: [],
    studyUrl: 'https://clinicaltrials.gov/study/NCT00000001',
    lastSyncedUtc: null,
    synthetic: false,
    ...overrides,
  };
}

function matchedTrial(candidateId: string): LlmMatchedTrial {
  return {
    candidateId,
    nctId: candidateId,
    title: 'An AI-selected trial',
    phase: 'Phase 2',
    rating: 'Worth reviewing',
    rationale: 'placeholder',
    hospital: '',
    studyUrl: '',
  };
}

describe('ensureTopBiomarkerMatchIncluded', () => {
  it('adds back a real biomarker match the model silently dropped', () => {
    const dropped = candidate({
      candidateId: 'NCT05855200',
      nctId: 'NCT05855200',
      title: 'Perioperative Dostarlimab in dMMR/MSI-H Colorectal Cancer',
      conditions: ['Colorectal Cancer'],
      biomarkers: ['MSI-H', 'dMMR'],
    });
    const selectedByAi = [matchedTrial('NCT00000099')];
    const pool = [dropped, candidate({ candidateId: 'NCT00000099', biomarkers: [] })];

    const result = ensureTopBiomarkerMatchIncluded(selectedByAi, pool, PATIENT);

    expect(result).toHaveLength(2);
    expect(result.map((t) => t.candidateId)).toContain('NCT05855200');
  });

  it('does nothing when the model already included the top biomarker match', () => {
    const match = candidate({ candidateId: 'NCT05855200', biomarkers: ['MSI-H'] });
    const selectedByAi = [matchedTrial('NCT05855200')];

    const result = ensureTopBiomarkerMatchIncluded(selectedByAi, [match], PATIENT);

    expect(result).toEqual(selectedByAi);
  });

  it('does nothing when no candidate has a genuine biomarker match', () => {
    const noMatch = candidate({ biomarkers: [] });
    const selectedByAi = [matchedTrial('NCT00000099')];

    const result = ensureTopBiomarkerMatchIncluded(selectedByAi, [noMatch, candidate({ candidateId: 'NCT00000099' })], PATIENT);

    expect(result).toEqual(selectedByAi);
  });

  it('does not add back a match that conflicts with the patient’s line of therapy', () => {
    // Same fix the local ranker already needed: a match that is not actually
    // safe for this patient must not be reintroduced by a safety net whose
    // whole purpose is catching a *good* omission, not a bad one.
    const untreatedOnly = candidate({
      candidateId: 'NCT05855200',
      biomarkers: ['MSI-H'],
      eligibilityCriteria: 'Inclusion Criteria:\n* Treatment-naive patients only.',
    });
    const treatedPatient: PatientProfile = { ...PATIENT, priorTherapyLines: 2 };
    const selectedByAi: LlmMatchedTrial[] = [];

    const result = ensureTopBiomarkerMatchIncluded(selectedByAi, [untreatedOnly], treatedPatient);

    expect(result).toEqual([]);
  });

  it('picks the strongest match when several candidates qualify', () => {
    const weaker = candidate({
      candidateId: 'NCT00000002',
      conditions: ['Advanced Solid Tumors'],
      biomarkers: ['MSI-H'],
    });
    const stronger = candidate({
      candidateId: 'NCT00000003',
      conditions: ['Colorectal Cancer'],
      biomarkers: ['MSI-H'],
      sites: [
        {
          facility: 'Royal Marsden',
          city: 'London',
          state: '',
          country: 'United Kingdom',
          countryCode: 'GB',
          postalCode: null,
          status: 'recruiting',
          lat: null,
          lon: null,
          distanceMiles: null,
          isLocalRecruiting: true,
          contact: null,
        },
      ],
    });

    const result = ensureTopBiomarkerMatchIncluded([], [weaker, stronger], PATIENT);

    expect(result.map((t) => t.candidateId)).toEqual(['NCT00000003']);
  });

  it('states its own provenance honestly in the rationale', () => {
    const match = candidate({ candidateId: 'NCT05855200', biomarkers: ['MSI-H'] });
    const result = ensureTopBiomarkerMatchIncluded([], [match], PATIENT);
    expect(result[0]?.rationale).toMatch(/added automatically/i);
    expect(result[0]?.rationale).toMatch(/MSI-H/);
  });
});
