/**
 * NCI CTRP record -> TrialCandidate.
 *
 * Sits beside ctgovNormalize for the same reason it exists at all: the proxy
 * cannot produce a TrialCandidate (it is a separate package that cannot import
 * the app's types), so the proxy narrows the payload and the shape conversion
 * happens here, where it can be tested against a response recorded from the
 * live API rather than one imagined from documentation.
 *
 * Two NCI-specific facts drive most of what follows:
 *
 * - Its site records carry coordinates. ClinicalTrials.gov often does not, and
 *   §5.2 forbids calling a geocoding service, so an NCI record can yield true
 *   distance where its ClinicalTrials.gov twin cannot.
 * - `current_trial_status` describes the *study*, while each site carries its
 *   own `recruitment_status`. A study can be Active with every nearby site
 *   closed, so the two are kept apart rather than collapsed.
 */

import type { TrialCandidate, TrialSite } from '@/types';
import { normalizePhaseText } from './ctgovTypes';

/** The trimmed record the proxy returns. Every field may be missing. */
export interface NciTrialInput {
  nci_id?: string;
  nct_id?: string;
  brief_title?: string;
  official_title?: string;
  brief_summary?: string;
  phase?: string;
  study_protocol_type?: string;
  primary_purpose?: string;
  current_trial_status?: string;
  record_verification_date?: string;
  min_age_in_years?: number | null;
  max_age_in_years?: number | null;
  sex?: string;
  eligibility_text?: string;
  diseases?: string[];
  biomarkers?: string[];
  central_contact?: { name?: string; phone?: string; email?: string } | null;
  sites?: Array<{
    org_name?: string;
    org_city?: string;
    org_state_or_province?: string;
    org_country?: string;
    org_postal_code?: string;
    recruitment_status?: string;
    lat?: number | null;
    lon?: number | null;
    contact_name?: string;
    contact_phone?: string;
    contact_email?: string;
  }>;
}

/** 999 is NCI's idiom for "no upper limit", and is not a real age. */
function upperAge(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value >= 999 ? null : value;
}

/**
 * NCI's status vocabulary onto ClinicalTrials.gov's, which is what the rest of
 * the app reads — lower case, underscored, and compared against sets like
 * OPEN_SITE_STATUSES.
 *
 * This is not cosmetic. Emitting "RECRUITING" instead of "recruiting" made
 * isSiteOpen false for every NCI site, so hasOpenSiteInCountry rejected every
 * NCI-only trial and all of them vanished between retrieval and the pool. The
 * gate that dropped them counts nothing, so it looked like NCI simply had
 * nothing unique to add.
 */
function mapStatus(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().toUpperCase().replace(/\s+/g, '_');
  if (!value) return 'unknown';
  switch (value) {
    case 'ACTIVE':
      return 'recruiting';
    case 'ENROLLING_BY_INVITATION':
      return 'enrolling_by_invitation';
    // Registered but not yet open to accrual: the same state ClinicalTrials.gov
    // calls "not yet recruiting".
    case 'APPROVED':
    case 'IN_REVIEW':
      return 'not_yet_recruiting';
    default:
      return value.toLowerCase();
  }
}

const COUNTRY_CODES: Record<string, string> = {
  'United States': 'US',
  Canada: 'CA',
  Ireland: 'IE',
  'United Kingdom': 'GB',
  Australia: 'AU',
  'New Zealand': 'NZ',
  Germany: 'DE',
  France: 'FR',
  Spain: 'ES',
  Italy: 'IT',
  Netherlands: 'NL',
};

function normalizeSite(site: NonNullable<NciTrialInput['sites']>[number]): TrialSite | null {
  const city = (site.org_city ?? '').trim();
  const country = (site.org_country ?? '').trim();
  if (!city && !country) return null;

  return {
    facility: (site.org_name ?? '').trim(),
    city,
    state: (site.org_state_or_province ?? '').trim() || null,
    country,
    countryCode: COUNTRY_CODES[country] ?? '',
    postalCode: (site.org_postal_code ?? '').trim() || null,
    status: mapStatus(site.recruitment_status),
    lat: typeof site.lat === 'number' && Number.isFinite(site.lat) ? site.lat : null,
    lon: typeof site.lon === 'number' && Number.isFinite(site.lon) ? site.lon : null,
    // Filled in later, once the patient's coordinate is resolved.
    distanceMiles: null,
    isLocalRecruiting: false,
  };
}

/**
 * The proxy sends one "Inclusion: ..." or "Exclusion: ..." line per criterion.
 * Rewritten in ClinicalTrials.gov's shape, because that is what parseCriteria
 * and inclusionSection read: without the headings an NCI-only trial's
 * exclusions counted as inclusions, so the gates that read them found nothing.
 */
function formatEligibility(text: string): string {
  const lines = text.split(/\n(?=(?:Inclusion|Exclusion): )/).map((line) => line.trim());
  const section = (label: string) =>
    lines.filter((line) => line.startsWith(`${label}: `)).map((line) => `* ${line.slice(label.length + 2).trim()}`);
  const inclusion = section('Inclusion');
  const exclusion = section('Exclusion');
  if (inclusion.length + exclusion.length === 0) return text;
  return [
    ...(inclusion.length > 0 ? [`Inclusion Criteria:\n\n${inclusion.join('\n')}`] : []),
    ...(exclusion.length > 0 ? [`Exclusion Criteria:\n\n${exclusion.join('\n')}`] : []),
  ].join('\n\n');
}

/**
 * Returns null for a record with no usable identity or no title: a candidate
 * that cannot be verified against a registry must never reach the ranker,
 * which is the same rule ClinicalTrials.gov normalization follows.
 */
export function normalizeNciTrial(input: NciTrialInput): TrialCandidate | null {
  const nctId = (input.nct_id ?? '').trim();
  const nciId = (input.nci_id ?? '').trim();
  if (!nctId && !nciId) return null;

  const title = (input.brief_title ?? '').trim() || (input.official_title ?? '').trim();
  if (!title) return null;

  const sites = (input.sites ?? [])
    .map(normalizeSite)
    .filter((site): site is TrialSite => site !== null);

  const contact = input.central_contact;
  const hasContact = Boolean(contact && (contact.name || contact.phone || contact.email));

  return {
    // NCT ID where one exists, so a trial in both registries collapses to one
    // candidate instead of appearing twice.
    candidateId: nctId || nciId,
    nctId: nctId || null,
    localTrialId: nctId ? null : nciId,
    source: 'nci_ctrp',
    // The proxy queries NCI by the patient's own cancer type, which is what
    // tierB_indication means. Left empty, these candidates were invisible to
    // the relevance fallback for cancer types the organ profiles do not cover
    // — fetched, normalized, then dropped. tierB and not tier0/tierA because
    // the query is not scoped by location, and the score bonuses those carry
    // would be unearned.
    tiers: ['tierB_indication'],
    title,
    phase: normalizePhaseText(input.phase ?? ''),
    studyType: (input.study_protocol_type ?? '').trim().toUpperCase() || 'INTERVENTIONAL',
    primaryPurpose: (input.primary_purpose ?? '').trim().toUpperCase(),
    minAgeYears:
      typeof input.min_age_in_years === 'number' && Number.isFinite(input.min_age_in_years)
        ? input.min_age_in_years
        : null,
    maxAgeYears: upperAge(input.max_age_in_years),
    eligibleSex: (input.sex ?? '').trim().toUpperCase() || 'ALL',
    eligibilityCriteria: formatEligibility((input.eligibility_text ?? '').trim()),
    conditions: input.diseases ?? [],
    biomarkers: input.biomarkers ?? [],
    recruitingStatus: mapStatus(input.current_trial_status),
    briefSummary: (input.brief_summary ?? '').trim(),
    sites,
    // Deep-links to the NCI record when there is no NCT ID to point at.
    studyUrl: nctId
      ? `https://clinicaltrials.gov/study/${nctId}`
      : `https://www.cancer.gov/research/participate/clinical-trials-search/v?id=${encodeURIComponent(nciId)}`,
    lastSyncedUtc: null,
    centralContact: hasContact
      ? {
          name: contact?.name || null,
          phone: contact?.phone || null,
          email: contact?.email || null,
        }
      : null,
    statusVerified: (input.record_verification_date ?? '').trim() || null,
    synthetic: false,
  };
}
