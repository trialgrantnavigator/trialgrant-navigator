/**
 * Tests for the shared candidate scoring.
 *
 * Since retrieval began paging, the pool can hold several hundred candidates
 * while only a few dozen fit in the prompt. That makes this ordering the thing
 * that decides which trials a patient can possibly be shown — everything below
 * the cap is invisible regardless of how good the gates are.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import { biomarkerHits, rankCandidates, scoreCandidate } from './score';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D', 'TP53 R273H'],
  priorTherapyLines: null,
  priorTreatments: '',
  country: 'United States',
  countryCode: 'US',
  locationText: 'Chicago, IL 60661',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function site(overrides: Partial<TrialSite> = {}): TrialSite {
  return {
    facility: 'Site', city: 'Chicago', state: 'Illinois', country: 'United States',
    countryCode: 'US', postalCode: null, status: 'recruiting',
    lat: null, lon: null, distanceMiles: null, isLocalRecruiting: false,
    ...overrides,
  };
}

function candidate(overrides: Partial<TrialCandidate> = {}): TrialCandidate {
  return {
    candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null,
    source: 'clinicaltrials_gov', tiers: ['tierA_national'],
    title: 'A study', phase: 'Phase 2', studyType: 'Interventional',
    primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null,
    eligibleSex: 'ALL', eligibilityCriteria: '',
    conditions: ['Pancreatic Cancer'], biomarkers: [],
    recruitingStatus: 'recruiting', briefSummary: '', sites: [site()],
    studyUrl: '', lastSyncedUtc: null, synthetic: false,
    ...overrides,
  };
}

describe('biomarkerHits', () => {
  it('matches the gene symbol alone, as registries commonly index it', () => {
    const c = candidate({ biomarkers: ['KRAS'] });
    expect(biomarkerHits(PATIENT, c)).toEqual(['KRAS G12D']);
  });

  it('ignores markers that describe absence', () => {
    const patient = { ...PATIENT, biomarkers: ['MSS', 'TMB-Low', 'BRCA1 wild-type'] };
    const c = candidate({ biomarkers: ['MSS', 'TMB-Low', 'BRCA1'] });
    expect(biomarkerHits(patient, c)).toEqual([]);
  });
});

describe('scoreCandidate', () => {
  it('weighs a biomarker match above a local site', () => {
    const biomarker = candidate({ candidateId: 'A', biomarkers: ['KRAS'] });
    const local = candidate({ candidateId: 'B', sites: [site({ isLocalRecruiting: true })] });
    expect(scoreCandidate(PATIENT, biomarker)).toBeGreaterThan(scoreCandidate(PATIENT, local));
  });

  it('rewards a trial found by the local tier over one found nationally', () => {
    const near = candidate({ candidateId: 'A', tiers: ['tier0_local'] });
    const national = candidate({ candidateId: 'B', tiers: ['tierA_national'] });
    expect(scoreCandidate(PATIENT, near)).toBeGreaterThan(scoreCandidate(PATIENT, national));
  });

  it('scores a wholly unrelated trial lowest', () => {
    const unrelated = candidate({
      candidateId: 'Z', conditions: ['Alopecia'], tiers: ['tierB_indication'],
      recruitingStatus: 'not_yet_recruiting', sites: [site({ isLocalRecruiting: false })],
    });
    const relevant = candidate({ candidateId: 'A', biomarkers: ['KRAS'] });
    expect(scoreCandidate(PATIENT, unrelated)).toBeLessThan(scoreCandidate(PATIENT, relevant));
  });

  it('weighs a trial naming the exact variant above one naming only the gene', () => {
    // Both are genuine hits, but "KRAS" alone also covers variants this
    // patient does not have (e.g. G12C), so it is the weaker signal.
    const exact = candidate({ candidateId: 'A', biomarkers: ['KRAS G12D'] });
    const geneOnly = candidate({ candidateId: 'B', biomarkers: ['KRAS'] });
    expect(scoreCandidate(PATIENT, exact)).toBeGreaterThan(scoreCandidate(PATIENT, geneOnly));
  });

  it('never scores a gene-only hit below what an unqualified hit scored before specificity existed', () => {
    const geneOnly = candidate({ candidateId: 'A', biomarkers: ['KRAS'] });
    const local = candidate({ candidateId: 'B', sites: [site({ isLocalRecruiting: true })] });
    expect(scoreCandidate(PATIENT, geneOnly)).toBeGreaterThan(scoreCandidate(PATIENT, local));
  });

  it('weighs an organ-matched trial above one whose organ cannot be determined', () => {
    const matched = candidate({ candidateId: 'A', conditions: ['Pancreatic Cancer'] });
    const unknown = candidate({ candidateId: 'B', conditions: ['Refractory Solid Malignancy XR-9'] });
    expect(scoreCandidate(PATIENT, matched)).toBeGreaterThan(scoreCandidate(PATIENT, unknown));
  });

  it('gives a pan-tumor basket trial some organ credit, but less than a named-organ match', () => {
    const named = candidate({ candidateId: 'A', conditions: ['Pancreatic Cancer'] });
    const basket = candidate({ candidateId: 'B', conditions: ['Solid Tumor, Adult'] });
    const unrelated = candidate({ candidateId: 'C', conditions: ['Alopecia'] });
    expect(scoreCandidate(PATIENT, named)).toBeGreaterThan(scoreCandidate(PATIENT, basket));
    expect(scoreCandidate(PATIENT, basket)).toBeGreaterThan(scoreCandidate(PATIENT, unrelated));
  });

  it('brings phase in as a minor factor, never enough to outweigh a biomarker match', () => {
    const laterPhase = candidate({ candidateId: 'A', phase: 'Phase 3' });
    const earlyPhase = candidate({ candidateId: 'B', phase: 'Phase 1' });
    expect(scoreCandidate(PATIENT, laterPhase)).toBeGreaterThan(scoreCandidate(PATIENT, earlyPhase));

    const earlyPhaseWithHit = candidate({ candidateId: 'C', phase: 'Phase 1', biomarkers: ['KRAS'] });
    const laterPhaseNoHit = candidate({ candidateId: 'D', phase: 'Phase 4' });
    expect(scoreCandidate(PATIENT, earlyPhaseWithHit)).toBeGreaterThan(scoreCandidate(PATIENT, laterPhaseNoHit));
  });
});

describe('rankCandidates', () => {
  it('orders best first', () => {
    const weak = candidate({ candidateId: 'weak', conditions: ['Alopecia'], recruitingStatus: 'not_yet_recruiting' });
    const strong = candidate({ candidateId: 'strong', biomarkers: ['KRAS'], tiers: ['tier0_local'], sites: [site({ isLocalRecruiting: true })] });
    const ranked = rankCandidates(PATIENT, [weak, strong]);
    expect(ranked[0]?.candidateId).toBe('strong');
  });

  it('is deterministic — the same search twice yields the same order', () => {
    // Without a stable tiebreak, equally-scored trials could swap places
    // between runs and the 40 that reach the model would differ each time.
    const tied = ['c', 'a', 'b'].map((id) => candidate({ candidateId: id }));
    const first = rankCandidates(PATIENT, tied).map((c) => c.candidateId);
    const second = rankCandidates(PATIENT, [...tied].reverse()).map((c) => c.candidateId);
    expect(first).toEqual(second);
    expect(first).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the array it was given', () => {
    const input = [candidate({ candidateId: 'z' }), candidate({ candidateId: 'a', biomarkers: ['KRAS'] })];
    const before = input.map((c) => c.candidateId);
    rankCandidates(PATIENT, input);
    expect(input.map((c) => c.candidateId)).toEqual(before);
  });

  it('keeps every candidate — ranking orders, it never drops', () => {
    const many = Array.from({ length: 50 }, (_, i) => candidate({ candidateId: `NCT${i}` }));
    expect(rankCandidates(PATIENT, many)).toHaveLength(50);
  });
});
