/**
 * Sites listed without a status (2026-10-14). NCT07386002, a recurrent
 * glioblastoma trial not yet recruiting with a site in Baltimore, came back
 * from the registry for a Baltimore patient and was then dropped as having
 * no open site, because its sites carry no status of their own.
 */

import { describe, expect, it } from 'vitest';
import type { CtgovStudy } from './ctgovTypes';
import { hasOpenSiteInCountry, normalizeCtgovStudy } from './index';

function study(overallStatus: string, siteStatus?: string): CtgovStudy {
  return {
    protocolSection: {
      identificationModule: { nctId: 'NCT07386002', briefTitle: 'The GLIOMAX Study: MT027 Allogeneic CAR-T for Recurrent Glioma' },
      statusModule: { overallStatus },
      conditionsModule: { conditions: ['Glioblastoma IDH (Isocitrate Dehydrogenase) Wildtype'], keywords: [] },
      designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE2'] },
      contactsLocationsModule: {
        locations: [
          { facility: 'Johns Hopkins', city: 'Baltimore', state: 'Maryland', country: 'United States', ...(siteStatus ? { status: siteStatus } : {}) },
        ],
      },
    },
  } as CtgovStudy;
}

describe('site status', () => {
  it('takes the trial status when a site lists none', () => {
    const candidate = normalizeCtgovStudy(study('NOT_YET_RECRUITING'), { synthetic: false });
    expect(candidate?.sites[0]?.status).toBe('not_yet_recruiting');
    expect(candidate && hasOpenSiteInCountry(candidate, 'US')).toBe(true);
  });

  it('keeps a status the registry gives', () => {
    const candidate = normalizeCtgovStudy(study('RECRUITING', 'COMPLETED'), { synthetic: false });
    expect(candidate?.sites[0]?.status).toBe('completed');
    expect(candidate && hasOpenSiteInCountry(candidate, 'US')).toBe(false);
  });
});
