import { describe, expect, it } from 'vitest';
import { scoreCandidate } from '@/lib/matching/score';
import type { PatientProfile, TrialCandidate } from '@/types';
import { normalizePhaseText } from './ctgovTypes';

// NCI ("II", "I_II") and ISRCTN ("Phase II/III") phases in the app's own
// "Phase N" spelling (2026-10-12).
describe('normalizePhaseText', () => {
  it.each([
    ['II', 'Phase 2'], ['III', 'Phase 3'], ['IV', 'Phase 4'], ['I', 'Phase 1'],
    ['I/II', 'Phase 1/Phase 2'], ['I_II', 'Phase 1/Phase 2'], ['II_III', 'Phase 2/Phase 3'],
    ['Phase II', 'Phase 2'], ['Phase I/II', 'Phase 1/Phase 2'], ['Phase II/III', 'Phase 2/Phase 3'],
    ['Phase 3', 'Phase 3'], ['O', 'Early Phase 1'], ['0', 'Early Phase 1'],
    ['NA', 'Not Applicable'], ['N/A', 'Not Applicable'], ['Not Applicable', 'Not Applicable'], ['', 'Not Applicable'],
  ])('%s -> %s', (raw, expected) => {
    expect(normalizePhaseText(raw)).toBe(expected);
  });

  it('leaves anything it does not recognize as written', () => {
    expect(normalizePhaseText('Pilot study')).toBe('Pilot study');
  });

  it('gives an NCI phase 3 trial the same phase points as a ClinicalTrials.gov one', () => {
    const profile: PatientProfile = {
      relationship: 'self', age: 60, biologicalSex: 'female', cancerType: 'Breast Cancer', cancerStage: 'Stage IV',
      biomarkers: [], priorTherapyLines: null, priorTreatments: '', country: 'United States', countryCode: 'US',
      locationText: '', travelWillingness: 'willing_with_grant', language: 'en',
    };
    const trial = (phase: string): TrialCandidate => ({
      candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: ['tierA_national'],
      title: 'A study', phase, studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT', minAgeYears: 18, maxAgeYears: null,
      eligibleSex: 'ALL', eligibilityCriteria: '', conditions: ['Breast Cancer'], biomarkers: [], recruitingStatus: 'recruiting',
      briefSummary: '', sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
    });
    expect(scoreCandidate(profile, trial(normalizePhaseText('III')))).toBe(scoreCandidate(profile, trial('Phase 3')));
    expect(scoreCandidate(profile, trial('PHASEIII'))).toBeLessThan(scoreCandidate(profile, trial('Phase 3')));
  });
});
