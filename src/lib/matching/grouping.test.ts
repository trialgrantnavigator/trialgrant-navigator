/**
 * Tests for result grouping.
 *
 * This decides what a patient sees first and in what company, so the two
 * properties that must hold are that nothing is lost and nothing appears
 * twice — a duplicated trial reads as two separate options, and a dropped one
 * is invisible with no indication it existed.
 */

import { describe, expect, it } from 'vitest';
import type { KeptTrial } from '@/lib/gates';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import { flattenGroups, groupTrials } from './grouping';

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

function kept(id: string, opts: { biomarker?: boolean; local?: boolean } = {}): KeptTrial {
  const candidate: TrialCandidate = {
    candidateId: id, nctId: id, localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'A study', phase: 'Phase 2',
    studyType: 'Interventional', primaryPurpose: 'TREATMENT',
    minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
    conditions: ['Pancreatic Cancer'], biomarkers: opts.biomarker ? ['KRAS'] : [],
    recruitingStatus: 'recruiting', briefSummary: '',
    sites: [site(opts.local ?? false)], studyUrl: '', lastSyncedUtc: null, synthetic: false,
  };
  return { trial: { candidateId: id } as KeptTrial['trial'], candidate, organVerdict: 'match' };
}

describe('groupTrials', () => {
  it('sorts a biomarker match into best, a local-only trial into nearest, the rest into other', () => {
    const groups = groupTrials(PATIENT, [
      kept('bio', { biomarker: true }),
      kept('local', { local: true }),
      kept('plain'),
    ]);
    expect(groups.map((g) => g.key)).toEqual(['best', 'nearest', 'other']);
    expect(groups[0]?.items.map((i) => i.candidate.candidateId)).toEqual(['bio']);
    expect(groups[1]?.items.map((i) => i.candidate.candidateId)).toEqual(['local']);
    expect(groups[2]?.items.map((i) => i.candidate.candidateId)).toEqual(['plain']);
  });

  it('puts a trial that is both local and biomarker-matched first in best, not in nearest', () => {
    // The strongest possible option: right for them AND reachable. It must not
    // be demoted into the weaker "closest to you" bucket.
    const groups = groupTrials(PATIENT, [
      kept('bio-far', { biomarker: true }),
      kept('bio-local', { biomarker: true, local: true }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe('best');
    expect(groups[0]?.items.map((i) => i.candidate.candidateId)).toEqual(['bio-local', 'bio-far']);
  });

  it('never places a trial in two groups', () => {
    const input = [
      kept('a', { biomarker: true, local: true }),
      kept('b', { biomarker: true }),
      kept('c', { local: true }),
      kept('d'),
    ];
    const ids = flattenGroups(groupTrials(PATIENT, input)).map((i) => i.candidate.candidateId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('loses nothing — every kept trial survives grouping', () => {
    const input = Array.from({ length: 25 }, (_, i) =>
      kept(`NCT${i}`, { biomarker: i % 3 === 0, local: i % 4 === 0 }),
    );
    expect(flattenGroups(groupTrials(PATIENT, input))).toHaveLength(25);
  });

  it('omits groups that would be empty rather than showing a bare heading', () => {
    const groups = groupTrials(PATIENT, [kept('only', { biomarker: true })]);
    expect(groups.map((g) => g.key)).toEqual(['best']);
  });

  it('preserves ranked order within a group', () => {
    const input = ['first', 'second', 'third'].map((id) => kept(id));
    const [group] = groupTrials(PATIENT, input);
    expect(group?.items.map((i) => i.candidate.candidateId)).toEqual(['first', 'second', 'third']);
  });

  it('returns nothing for an empty result set', () => {
    expect(groupTrials(PATIENT, [])).toEqual([]);
  });
});
