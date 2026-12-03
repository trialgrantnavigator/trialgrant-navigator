/**
 * Searching by gene as well as the report's variant (2026-10-14). "EGFR exon
 * 19 deletion" found 2 open lung trials near Houston; "OR EGFR" found 39,
 * among them two built for patients whose cancer grew on osimertinib that
 * the search had missed (NCT07100080, NCT07315113).
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile } from '@/types';
import { buildTierQueries } from './query';

const EGFR_PATIENT: PatientProfile = {
  relationship: 'self', age: 58, biologicalSex: 'female', cancerType: 'Non-Small Cell Lung Cancer',
  cancerStage: 'Stage IV', biomarkers: ['EGFR exon 19 deletion'], priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Houston, TX', travelWillingness: 'willing_with_grant', language: 'en',
};

describe('searching the registry by gene as well as variant', () => {
  const term = (biomarkers: string[]) =>
    buildTierQueries({ ...EGFR_PATIENT, biomarkers }).find((q) => q.tier === 'tierA_national')?.params['query.term'];

  it('adds the gene to a variant the registry spells differently', () => {
    expect(term(['EGFR exon 19 deletion'])).toBe('EGFR exon 19 deletion OR EGFR');
    expect(term(['ALK fusion'])).toBe('ALK fusion OR ALK');
  });

  it('never turns a negative or wild-type result into a search for the gene', () => {
    // "HER2-negative" in a breast search: receptorQuery.test.ts.
    expect(term(['KRAS wild-type'])).toBe('KRAS wild-type');
  });
});
