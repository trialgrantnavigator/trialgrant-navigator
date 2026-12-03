import { describe, expect, it } from 'vitest';
import type { EligibleGrant } from '@/lib/gates';
import type { GrantCandidate, TrialCandidate, TrialSite } from '@/types';
import { pickContact } from '@/lib/retrieval/ctgovNormalize';
import {
  displayContactName,
  formatMiles,
  formatSiteDistance,
  staleStatus,
  studyContact,
  travelHelpForTrial,
} from './trialLogistics';

const SITE_CONTACT = { name: 'Dana Ruiz', phone: '317-555-0100', email: null };
const CENTRAL = { name: null, phone: '1-877-285-4559', email: 'trials@example.org' };

function site(contact: TrialSite['contact'] = null): TrialSite {
  return {
    facility: 'Community Health Network', city: 'Indianapolis', state: 'Indiana',
    country: 'United States', countryCode: 'US', postalCode: null, status: 'recruiting',
    lat: null, lon: null, distanceMiles: 47, isLocalRecruiting: true, contact,
  };
}

const candidate = (centralContact: TrialCandidate['centralContact'] = null) =>
  ({ centralContact }) as TrialCandidate;

describe('studyContact', () => {
  it('prefers the featured site’s own coordinator', () => {
    expect(studyContact(candidate(CENTRAL), site(SITE_CONTACT))).toEqual({ contact: SITE_CONTACT, scope: 'site' });
  });

  it('falls back to the sponsor’s central contact', () => {
    expect(studyContact(candidate(CENTRAL), site(null))).toEqual({ contact: CENTRAL, scope: 'sponsor' });
  });

  it('returns nothing when neither exists, so the card adds no empty line', () => {
    expect(studyContact(candidate(null), site(null))).toBeNull();
  });
});

describe('pickContact', () => {
  it('skips entries with no way to reach anyone', () => {
    expect(pickContact([{ name: 'Study team' }, { name: 'Coordinator', email: 'c@example.org' }])).toEqual({
      name: 'Coordinator', phone: null, email: 'c@example.org',
    });
  });

  it('keeps the first reachable contact — later ones are often for investigators', () => {
    const picked = pickContact([
      { name: 'Participation questions', phone: '1-877-285-4559' },
      { name: 'Physicians interested in becoming investigators', email: 'pi@example.org' },
    ]);
    expect(picked?.phone).toBe('1-877-285-4559');
  });

  it('carries a phone extension', () => {
    expect(pickContact([{ phone: '555-0100', phoneExt: '42' }])?.phone).toBe('555-0100 ext. 42');
  });

  it('returns null for no contacts', () => {
    expect(pickContact(undefined)).toBeNull();
  });
});

describe('displayContactName', () => {
  it('shows a real name', () => {
    expect(displayContactName('Dana Ruiz, RN')).toBe('Dana Ruiz, RN');
  });

  it('hides instructions that registries put in the name field', () => {
    expect(displayContactName('Trial questions or participation questions: 1-877-CTLILLY (1-877-285-4559) or')).toBeNull();
  });
});

describe('staleStatus', () => {
  const today = new Date(2026, 8, 18); // September 2026

  it('flags a status not confirmed in over a year — the registry’s own rule', () => {
    expect(staleStatus('2025-06', today)).toMatchObject({ monthsAgo: 15 });
  });

  it('stays quiet for a recently confirmed record', () => {
    expect(staleStatus('2026-06', today)).toBeNull();
  });

  it('stays quiet at eleven months', () => {
    expect(staleStatus('2025-10-01', today)).toBeNull();
  });

  it('says nothing when the date is missing or malformed', () => {
    expect(staleStatus(null, today)).toBeNull();
    expect(staleStatus('unknown', today)).toBeNull();
  });
});

describe('formatMiles', () => {
  it('rounds to whole miles', () => {
    expect(formatMiles(46.6)).toBe('47 mi');
    expect(formatMiles(0.4)).toBe('<1 mi');
  });
});

describe('travelHelpForTrial', () => {
  const grant = (over: Partial<GrantCandidate>): EligibleGrant => ({
    grant: {
      grantId: 'g', organization: 'Org', programName: 'Program', description: '', applicationUrl: '',
      contactEmail: '', coveredExpenses: [], currency: 'USD', maxGrantAmount: 0, minDistanceMiles: 0,
      lastVerified: '', sourceUrl: '', verificationStatus: 'verified', statusNote: '', synthetic: false,
      ...over,
    },
    distanceCheck: 'no_threshold',
  });

  const hopeLodge = grant({ grantId: 'hope', programName: 'Hope Lodge', minDistanceMiles: 40 });
  const farOnly = grant({ grantId: 'far', programName: 'Far Program', minDistanceMiles: 100 });
  const anyDistance = grant({ grantId: 'any', programName: 'Any Distance', minDistanceMiles: 0 });

  it('names only distance-gated programs this trial’s distance meets', () => {
    expect(travelHelpForTrial([hopeLodge, farOnly, anyDistance], 47).map((g) => g.grantId)).toEqual(['hope']);
  });

  it('claims nothing without a measured distance', () => {
    expect(travelHelpForTrial([hopeLodge], null)).toEqual([]);
  });

  it('never suggests a closed or fabricated program', () => {
    const closed = grant({ grantId: 'closed', minDistanceMiles: 10, verificationStatus: 'discontinued' });
    const fake = grant({ grantId: 'fake', minDistanceMiles: 10, synthetic: true });
    expect(travelHelpForTrial([closed, fake], 47)).toEqual([]);
  });
});

describe('formatSiteDistance', () => {
  it('says "Your city" when the site sits on the patient\'s own city center', () => {
    // Real case: every Chicago site in the registry has 41.85003,-87.65005,
    // the same point "Chicago" geocodes to, so they all measured 0 miles
    // and showed "<1 mi", University of Chicago in Hyde Park included.
    expect(formatSiteDistance(0, 'Your city')).toBe('Your city');
    expect(formatSiteDistance(0.4, 'Your city')).toBe('Your city');
  });

  it('keeps a real city-to-city distance', () => {
    expect(formatSiteDistance(123.2, 'Your city')).toBe('123 mi');
    expect(formatSiteDistance(1, 'Your city')).toBe('1 mi');
  });
});
