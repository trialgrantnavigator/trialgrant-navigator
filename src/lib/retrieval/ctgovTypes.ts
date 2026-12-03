/**
 * ClinicalTrials.gov v2 response shapes. Design doc §3.1.
 *
 * ⚠️ These types are authored from API documentation, not from an observed live
 * response — no live call is permitted before Phase 5. The normalizer built on
 * them is therefore unverified against reality. Validating this shape against a
 * real response is the first task of Phase 5, before anything else there is
 * trusted; a field-name mismatch here breaks retrieval on the first live call.
 *
 * Only the fields the pipeline actually reads are modelled. Everything is
 * optional because the API omits empty modules rather than returning nulls.
 */

export interface CtgovStatusModule {
  overallStatus?: string;
  /** 'YYYY-MM' or 'YYYY-MM-DD' — when the study team last confirmed the status. */
  statusVerifiedDate?: string;
}

export interface CtgovIdentificationModule {
  nctId?: string;
  briefTitle?: string;
  officialTitle?: string;
}

export interface CtgovDescriptionModule {
  briefSummary?: string;
}

/** The structured condition list. The organ lock reads this, not free text. */
export interface CtgovConditionsModule {
  conditions?: string[];
  keywords?: string[];
}

export interface CtgovDesignInfo {
  /** TREATMENT, SUPPORTIVE_CARE, DIAGNOSTIC, SCREENING, PREVENTION, BASIC_SCIENCE… */
  primaryPurpose?: string;
}

export interface CtgovDesignModule {
  studyType?: string;
  phases?: string[];
  designInfo?: CtgovDesignInfo;
}

/** Structured eligibility. Previously discarded; now used to filter (§6 Layer 2). */
export interface CtgovEligibilityModule {
  /** Free-text inclusion/exclusion criteria. Nothing read this before. */
  eligibilityCriteria?: string;
  sex?: string;
  minimumAge?: string;
  maximumAge?: string;
  healthyVolunteers?: boolean;
}

export interface CtgovGeoPoint {
  lat?: number;
  lon?: number;
}

export interface CtgovLocation {
  facility?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  status?: string;
  /** Registry-supplied coordinates. Used for true site distance (§5.2). */
  geoPoint?: CtgovGeoPoint;
  contacts?: CtgovContact[];
}

export interface CtgovContact {
  name?: string;
  role?: string;
  phone?: string;
  phoneExt?: string;
  email?: string;
}

export interface CtgovContactsLocationsModule {
  centralContacts?: CtgovContact[];
  locations?: CtgovLocation[];
}

export interface CtgovProtocolSection {
  identificationModule?: CtgovIdentificationModule;
  statusModule?: CtgovStatusModule;
  descriptionModule?: CtgovDescriptionModule;
  conditionsModule?: CtgovConditionsModule;
  designModule?: CtgovDesignModule;
  eligibilityModule?: CtgovEligibilityModule;
  contactsLocationsModule?: CtgovContactsLocationsModule;
}

export interface CtgovStudy {
  protocolSection?: CtgovProtocolSection;
}

export interface CtgovSearchResponse {
  totalCount?: number;
  studies?: CtgovStudy[];
  nextPageToken?: string;
}

/** Query parameters for `GET https://clinicaltrials.gov/api/v2/studies`. */
export interface CtgovQuery {
  'query.cond'?: string;
  'query.term'?: string;
  'query.locn'?: string;
  /** `distance(lat,lon,60mi)`: sites within a radius (query.ts localArea). */
  'filter.geo'?: string;
  'filter.overallStatus'?: string;
  /** Comma-separated NCT IDs: look these trials up directly. */
  'filter.ids'?: string;
  pageSize: number;
  countTotal: boolean;
  /** Continuation token from a previous response's `nextPageToken`. */
  pageToken?: string;
  /**
   * Registry's own result ordering. Left unset, ct.gov's default order is
   * unrelated to relevance or recency, so a genuinely good trial can sit well
   * past the per-tier page cap for a large national pool purely by chance of
   * where the registry happened to place it -- confirmed live for a
   * glioblastoma search, where a recruiting, locally-sited trial landed
   * outside every page examined under default order.
   */
  sort?: string;
}

const PHASE_LABELS: Record<string, string> = {
  EARLY_PHASE1: 'Early Phase 1',
  PHASE1: 'Phase 1',
  PHASE2: 'Phase 2',
  PHASE3: 'Phase 3',
  PHASE4: 'Phase 4',
  NA: 'Not Applicable',
};

export function formatPhases(phases: string[] | undefined): string {
  if (!phases || phases.length === 0) return 'Not Applicable';
  return phases.map((phase) => PHASE_LABELS[phase] ?? phase).join('/');
}

/**
 * NCI ("II", "I/II", "I_II", "O", "NA") and ISRCTN ("Phase II/III") phases in
 * the same spelling formatPhases gives ClinicalTrials.gov ones. Found
 * 2026-10-12: NCI-only trials carried "PHASEII", so the card's phase line
 * showed it bare and the local ranker gave them no phase points (both read
 * "Phase N"). Anything unrecognized is left as written.
 */
const PHASE_NUMBER: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4', '1': '1', '2': '2', '3': '3', '4': '4' };

export function normalizePhaseText(raw: string): string {
  const value = raw.trim();
  if (!value || /^(?:na|n\/a|not applicable)$/i.test(value)) return 'Not Applicable';
  const parts = value.replace(/phase/gi, '').split(/[/_]/).map((part) => part.trim().toUpperCase());
  if (parts.length === 1 && (parts[0] === 'O' || parts[0] === '0')) return 'Early Phase 1';
  const numbers = parts.map((part) => PHASE_NUMBER[part]);
  if (numbers.some((n) => !n)) return value;
  return numbers.map((n) => `Phase ${n}`).join('/');
}

const STATUS_LABELS: Record<string, string> = {
  RECRUITING: 'recruiting',
  NOT_YET_RECRUITING: 'not_yet_recruiting',
  ENROLLING_BY_INVITATION: 'enrolling_by_invitation',
  ACTIVE_NOT_RECRUITING: 'active_not_recruiting',
  SUSPENDED: 'suspended',
  TERMINATED: 'terminated',
  COMPLETED: 'completed',
  WITHDRAWN: 'withdrawn',
  UNKNOWN: 'unknown',
};

export function formatStatus(status: string | undefined): string {
  if (!status) return 'unknown';
  return STATUS_LABELS[status] ?? status.toLowerCase();
}

/** "18 Years" -> 18, "6 Months" -> 0.5. Returns null when absent or unparseable. */
export function parseAgeYears(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(year|month|week|day)/i.exec(value.trim());
  const amount = match?.[1];
  const unit = match?.[2]?.toLowerCase();
  if (!amount || !unit) return null;
  const n = Number.parseFloat(amount);
  if (!Number.isFinite(n)) return null;
  if (unit === 'year') return n;
  if (unit === 'month') return n / 12;
  if (unit === 'week') return n / 52;
  return n / 365;
}
