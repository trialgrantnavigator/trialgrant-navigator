/**
 * The safety gates run on the pool before the shortlist is cut (2026-11-04).
 * Before, they ran only on what the model (or the ranking without AI)
 * returned: over 31 beta profiles, 142 places in the model's 40-trial
 * shortlists, often the top-ranked one, went to trials the gates then
 * removed, and the ranking without AI showed fewer than its 25.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import type { CtgovStudy } from '@/lib/retrieval/ctgovTypes';
import type { MatchProvider } from '@/lib/matching/localRanker';

const US = readFileSync(join(import.meta.dirname, '../../public/geo/us-zips.json'), 'utf8');

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 50,
  biologicalSex: 'female',
  cancerType: 'Triple-Negative Breast Cancer',
  cancerStage: 'Stage IV',
  biomarkers: ['triple-negative'],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Raleigh, NC',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function breastStudy(nctId: string, title: string, conditions: string[]): CtgovStudy {
  return {
    protocolSection: {
      identificationModule: { nctId, briefTitle: title },
      statusModule: { overallStatus: 'RECRUITING' },
      descriptionModule: { briefSummary: title },
      conditionsModule: { conditions, keywords: [] },
      designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE3'], designInfo: { primaryPurpose: 'TREATMENT' } },
      contactsLocationsModule: {
        locations: [
          {
            facility: 'Cancer Center',
            city: 'Raleigh',
            state: 'North Carolina',
            zip: '27607',
            country: 'United States',
            status: 'RECRUITING',
            geoPoint: { lat: 35.79, lon: -78.68 },
          },
        ],
      },
    },
  } as CtgovStudy;
}

// Real-world shape: NCT06312176 required HR+/HER2- disease and reached a
// triple-negative patient before the receptor gate existed.
const HR_POSITIVE = breastStudy('NCT-SYN-30001', 'An Antibody-Drug Conjugate in HR+/HER2- Metastatic Breast Cancer', ['Breast Cancer', 'HR+/HER2- Breast Cancer']);
const TNBC = breastStudy('NCT-SYN-30002', 'An Antibody-Drug Conjugate in Metastatic Triple-Negative Breast Cancer', ['Triple Negative Breast Cancer']);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = String(url).includes('clinicaltrials.gov') ? { totalCount: 2, studies: [HR_POSITIVE, TNBC] } : JSON.parse(US);
      return { ok: true, json: async () => body } as Response;
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('candidates the matcher chooses from', () => {
  it('never include a trial the safety gates would remove', async () => {
    const { runPipeline } = await import('./pipeline');
    let offered: TrialCandidate[] = [];
    const provider: MatchProvider = {
      kind: 'local',
      async match(_profile, candidates): Promise<LlmMatchedTrial[]> {
        offered = candidates;
        return [];
      },
    };

    const result = await runPipeline({ profile: PATIENT, supplementalTrials: [], grants: [], provider });

    expect(result.pool.map((c) => c.candidateId).sort()).toEqual(['NCT-SYN-30001', 'NCT-SYN-30002']);
    expect(offered.map((c) => c.candidateId)).toEqual(['NCT-SYN-30002']);
  });

  it('showableCandidates drops the HR+ trial for a triple-negative patient and keeps the TNBC one', async () => {
    const { showableCandidates } = await import('@/lib/gates');
    const { normalizeCtgovStudy } = await import('@/lib/retrieval');
    const pool = [HR_POSITIVE, TNBC].map((s) => normalizeCtgovStudy(s, { synthetic: true })!);
    expect(showableCandidates(pool, PATIENT).map((c) => c.candidateId)).toEqual(['NCT-SYN-30002']);
  });
});
