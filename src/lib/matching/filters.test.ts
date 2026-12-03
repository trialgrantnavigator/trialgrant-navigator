import { describe, expect, it } from 'vitest';
import type { KeptTrial } from '@/lib/gates';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import { filterOptions, matchesFilter } from './filters';

const PATIENT: PatientProfile = {
  relationship: 'self', age: 60, biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma', cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D'], priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Chicago, IL 60661',
  travelWillingness: 'willing_with_grant', language: 'en',
};

function site(isLocalRecruiting: boolean): TrialSite {
  return {
    facility: 'Site', city: 'Chicago', state: 'Illinois', country: 'United States',
    countryCode: 'US', postalCode: null, status: 'recruiting',
    lat: null, lon: null, distanceMiles: null, isLocalRecruiting,
  };
}

function kept(id: string, opts: { biomarker?: boolean; local?: boolean; phase?: string } = {}): KeptTrial {
  const candidate: TrialCandidate = {
    candidateId: id, nctId: id, localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'A study', phase: opts.phase ?? 'Phase 2',
    studyType: 'Interventional', primaryPurpose: 'TREATMENT',
    minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
    conditions: ['Pancreatic Cancer'], biomarkers: opts.biomarker ? ['KRAS'] : [],
    recruitingStatus: 'recruiting', briefSummary: '',
    sites: [site(opts.local ?? false)], studyUrl: '', lastSyncedUtc: null, synthetic: false,
  };
  return { trial: { candidateId: id } as KeptTrial['trial'], candidate, organVerdict: 'match' };
}

describe('matchesFilter', () => {
  it('reads phase from the registry field, counting combined Phase 2/3 trials', () => {
    for (const phase of ['Phase 3', 'PHASE3', 'Phase 2/Phase 3', 'Phase 2/3', 'Phase III']) {
      expect(matchesFilter('phase3', PATIENT, kept('a', { phase }))).toBe(true);
    }
    for (const phase of ['Phase 2', 'Phase 1/Phase 2', 'PHASE1', 'Early Phase 1', '']) {
      expect(matchesFilter('phase3', PATIENT, kept('a', { phase }))).toBe(false);
    }
  });

  it('uses the same near and biomarker checks as the result groups', () => {
    expect(matchesFilter('near', PATIENT, kept('a', { local: true }))).toBe(true);
    expect(matchesFilter('near', PATIENT, kept('a'))).toBe(false);
    expect(matchesFilter('biomarker', PATIENT, kept('a', { biomarker: true }))).toBe(true);
    expect(matchesFilter('biomarker', PATIENT, kept('a'))).toBe(false);
  });
});

describe('filterOptions', () => {
  it('lists every filter with its count, marking the ones that would not narrow the list', () => {
    const list = [
      kept('a', { local: true, biomarker: true, phase: 'Phase 3' }),
      kept('b', { local: true, biomarker: true }),
      kept('c', { biomarker: true }),
    ];
    expect(filterOptions(PATIENT, list)).toEqual([
      { filter: 'near', count: 2, narrows: true },
      // Every trial matches, so picking it would change nothing.
      { filter: 'biomarker', count: 3, narrows: false },
      { filter: 'phase3', count: 1, narrows: true },
    ]);
    expect(filterOptions(PATIENT, [kept('d')]).map((o) => o.narrows)).toEqual([false, false, false]);
  });
});
