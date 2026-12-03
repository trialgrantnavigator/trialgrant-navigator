/**
 * ClinicalTrials.gov v2 study -> TrialCandidate.
 *
 * `conditions` is carried across verbatim from `conditionsModule.conditions`.
 * That field is the registry's own structured condition list, and preserving it
 * unmodified is what lets the organ lock (§6 Layer 4 rec 3) check structured
 * data instead of scanning generated prose.
 */

import type { CandidateSource, TrialCandidate, TrialContact, TrialSite } from '@/types';
import {
  formatPhases,
  formatStatus,
  parseAgeYears,
  type CtgovContact,
  type CtgovLocation,
  type CtgovStudy,
} from './ctgovTypes';

const COUNTRY_CODES: Record<string, string> = {
  'United States': 'US',
  Canada: 'CA',
  'United Kingdom': 'GB',
  Ireland: 'IE',
  Germany: 'DE',
  France: 'FR',
  Spain: 'ES',
  Italy: 'IT',
  Netherlands: 'NL',
  Australia: 'AU',
  'New Zealand': 'NZ',
};

export function countryCodeFor(country: string | undefined): string {
  if (!country) return '';
  return COUNTRY_CODES[country] ?? '';
}

/**
 * First contact that can actually be reached. Registries list the
 * patient-facing contact first; later entries are often for investigators
 * wanting to join the study, which is why this stops at the first usable one.
 */
export function pickContact(contacts: CtgovContact[] | undefined): TrialContact | null {
  const found = (contacts ?? []).find((c) => c.phone?.trim() || c.email?.trim());
  if (!found) return null;
  const phone = found.phone?.trim()
    ? found.phoneExt?.trim() ? `${found.phone.trim()} ext. ${found.phoneExt.trim()}` : found.phone.trim()
    : null;
  return { name: found.name?.trim() || null, phone, email: found.email?.trim() || null };
}

/**
 * A site listed with no status of its own takes the trial's. New trials
 * often leave site status blank: NCT07386002 (recurrent glioblastoma, not
 * yet recruiting, a site in Baltimore) read as having no open site and was
 * dropped for a Baltimore patient. Over the 32 beta profiles' searches
 * (2026-10-14), 252 open trials were lost this way, among them EGFR and
 * KRAS G12C lung trials that fit their profiles. A status the registry
 * does give ("Completed") is still respected.
 */
function normalizeSite(location: CtgovLocation, trialStatus: string | undefined): TrialSite {
  const country = location.country ?? '';
  return {
    facility: location.facility ?? '',
    city: location.city ?? '',
    state: location.state ?? null,
    country,
    countryCode: countryCodeFor(country),
    postalCode: location.zip ?? null,
    status: formatStatus(location.status ?? trialStatus),
    lat: typeof location.geoPoint?.lat === 'number' ? location.geoPoint.lat : null,
    lon: typeof location.geoPoint?.lon === 'number' ? location.geoPoint.lon : null,
    distanceMiles: null,
    // Set by `tagLocalSites` once a patient location is known.
    isLocalRecruiting: false,
    contact: pickContact(location.contacts),
  };
}

export interface NormalizeOptions {
  source?: CandidateSource;
  /** Propagated from the transport; fabricated responses must not produce live-looking links. */
  synthetic: boolean;
}

export function normalizeCtgovStudy(
  study: CtgovStudy,
  options: NormalizeOptions,
): TrialCandidate | null {
  const protocol = study.protocolSection;
  const nctId = protocol?.identificationModule?.nctId;
  // Without an id the candidate cannot be verified against the pool by the
  // registry gate, so it cannot be used at all.
  if (!nctId) return null;

  const locations = protocol?.contactsLocationsModule?.locations ?? [];

  return {
    candidateId: nctId,
    nctId,
    localTrialId: null,
    source: options.source ?? 'clinicaltrials_gov',
    tiers: [],
    title: protocol?.identificationModule?.briefTitle ?? '',
    phase: formatPhases(protocol?.designModule?.phases),
    studyType: protocol?.designModule?.studyType ?? '',
    primaryPurpose: protocol?.designModule?.designInfo?.primaryPurpose ?? '',
    minAgeYears: parseAgeYears(protocol?.eligibilityModule?.minimumAge),
    maxAgeYears: parseAgeYears(protocol?.eligibilityModule?.maximumAge),
    eligibleSex: protocol?.eligibilityModule?.sex ?? 'ALL',
    eligibilityCriteria: protocol?.eligibilityModule?.eligibilityCriteria ?? '',
    conditions: protocol?.conditionsModule?.conditions ?? [],
    biomarkers: protocol?.conditionsModule?.keywords ?? [],
    recruitingStatus: formatStatus(protocol?.statusModule?.overallStatus),
    briefSummary: protocol?.descriptionModule?.briefSummary ?? '',
    sites: locations.map((location) => normalizeSite(location, protocol?.statusModule?.overallStatus)),
    studyUrl: options.synthetic ? '' : `https://clinicaltrials.gov/study/${nctId}`,
    lastSyncedUtc: null,
    centralContact: pickContact(protocol?.contactsLocationsModule?.centralContacts),
    statusVerified: protocol?.statusModule?.statusVerifiedDate ?? null,
    synthetic: options.synthetic,
  };
}
