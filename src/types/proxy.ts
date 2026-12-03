/**
 * Proxy contract between the browser and the Cloud Functions layer.
 *
 * Defined in Phase 0 so client code, fixtures, and the safety gates can be
 * written and tested against a fixed shape. The live implementation lands in
 * Phase 5; until then these endpoints are served exclusively by fixtures.
 *
 * Keys for Gemini and NCI CTRP live only behind these endpoints — design doc §5.
 */

import type {
  GrantCandidate,
  OutputLanguage,
  PatientProfile,
  TrialCandidate,
} from './clinical';

export const PROXY_ROUTES = {
  match: '/api/match',
  nciSearch: '/api/nci/search',
  metrics: '/api/metrics',
  draft: '/api/draft',
  grantsSearch: '/api/grants/search',
  clientError: '/api/client-error',
  betaFeedback: '/api/beta-feedback',
  betaSearch: '/api/beta-search',
} as const;

/** A single trial as selected and described by the model, before safety gates run. */
export interface LlmMatchedTrial {
  /** Must correspond to a candidate supplied in the request. Verified by the registry gate. */
  candidateId: string;
  nctId: string | null;
  title: string;
  phase: string;
  /** Confidence label, e.g. "STRONG CANDIDATE (BIOMARKER TARGETED)". */
  rating: string;
  rationale: string;
  hospital: string;
  studyUrl: string;
  /**
   * One sentence in plain language, for readers who do not read registry
   * titles. Section 9 lists jargon translation as an accessibility pillar that
   * was never implemented; this is it. Empty when the model omits it, in which
   * case the UI falls back to the official title alone.
   */
}

/**
 * Grants are filtered deterministically against structured fields *before* this
 * request is built — design doc §3.4 recommendation 3. The model receives only
 * already-eligible grants and may order or describe them. It never decides
 * eligibility, so there is no grant-eligibility field in the response.
 */
export interface MatchRequest {
  profile: PatientProfile;
  candidates: TrialCandidate[];
  eligibleGrants: GrantCandidate[];
  language: OutputLanguage;
}

export interface MatchResponse {
  patientSummary: string;
  matchedTrials: LlmMatchedTrial[];
  /** Ordering over `eligibleGrants` by grantId. Membership is not the model's call. */
  grantOrder: string[];
}

/**
 * Only the cancer type. The proxy's NCI query uses nothing else, and this is
 * the one retrieval call that passes through our own server rather than going
 * straight to a public registry — so every field added here is a field that
 * reaches us for no purpose. Biomarkers, country and the free-text location
 * were being sent and then ignored; proximity is tagged in the browser from
 * the coordinates the registry returns, not from anything sent up.
 */
export interface NciSearchRequest {
  cancerType: string;
}

/** Trimmed NCI records; the browser normalizes them (see nciNormalize). */
export interface NciSearchResponse {
  trials: unknown[];
}

/**
 * Aggregate counter increments — design doc §11. Fixed counter names only, no
 * session id, no timestamp, no per-user record. The endpoint performs an atomic
 * increment; it never writes a row.
 */
export type MetricCounter =
  | 'sessions_completed'
  | 'trials_surfaced'
  | 'grants_surfaced'
  | 'site_visits';

export interface MetricsRequest {
  counters: Partial<Record<MetricCounter, number>>;
  /** Broad grouping only — never a specific diagnosis. Subject to §11 suppression. */
  cancerGroup: string | null;
  countryCode: string | null;
}

/**
 * Outreach draft request. The patient sends the result themselves, under their
 * own name, so the endpoint is given only what they entered — never a name, a
 * contact detail, or anything the app could not know. Placeholders in the
 * returned body are filled in by the patient.
 */
export interface DraftRequest {
  kind: 'clinician' | 'grant';
  language: OutputLanguage;
  cancerType: string;
  cancerStage: string;
  biomarkers: string[];
  priorTherapyLines: number | null;
  trialTitle?: string;
  trialId?: string;
  trialUrl?: string;
  trialSite?: string;
  /** Exclusion criteria flagged in the self-check, verbatim. Trial drafts only. */
  exclusionQuestions?: string[];
  programName?: string;
  organization?: string;
}

export interface DraftResponse {
  subject: string;
  body: string;
}

export interface ProxyError {
  error: string;
  code: 'bad_request' | 'upstream_failure' | 'rate_limited' | 'app_check_failed' | 'internal';
}

