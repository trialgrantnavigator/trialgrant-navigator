/**
 * The "near you" searches use a real radius, not the city's name (2026-11-04).
 * `query.locn=Raleigh, NC` only finds sites in a city called Raleigh, so the
 * Chapel Hill and Durham trials 25 miles away were never retrieved; over 31
 * US beta profiles, 577 of 1,628 nearby same-cancer treatment trials never
 * reached the pool. Real US table.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientProfile, RetrievalTier } from '@/types';
import type { CtgovQuery, CtgovStudy } from './ctgovTypes';
import type { TrialSearchTransport } from './transport';
import { buildTierQueries } from './query';

const US = readFileSync(join(import.meta.dirname, '../../../public/geo/us-zips.json'), 'utf8');

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 62,
  biologicalSex: 'female',
  cancerType: 'Non-Small Cell Lung Cancer',
  cancerStage: 'Stage IV',
  biomarkers: ['EGFR exon 19 deletion'],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Raleigh, NC',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

const RALEIGH = { lat: 35.7804, lon: -78.6391 };

/** A lung trial recruiting only in Chapel Hill, 25 miles from Raleigh, that
 *  names no biomarker: only the condition-only local search finds it. */
const CHAPEL_HILL_TRIAL: CtgovStudy = {
  protocolSection: {
    identificationModule: { nctId: 'NCT-SYN-20001', briefTitle: 'Chemo-Immunotherapy in Metastatic Non-Small Cell Lung Cancer' },
    statusModule: { overallStatus: 'RECRUITING' },
    descriptionModule: { briefSummary: 'For metastatic non-small cell lung cancer.' },
    conditionsModule: { conditions: ['Non-Small Cell Lung Cancer'], keywords: [] },
    designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE3'], designInfo: { primaryPurpose: 'TREATMENT' } },
    contactsLocationsModule: {
      locations: [
        {
          facility: 'University Cancer Center',
          city: 'Chapel Hill',
          state: 'North Carolina',
          zip: '27514',
          country: 'United States',
          status: 'RECRUITING',
          geoPoint: { lat: 35.9132, lon: -79.0558 },
        },
      ],
    },
  },
} as CtgovStudy;

function recordingTransport(results: Partial<Record<RetrievalTier, CtgovStudy[]>> = {}) {
  const calls: Array<{ tier: RetrievalTier; params: CtgovQuery }> = [];
  const transport: TrialSearchTransport = {
    name: 'recording',
    synthetic: true,
    async searchClinicalTrialsGov(tier, params) {
      calls.push({ tier, params });
      const studies = results[tier] ?? [];
      return { totalCount: studies.length, studies };
    },
    async searchNci() {
      return [];
    },
    async searchIsrctn() {
      return [];
    },
  };
  return { transport, calls };
}

describe('buildTierQueries with the patient located', () => {
  it('searches a 60-mile radius around the coordinate, not the city name, in both local tiers', () => {
    const local = buildTierQueries(PATIENT, RALEIGH).filter((q) => q.tier.startsWith('tier0'));
    expect(local.map((q) => q.tier)).toEqual(['tier0_local', 'tier0_local_condition']);
    for (const query of local) {
      expect(query.params['filter.geo']).toBe('distance(35.78,-78.64,60mi)');
      expect(query.params['query.locn']).toBeUndefined();
    }
  });

  it('adds a local search by cancer type alone, with pages of 100', () => {
    const queries = buildTierQueries(PATIENT, RALEIGH);
    const markers = queries.find((q) => q.tier === 'tier0_local');
    const condition = queries.find((q) => q.tier === 'tier0_local_condition');
    expect(markers?.params['query.term']).toBe('EGFR exon 19 deletion OR EGFR');
    expect(condition?.params['query.term']).toBeUndefined();
    expect(condition?.params['query.cond']).toBe(markers?.params['query.cond']);
    expect(condition?.params.pageSize).toBe(100);
  });

  it('runs one local search, already by cancer type alone, when there are no biomarkers', () => {
    const local = buildTierQueries({ ...PATIENT, biomarkers: [] }, RALEIGH).filter((q) => q.tier.startsWith('tier0'));
    expect(local.map((q) => q.tier)).toEqual(['tier0_local']);
    expect(local[0]?.params['query.term']).toBeUndefined();
    expect(local[0]?.params.pageSize).toBe(100);
  });

  it('falls back to the typed text when no coordinate was found', () => {
    for (const query of buildTierQueries(PATIENT, null).filter((q) => q.tier.startsWith('tier0'))) {
      expect(query.params['query.locn']).toBe('Raleigh, NC');
      expect(query.params['filter.geo']).toBeUndefined();
    }
  });
});

describe('geocodePatient and the pool', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => JSON.parse(US) }) as Response));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('places a typed city and state from the bundled table', async () => {
    const { geocodePatient } = await import('./proximity');
    const coords = await geocodePatient(PATIENT);
    expect(coords?.lat).toBeCloseTo(35.78, 1);
    expect(coords?.lon).toBeCloseTo(-78.64, 1);
  });

  it('gives no coordinate for a name shared by several places, or no location', async () => {
    const { geocodePatient } = await import('./proximity');
    expect(await geocodePatient({ ...PATIENT, locationText: 'Springfield' })).toBeNull();
    expect(await geocodePatient({ ...PATIENT, locationText: ' ' })).toBeNull();
  });

  it('asks the registry for the radius and keeps a nearby trial in another town', async () => {
    const { assembleCandidatePool } = await import('./pool');
    const { transport, calls } = recordingTransport({ tier0_local_condition: [CHAPEL_HILL_TRIAL] });
    const pool = await assembleCandidatePool(PATIENT, { transport, supplementalTrials: [] });

    const local = calls.find((c) => c.tier === 'tier0_local');
    expect(local?.params['filter.geo']).toMatch(/^distance\(35\.\d\d,-78\.\d\d,60mi\)$/);
    expect(local?.params['query.locn']).toBeUndefined();

    const found = pool.candidates.find((c) => c.candidateId === 'NCT-SYN-20001');
    expect(found?.sites[0]?.isLocalRecruiting).toBe(true);
    expect(found?.sites[0]?.distanceMiles).toBeLessThan(30);
  });
});
