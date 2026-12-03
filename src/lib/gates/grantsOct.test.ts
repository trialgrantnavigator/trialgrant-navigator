/**
 * The October 7, 2026 program check,
 * against the real program list.
 */
import { describe, expect, it } from 'vitest';
import { REAL_GRANTS } from '@/data/realGrants';
import { USING_SAMPLE_PROGRAMS } from '@/data/sampleProgramList';
import { ASSISTANCE_PROGRAM_COUNT } from '@/data/assistanceProgramCount';
import type { PatientProfile } from '@/types';
import { coversTravel, filterGrants, isOpenAdultProgram } from './grantFilter';

const US_COLORECTAL: PatientProfile = {
  relationship: 'self', age: 58, biologicalSex: 'female',
  cancerType: 'Colorectal Cancer', cancerStage: 'Stage IV', biomarkers: [],
  priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Chicago, IL',
  travelWillingness: 'willing_with_grant', language: 'en',
};

describe.skipIf(USING_SAMPLE_PROGRAMS)('closed programs are not shown (Connor, 2026-10-07)', () => {
  it('leaves out Blue Hope and Lazarex for a US colorectal search', () => {
    const shown = filterGrants(REAL_GRANTS, US_COLORECTAL, { hasLocalSite: true, nearestSiteMiles: 0 }).map((g) => g.grant.grantId);
    expect(shown).not.toContain('colorectal_cancer_alliance_blue_hope');
    expect(shown).not.toContain('lazarex_cancer_foundation');
    expect(shown).toContain('acs_hope_lodge');
  });
});

describe.skipIf(USING_SAMPLE_PROGRAMS)('Hope Lodge has no distance rule until ACS confirms one', () => {
  it('does not tell a patient in the same city they may not qualify', () => {
    const [hope] = filterGrants(REAL_GRANTS.filter((g) => g.id === 'acs_hope_lodge'), US_COLORECTAL, { hasLocalSite: true, nearestSiteMiles: 0 });
    expect(hope?.grant.minDistanceMiles ?? 0).toBe(0);
    expect(hope?.distanceCheck).toBe('no_threshold');
  });
});

describe.skipIf(USING_SAMPLE_PROGRAMS)('the homepage count follows the data', () => {
  it('counts every open program an adult can be shown, travel or other costs', () => {
    // A change to this list means a program opened, closed, or changed who
    // it serves: check the homepage number still reads right.
    expect(REAL_GRANTS.filter((g) => !isOpenAdultProgram(g)).map((g) => g.id).sort()).toEqual([
      'alsf_travel_for_care', // children's (site is 18+ at launch)
      'colorectal_cancer_alliance_blue_hope', // closed
      'lazarex_cancer_foundation', // closed
      'miracle_flights', // children's
      'national_childrens_cancer_society', // children's
      'ronald_mcdonald_house', // children's
    ]);
    expect(ASSISTANCE_PROGRAM_COUNT).toBe(REAL_GRANTS.length - 6);
  });

  it('includes help with costs other than travel', () => {
    for (const id of ['healthwell_foundation', 'paf_totalassist', 'pancreatic_cancer_uk_money']) {
      expect(isOpenAdultProgram(REAL_GRANTS.find((g) => g.id === id)!)).toBe(true);
    }
  });

  it('drops a program from the count the moment it is marked closed', () => {
    const hope = REAL_GRANTS.find((g) => g.id === 'acs_hope_lodge')!;
    expect(isOpenAdultProgram(hope)).toBe(true);
    expect(isOpenAdultProgram({ ...hope, verification_status: 'discontinued' })).toBe(false);
  });

  it('does not mistake "car repairs" for air travel in the results split', () => {
    expect(coversTravel(['Car repairs and phone bills'])).toBe(false);
  });
});

describe.skipIf(USING_SAMPLE_PROGRAMS)('a program for one blood cancer is not a program for all of them', () => {
  const hope = REAL_GRANTS.find((g) => g.id === 'acs_hope_lodge')!;
  const patient = (cancerType: string): PatientProfile => ({ ...US_COLORECTAL, cancerType });
  const lymphomaOnly = { ...hope, eligible_cancers: ['Lymphoma'] };

  it('matches its own cancer and not another blood cancer', () => {
    expect(filterGrants([lymphomaOnly], patient('Diffuse Large B-Cell Lymphoma'), { hasLocalSite: false, nearestSiteMiles: null })).toHaveLength(1);
    expect(filterGrants([lymphomaOnly], patient('Acute Myeloid Leukemia'), { hasLocalSite: false, nearestSiteMiles: null })).toHaveLength(0);
  });

  it('still lets "Hematologic" mean any blood cancer, as the live blood cancer program relies on', () => {
    const blood = REAL_GRANTS.filter((g) => g.eligible_cancers.includes('Hematologic'));
    expect(blood.length).toBeGreaterThan(0);
    for (const cancer of ['Acute Myeloid Leukemia', 'Follicular Lymphoma', 'Multiple Myeloma', 'Myelodysplastic Syndrome (MDS)']) {
      expect(filterGrants(blood, patient(cancer), { hasLocalSite: false, nearestSiteMiles: null }).length).toBe(blood.length);
    }
  });
});
