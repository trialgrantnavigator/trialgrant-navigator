/**
 * "Recruiting near you" must mean the site is recruiting (Muse test,
 * 2026-11-06). Open sites include ones not yet recruiting, which is right for
 * finding them and wrong for that label: 8 cards in the run said it of a site
 * the registry lists as not yet recruiting, among them Mayo Clinic Phoenix on
 * NCT05868226 and the Houston site of NCT07100080.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import { buildMatchRequestBody } from '@/lib/matching/proxyProvider';
import { nearSiteLabel, primarySite } from './proximity';

const site = (status: string, facility: string, isLocalRecruiting = true): TrialSite => ({
  facility, city: 'Houston', state: 'Texas', country: 'United States', countryCode: 'US', postalCode: null,
  status, lat: null, lon: null, distanceMiles: null, isLocalRecruiting, contact: null,
});

const candidate = (sites: TrialSite[]) => ({ sites }) as TrialCandidate;

describe('nearSiteLabel', () => {
  it('says recruiting only of a recruiting site', () => {
    expect(nearSiteLabel(site('recruiting', 'A'))).toBe('localSite');
    expect(nearSiteLabel(site('not_yet_recruiting', 'A'))).toBe('localSiteNotYet');
    expect(nearSiteLabel(site('enrolling_by_invitation', 'A'))).toBe('localSiteInvitation');
  });
});

describe('primarySite', () => {
  it('names a nearby site open now over a closer one that has not started', () => {
    const open = site('recruiting', 'Open now');
    expect(primarySite(candidate([site('not_yet_recruiting', 'Closer'), open]))).toBe(open);
  });

  it('does not send the patient far away for a recruiting site', () => {
    const closer = site('not_yet_recruiting', 'Closer');
    expect(primarySite(candidate([closer, site('recruiting', 'Far', false)]))).toBe(closer);
  });

  it('keeps the nearest site when it is recruiting', () => {
    const nearest = site('recruiting', 'Nearest');
    expect(primarySite(candidate([nearest, site('recruiting', 'Next')]))).toBe(nearest);
  });
});

describe('what the AI is told', () => {
  const profile = { biomarkers: [], cancerType: 'Lung Cancer', priorTherapyLines: null, priorTreatments: '' } as unknown as PatientProfile;
  const trial = (sites: TrialSite[]) =>
    ({ candidateId: 'NCT1', nctId: 'NCT1', title: 'T', phase: '', eligibilityCriteria: '', conditions: [], biomarkers: [], briefSummary: '', sites, tiers: [] }) as unknown as TrialCandidate;

  it('marks a site as local and recruiting only when it is recruiting', () => {
    const body = (sites: TrialSite[]) => buildMatchRequestBody(profile, [trial(sites)], 'en').candidates[0]?.isLocalRecruiting;
    expect(body([site('recruiting', 'A')])).toBe(true);
    expect(body([site('not_yet_recruiting', 'A')])).toBe(false);
  });
});
