/**
 * Deterministic grant eligibility filter. Design doc §3.4 rec 3.
 *
 * Eligibility is decided here, in code, against structured fields — never by the
 * model reasoning over a free-text list. The model receives only grants that
 * already passed this filter.
 *
 * Two hard filters (country, cancer type) and one advisory signal (distance).
 * The split is deliberate; see `evaluateDistance` for why distance never
 * excludes.
 */

import type { GrantCandidate, GrantDoc, PatientProfile } from '@/types';
import { normalizeGrant } from '@/lib/normalize';
import { organsIn, stripDiacritics } from './organProfiles';

const ALL_CANCER_LABELS = ['all cancers', 'all cancer types', 'any cancer'];
const SOLID_TUMOR_LABELS = ['solid tumors', 'solid tumours', 'all solid tumors'];
// Only umbrella terms mean "any blood cancer". A specific one (Leukemia,
// Lymphoma, Multiple Myeloma) matches its own cancer through the organ
// profiles below: listing it here made a myeloma-only line match a
// leukemia patient (found 2026-10-07 building data/trialHelp.ts; no live
// program was affected, since the one using these labels also lists
// Hematologic).
const HEMATOLOGIC_LABELS = [
  'hematologic',
  'haematologic',
  'blood cancer',
  'blood cancers',
];

// Lymphoma, myeloma and MDS were unrecognized before the organ profiles grew,
// which left those patients matching neither blood-cancer programs nor
// solid-tumor ones.
const HEMATOLOGIC_ORGANS = new Set(['leukemia', 'lymphoma', 'myeloma', 'mds']);

function normalizeLabel(value: string): string {
  return stripDiacritics(value).trim().toLowerCase();
}

// Narrowed to the two fields they read, so the trial-help lines
// (data/trialHelp.ts) match by exactly the same rules as the programs.
export function matchesCountry(grant: Pick<GrantDoc, 'eligible_countries'>, profile: PatientProfile): boolean {
  const patientCountry = normalizeLabel(profile.country);
  return grant.eligible_countries.some((country) => normalizeLabel(country) === patientCountry);
}

export function matchesCancer(grant: Pick<GrantDoc, 'eligible_cancers'>, profile: PatientProfile): boolean {
  const patientOrgans = organsIn(profile.cancerType);
  const patientIsHematologic = [...patientOrgans].some((organ) => HEMATOLOGIC_ORGANS.has(organ));

  return grant.eligible_cancers.some((entry) => {
    const label = normalizeLabel(entry);

    if (ALL_CANCER_LABELS.includes(label)) return true;
    if (SOLID_TUMOR_LABELS.includes(label)) {
      // A solid-tumor programme excludes blood cancers, and a patient whose
      // organ could not be identified is not assumed to qualify.
      return patientOrgans.size > 0 && !patientIsHematologic;
    }
    if (HEMATOLOGIC_LABELS.includes(label)) return patientIsHematologic;

    const grantOrgans = organsIn(entry);
    return [...grantOrgans].some((organ) => patientOrgans.has(organ));
  });
}

/**
 * A programme whose own text names children as who it serves ("Financial
 * assistance for children with cancer...") is not a fit for an adult patient
 * — found via testing: a pediatric-specific travel grant (Alex's Lemonade
 * Stand Foundation) was shown to a 60-year-old. There is no age field in the
 * grant data to check structurally, so this reads the programme's own
 * description the way the organ-lock reads a trial's own conditions: as the
 * one thing available that states its actual scope.
 *
 * Deliberately narrow to the word itself, not "pediatric" or "youth" or other
 * synonyms a grant might use — those are real words this project has not
 * seen in the actual curated grant set, and guessing at a wider net risks
 * excluding a legitimate adult-facing programme that happens to share a
 * word ("young adult") rather than the intended, narrow legal-minor sense.
 */
const CHILD_SPECIFIC_PATTERN = /\bchild(?:ren)?\b/i;

export function isChildSpecific(grant: GrantDoc): boolean {
  return [grant.organization, grant.program_name, grant.description].some((field) =>
    CHILD_SPECIFIC_PATTERN.test(field),
  );
}

export type DistanceCheck =
  /** The programme has no distance requirement. */
  | 'no_threshold'
  /** Measured distance meets the programme's minimum. */
  | 'meets_threshold'
  /** Measured distance is below the programme's minimum. */
  | 'below_threshold'
  /** A trial site is in the patient's own locality, so the minimum likely is not met. */
  | 'likely_below_threshold'
  /** A threshold exists and nothing is known about the actual distance. */
  | 'unverified';

/**
 * Distance never excludes a grant.
 *
 * There is no distance figure to compare against: the Maps Distance Matrix API
 * was dropped in favour of a keyless directions link (§5.2), so
 * `min_distance_miles` cannot be evaluated numerically. Both silent defaults are
 * wrong and invisible — treating unknown distance as 0 qualifies every
 * distance-gated grant, treating it as infinite disqualifies them all.
 *
 * So the check is advisory and the failure is asymmetric by design. Wrongly
 * hiding a grant costs a patient money they were entitled to and they never
 * learn it existed; wrongly showing one costs them a rejected application. For a
 * tool whose purpose is getting people financial help, the second is the error
 * worth making. The UI must surface the returned state rather than presenting an
 * unverified grant as confirmed.
 */
export function evaluateDistance(
  grant: GrantDoc,
  hasLocalSite: boolean,
  nearestSiteMiles?: number | null,
): DistanceCheck {
  if (grant.min_distance_miles <= 0) return 'no_threshold';

  // Real distance where ClinicalTrials.gov supplied site coordinates and the
  // patient could be anchored (§5.2). This is the only branch that states a
  // fact rather than an inference.
  if (typeof nearestSiteMiles === 'number' && Number.isFinite(nearestSiteMiles)) {
    return nearestSiteMiles >= grant.min_distance_miles ? 'meets_threshold' : 'below_threshold';
  }

  return hasLocalSite ? 'likely_below_threshold' : 'unverified';
}

export interface EligibleGrant {
  grant: GrantCandidate;
  distanceCheck: DistanceCheck;
}

export interface GrantFilterOptions {
  /** True when any matched trial has a site in the patient's own locality. */
  hasLocalSite: boolean;
  /** Miles to the nearest open trial site, when computable. */
  nearestSiteMiles?: number | null;
}

export function filterGrants(
  grants: GrantDoc[],
  profile: PatientProfile,
  options: GrantFilterOptions,
): EligibleGrant[] {
  return grants
    // Closed programs are not shown (Connor, 2026-10-07). They used to be
    // listed with a "this has closed" note so people who'd heard of them
    // (Lazarex, Blue Hope) learned they were gone; Connor chose a list of
    // only what someone can apply to. The records stay in the data, marked
    // discontinued, so they aren't re-added by a later sweep.
    .filter((grant) => grant.verification_status !== 'discontinued')
    .filter((grant) => matchesCountry(grant, profile))
    .filter((grant) => matchesCancer(grant, profile))
    // Age is not stated as often as cancer type or country, so this only
    // excludes on a *confirmed* adult age (blank beats wrong, same as
    // everywhere else): an unstated age does not itself rule a patient in as
    // a minor, but it should not rule out the one signal that would.
    .filter((grant) => !isChildSpecific(grant) || (profile.age !== null && profile.age < 18))
    .map((grant) => ({
      grant: normalizeGrant(grant),
      distanceCheck: evaluateDistance(grant, options.hasLocalSite, options.nearestSiteMiles),
    }));
}

/**
 * Keyless Google Maps directions link, replacing the Distance Matrix API (§5.2).
 * Builds a URL only; it makes no request and needs no key.
 */
export function buildDirectionsUrl(origin: string, destination: string): string {
  if (origin.trim().length === 0 || destination.trim().length === 0) return '';
  const params = new URLSearchParams({
    api: '1',
    origin: origin.trim(),
    destination: destination.trim(),
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const TRAVEL_WORDS = /travel|transport|lodging|accommodation|flight|\bair|fuel|mileage/i;

/** Whether a program's covered expenses include getting to treatment or
 *  staying near it. Shared by the homepage count and the results tab's
 *  "Travel and lodging" / "Other help with costs" split. */
export function coversTravel(coveredExpenses: string[]): boolean {
  return coveredExpenses.some((item) => TRAVEL_WORDS.test(item));
}

/**
 * An open program an adult can be shown: what the homepage counts ("N
 * assistance programs"), so the number follows the data and a program that
 * closes drops out by itself. Counts travel and lodging help and help with
 * other costs alike, the two groups the results page shows. History: the
 * hand-written "20 travel programs" included 2 closed and 3 non-travel
 * programs; counting travel only gave 11; Connor, 2026-10-07, asked for all
 * the help we list (14).
 */
export function isOpenAdultProgram(grant: GrantDoc): boolean {
  // Children's programs aren't counted: the site serves adults (18+) only at
  // launch (Connor, 2026-10-07); they appear only on the under-18 notice.
  return grant.verification_status !== 'discontinued' && !isChildSpecific(grant);
}
