/**
 * Written against a response recorded from the live NCI CTS API (two
 * pancreatic trials, September 2026), not against the documentation. The
 * previous stub returned [] with a comment saying normalization waited on a
 * real key; these are the facts that key revealed.
 */

import { describe, expect, it } from 'vitest';
import nciFixture from '@/data/fixtures/nciTrials.json';
import { parseCriteria } from '@/lib/criteria';
import { normalizeNciTrial, type NciTrialInput } from './nciNormalize';
import { hasOpenSiteInCountry, isSiteOpen } from './proximity';

const TRIALS = nciFixture as NciTrialInput[];

describe('normalizeNciTrial', () => {
  it('normalizes a real NCI record', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!);
    expect(candidate).not.toBeNull();
    expect(candidate!.source).toBe('nci_ctrp');
    expect(candidate!.title.length).toBeGreaterThan(10);
    expect(candidate!.synthetic).toBe(false);
  });

  // The whole point of the second source: a trial in both registries has to
  // collapse to one card, and the NCT ID is what makes that possible.
  it('keys on the NCT ID so a trial in both registries can merge', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    expect(candidate.nctId).toMatch(/^NCT\d+$/);
    expect(candidate.candidateId).toBe(candidate.nctId);
  });

  // Without a tier these were dropped by the relevance fallback for cancer
  // types the organ profiles do not cover.
  it('arrives tagged as an indication match, not untagged', () => {
    expect(normalizeNciTrial(TRIALS[0]!)!.tiers).toEqual(['tierB_indication']);
  });

  // The app's own spelling ("Phase 2", as formatPhases writes ClinicalTrials.gov
  // phases), not "PHASEII": the card's phase line and the local ranker's
  // phase points both read "Phase N", so NCI-only trials showed a bare
  // "PHASEII" and got no phase points (found 2026-10-12).
  it('translates the phase into the app\'s "Phase N" spelling', () => {
    expect(normalizeNciTrial({ ...TRIALS[0]!, phase: 'II' })!.phase).toBe('Phase 2');
    expect(normalizeNciTrial({ ...TRIALS[0]!, phase: 'I/II' })!.phase).toBe('Phase 1/Phase 2');
    expect(normalizeNciTrial({ ...TRIALS[0]!, phase: 'II_III' })!.phase).toBe('Phase 2/Phase 3');
    expect(normalizeNciTrial({ ...TRIALS[0]!, phase: 'NA' })!.phase).toBe('Not Applicable');
    expect(normalizeNciTrial({ ...TRIALS[0]!, phase: 'O' })!.phase).toBe('Early Phase 1');
  });

  // NCI writes "no upper limit" as 999 years. Carried through literally it
  // would read as a real bound and could admit a trial on a false match.
  it('treats 999 as no upper age limit', () => {
    expect(normalizeNciTrial({ ...TRIALS[0]!, max_age_in_years: 999 })!.maxAgeYears).toBeNull();
    expect(normalizeNciTrial({ ...TRIALS[0]!, max_age_in_years: 75 })!.maxAgeYears).toBe(75);
  });

  it('keeps the stated minimum age', () => {
    expect(normalizeNciTrial({ ...TRIALS[0]!, min_age_in_years: 18 })!.minAgeYears).toBe(18);
  });

  it('carries site coordinates through, which is what makes real distance possible', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    const located = candidate.sites.filter((site) => site.lat !== null && site.lon !== null);
    expect(located.length).toBeGreaterThan(0);
    expect(Math.abs(located[0]!.lat!)).toBeLessThanOrEqual(90);
    expect(Math.abs(located[0]!.lon!)).toBeLessThanOrEqual(180);
  });

  // Lower case, because that is ClinicalTrials.gov's spelling and the sets the
  // rest of the app compares against are built from it. Uppercase here made
  // isSiteOpen false for every NCI site.
  it("maps ACTIVE onto ClinicalTrials.gov's 'recruiting', in its casing", () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    expect(candidate.recruitingStatus).toBe('recruiting');
    expect(candidate.sites.filter((site) => site.status === 'recruiting').length).toBeGreaterThan(0);
  });

  // The regression that hid for three days: every NCI-only trial was discarded
  // by this gate, which counts nothing, so it looked like NCI had nothing to add.
  it('produces sites that count as open in the patient country', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    expect(candidate.sites.some(isSiteOpen)).toBe(true);
    expect(hasOpenSiteInCountry(candidate, 'US')).toBe(true);
  });

  it('maps the other NCI states onto the same vocabulary', () => {
    const at = (status: string) =>
      normalizeNciTrial({
        ...TRIALS[0]!,
        sites: [{ org_city: 'Boston', org_country: 'United States', recruitment_status: status }],
      })!.sites[0]!.status;
    expect(at('ENROLLING_BY_INVITATION')).toBe('enrolling_by_invitation');
    expect(at('APPROVED')).toBe('not_yet_recruiting');
    expect(at('IN_REVIEW')).toBe('not_yet_recruiting');
  });

  // A study can be open while every site near the patient is shut, so a closed
  // site must not inherit the study's status.
  it('does not mark a closed site as recruiting', () => {
    const candidate = normalizeNciTrial({
      ...TRIALS[0]!,
      sites: [
        { org_city: 'Boston', org_country: 'United States', recruitment_status: 'CLOSED_TO_ACCRUAL' },
      ],
    })!;
    expect(candidate.sites[0]!.status).toBe('closed_to_accrual');
    expect(isSiteOpen(candidate.sites[0]!)).toBe(false);
  });

  it('resolves the country code for supported countries', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    const us = candidate.sites.find((site) => site.country === 'United States');
    expect(us?.countryCode).toBe('US');
  });

  it('links to the ClinicalTrials.gov record when there is an NCT ID', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    expect(candidate.studyUrl).toBe(`https://clinicaltrials.gov/study/${candidate.nctId}`);
  });

  it('falls back to the NCI record when there is no NCT ID', () => {
    const candidate = normalizeNciTrial({ ...TRIALS[0]!, nct_id: '', nci_id: 'NCI-2021-06619' })!;
    expect(candidate.candidateId).toBe('NCI-2021-06619');
    expect(candidate.nctId).toBeNull();
    expect(candidate.studyUrl).toContain('cancer.gov');
  });

  // An unverifiable candidate must never reach the ranker.
  it('rejects a record with no identifier or no title', () => {
    expect(normalizeNciTrial({ ...TRIALS[0]!, nct_id: '', nci_id: '' })).toBeNull();
    expect(normalizeNciTrial({ ...TRIALS[0]!, brief_title: '', official_title: '' })).toBeNull();
  });

  it('survives a record where everything optional is missing', () => {
    const candidate = normalizeNciTrial({ nct_id: 'NCT00000001', brief_title: 'A trial' });
    expect(candidate).not.toBeNull();
    expect(candidate!.sites).toEqual([]);
    expect(candidate!.biomarkers).toEqual([]);
    expect(candidate!.centralContact).toBeNull();
    expect(candidate!.maxAgeYears).toBeNull();
  });

  it('reads the eligibility criteria as inclusion and exclusion lines', () => {
    const candidate = normalizeNciTrial(TRIALS[0]!)!;
    expect(parseCriteria(candidate.eligibilityCriteria).map((section) => section.kind)).toContain('inclusion');
  });

  it('normalizes every trial in the recorded response', () => {
    const all = TRIALS.map(normalizeNciTrial);
    expect(all.every((candidate) => candidate !== null)).toBe(true);
  });
});
