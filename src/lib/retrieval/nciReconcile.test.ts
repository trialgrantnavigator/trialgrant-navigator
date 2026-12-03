/**
 * A trial that came only from NCI is checked against ClinicalTrials.gov
 * (Muse test, 2026-11-06). The ClinicalTrials.gov searches ask only for open
 * trials, so a trial closed there never enters the pool from that side, and
 * the NCI record, which calls it "Active", then looks like an unmatched open
 * trial. NCT05902169 (active, not recruiting) reached a Baltimore patient as
 * "Recruiting near you", and NCT05932862 an ovarian patient. NCT06129747,
 * which excludes BRCA carriers, reached a BRCA1 patient because NCI's text
 * has no "Exclusion Criteria:" heading for the gates to read.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import type { CtgovQuery, CtgovStudy } from './ctgovTypes';
import { normalizeNciTrial } from './nciNormalize';
import { assembleCandidatePool } from './pool';
import type { TrialSearchTransport } from './transport';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 54,
  biologicalSex: 'male',
  cancerType: 'Glioblastoma',
  cancerStage: '',
  biomarkers: [],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Baltimore, MD',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function nciTrial(nctId: string): TrialCandidate {
  return normalizeNciTrial({
    nct_id: nctId,
    nci_id: 'NCI-2023-00001',
    brief_title: 'A Glioblastoma Treatment Trial',
    current_trial_status: 'Active',
    study_protocol_type: 'Interventional',
    primary_purpose: 'Treatment',
    diseases: ['Glioblastoma'],
    eligibility_text: 'Inclusion: Glioblastoma\nExclusion: Pregnancy',
    sites: [
      {
        org_name: 'Johns Hopkins', org_city: 'Baltimore', org_state_or_province: 'MD',
        org_country: 'United States', recruitment_status: 'ACTIVE', lat: 39.29, lon: -76.61,
      },
    ],
  })!;
}

function ctgovStudy(nctId: string, overallStatus: string, criteria: string): CtgovStudy {
  return {
    protocolSection: {
      identificationModule: { nctId, briefTitle: 'A Glioblastoma Treatment Trial' },
      statusModule: { overallStatus },
      descriptionModule: { briefSummary: 'For glioblastoma.' },
      conditionsModule: { conditions: ['Glioblastoma'], keywords: [] },
      designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE3'], designInfo: { primaryPurpose: 'TREATMENT' } },
      eligibilityModule: { eligibilityCriteria: criteria },
      contactsLocationsModule: {
        locations: [{ facility: 'Johns Hopkins', city: 'Baltimore', state: 'Maryland', country: 'United States' }],
      },
    },
  } as CtgovStudy;
}

function transportWith(registry: CtgovStudy[], nci: TrialCandidate[], fails = false) {
  const lookups: CtgovQuery[] = [];
  const transport: TrialSearchTransport = {
    name: 'stub',
    synthetic: false,
    async searchClinicalTrialsGov(_tier, params) {
      const ids = (params as CtgovQuery & { 'filter.ids'?: string })['filter.ids'];
      if (!ids) return { totalCount: 0, studies: [] };
      lookups.push(params);
      if (fails) throw new Error('registry down');
      const studies = registry.filter((s) => ids.split(',').includes(s.protocolSection?.identificationModule?.nctId ?? ''));
      return { totalCount: studies.length, studies };
    },
    async searchNci() {
      return nci;
    },
    async searchIsrctn() {
      return [];
    },
  };
  return { transport, lookups };
}

const assemble = (transport: TrialSearchTransport) =>
  assembleCandidatePool(PATIENT, { transport, supplementalTrials: [], enableNci: true });

describe('trials that came only from NCI', () => {
  it('drops a trial ClinicalTrials.gov says has closed', async () => {
    const { transport } = transportWith(
      [ctgovStudy('NCT05902169', 'ACTIVE_NOT_RECRUITING', 'Inclusion Criteria:\n\n* Glioblastoma')],
      [nciTrial('NCT05902169')],
    );
    expect((await assemble(transport)).candidates).toEqual([]);
  });

  it("uses ClinicalTrials.gov's criteria, so the gates can read its exclusions", async () => {
    const criteria = 'Inclusion Criteria:\n\n* Glioblastoma\n\nExclusion Criteria:\n\n* Known BRCA 1/BRCA 2 mutations';
    const { transport } = transportWith([ctgovStudy('NCT06129747', 'RECRUITING', criteria)], [nciTrial('NCT06129747')]);
    const [candidate] = (await assemble(transport)).candidates;
    expect(candidate?.eligibilityCriteria).toBe(criteria);
    expect(candidate?.recruitingStatus).toBe('recruiting');
  });

  it('counts as listed in both registries, and keeps the NCI coordinates', async () => {
    const { transport } = transportWith(
      [ctgovStudy('NCT06129747', 'RECRUITING', 'Inclusion Criteria:\n\n* Glioblastoma')],
      [nciTrial('NCT06129747')],
    );
    const [candidate] = (await assemble(transport)).candidates;
    expect(candidate?.source).toBe('clinicaltrials_gov');
    expect(candidate?.corroboratedBy).toContain('nci_ctrp');
    expect(candidate?.sites[0]?.lat).toBe(39.29);
  });

  it('keeps a trial ClinicalTrials.gov does not know', async () => {
    const { transport } = transportWith([], [nciTrial('NCT09999999')]);
    expect((await assemble(transport)).candidates.map((c) => c.nctId)).toEqual(['NCT09999999']);
  });

  it('keeps the NCI record when the lookup fails: a slow registry never costs a result', async () => {
    const { transport } = transportWith([], [nciTrial('NCT09999999')], true);
    expect((await assemble(transport)).candidates.map((c) => c.nctId)).toEqual(['NCT09999999']);
  });

  it('asks only about trials missing from the ClinicalTrials.gov results, and not when there are none', async () => {
    const { transport, lookups } = transportWith([], []);
    await assemble(transport);
    expect(lookups).toEqual([]);
  });
});

describe("NCI's eligibility text", () => {
  // "Inclusion: ...\nExclusion: ..." has no section heading, so every gate
  // that reads the exclusion section found nothing in an NCI-only trial.
  it('is written with section headings, so the gates and cards can read it', () => {
    const candidate = normalizeNciTrial({
      nci_id: 'NCI-2023-00002',
      brief_title: 'An NCI-only trial',
      eligibility_text: 'Inclusion: Age 18 or older\nExclusion: Known BRCA 1/BRCA 2 mutations\nInclusion: ECOG 0-1',
    })!;
    expect(candidate.eligibilityCriteria).toBe(
      'Inclusion Criteria:\n\n* Age 18 or older\n* ECOG 0-1\n\nExclusion Criteria:\n\n* Known BRCA 1/BRCA 2 mutations',
    );
  });
});
