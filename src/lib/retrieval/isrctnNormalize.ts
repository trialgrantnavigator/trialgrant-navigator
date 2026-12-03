/**
 * ISRCTN registry record -> TrialCandidate.
 *
 * Mirrors nciNormalize.ts: a pure function over the parsed record, testable
 * against a recorded real response rather than one imagined from docs. The
 * two facts that drive most of what follows are documented in isrctnTypes.ts
 * (no per-site recruiting status, no structured organ-specific condition
 * list, status must be derived from dates).
 */

import type { CandidateSource, TrialCandidate, TrialSite } from '@/types';
import type { IsrctnAgeLimit, IsrctnTrial, IsrctnTrialCentre } from './isrctnTypes';
import { normalizePhaseText } from './ctgovTypes';

const COUNTRY_CODES: Record<string, string> = {
  'United Kingdom': 'GB',
  England: 'GB',
  Scotland: 'GB',
  Wales: 'GB',
  'Northern Ireland': 'GB',
  Ireland: 'IE',
  'United States': 'US',
  Canada: 'CA',
  Australia: 'AU',
  'New Zealand': 'NZ',
  Germany: 'DE',
  France: 'FR',
  Spain: 'ES',
  Italy: 'IT',
  Netherlands: 'NL',
};

function countryCodeFor(country: string): string {
  return COUNTRY_CODES[country.trim()] ?? '';
}

/**
 * `fast-xml-parser` coerces a text node that looks numeric into a JS number —
 * confirmed live: a real trial centre's `<zip>` came back as a `number`, which
 * crashed `.trim()`. Every text field read from the parsed XML goes through
 * this rather than assuming the type system's `string` is what actually
 * arrives at runtime.
 */
function str(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

/** `fast-xml-parser` gives one object when an element repeats once, an array when it repeats more. */
function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Recruitment status is not an enum ISRCTN publishes directly — it is derived
 * from dates, with `recruitmentStatusOverride` taking priority when the
 * registry has manually flagged the trial (confirmed live: real values include
 * "Stopped" and "Suspended", which the date math alone would not catch, since
 * a stopped trial's `recruitmentEnd` is often still in the future).
 *
 * Deliberately returns 'unknown' rather than guessing when there are no dates
 * and no override to go on — 'unknown' is outside OPEN_STATUSES, so the
 * candidate is excluded rather than shown as open on no evidence.
 */
export function deriveIsrctnStatus(
  participants: IsrctnTrial['participants'],
  now: Date,
): string {
  const override = str(participants?.recruitmentStatusOverride).toLowerCase();
  if (override) return override.replace(/\s+/g, '_');

  const startRaw = str(participants?.recruitmentStart);
  const endRaw = str(participants?.recruitmentEnd);
  const start = startRaw ? new Date(startRaw) : null;
  const end = endRaw ? new Date(endRaw) : null;
  const startValid = start && !Number.isNaN(start.getTime());
  const endValid = end && !Number.isNaN(end.getTime());

  if (startValid && start! > now) return 'not_yet_recruiting';
  if (endValid && end! < now) return 'completed';
  if (startValid) return 'recruiting';
  return 'unknown';
}

function parseAgeLimit(value: IsrctnAgeLimit | string | undefined): number | null {
  if (value === undefined) return null;
  const raw = typeof value === 'object' ? (value['@_value'] ?? value['#text']) : value;
  const n = Number.parseFloat(str(raw));
  return Number.isFinite(n) ? n : null;
}

function normalizeGender(value: string | undefined): string {
  const v = str(value).toUpperCase();
  if (v === 'MALE' || v === 'FEMALE') return v;
  return 'ALL';
}

/** The first paragraph of the plain-English summary, as a stand-in for ct.gov's short `briefSummary`. */
function firstParagraph(text: string | undefined): string {
  const value = str(text);
  if (!value) return '';
  const [first] = value.split(/\n\s*\n/);
  return str(first);
}

/**
 * Per-condition free text, one cancer type per line for basket trials
 * (e.g. "Bladder Cancer\nPancreatic Cancer\n..."). Falls back to the title
 * when the registry gives no condition description at all — see the header
 * comment in isrctnTypes.ts for why an empty list is the worse failure mode.
 */
function extractConditions(trial: IsrctnTrial, title: string): string[] {
  const entries = toArray(trial.conditions?.condition)
    .flatMap((c) => str(c.description).split('\n'))
    .map((line) => str(line))
    .filter(Boolean);
  return entries.length > 0 ? entries : title ? [title] : [];
}

function normalizeSite(centre: IsrctnTrialCentre, status: string): TrialSite | null {
  const city = str(centre.city);
  const country = str(centre.country);
  if (!city && !country) return null;
  return {
    facility: str(centre.name),
    city,
    state: str(centre.state) || null,
    country,
    countryCode: countryCodeFor(country),
    postalCode: str(centre.zip) || null,
    // ISRCTN publishes recruiting status at the trial level only, not per site.
    status,
    lat: null,
    lon: null,
    distanceMiles: null,
    isLocalRecruiting: false,
  };
}

export interface NormalizeIsrctnOptions {
  source?: CandidateSource;
  now?: Date;
}

export function normalizeIsrctnTrial(
  trial: IsrctnTrial,
  options: NormalizeIsrctnOptions = {},
): TrialCandidate | null {
  const isrctnId = str(trial['@_publicIdentifierCanonical']);
  if (!isrctnId) return null;

  const title = str(trial.trialDescription?.title);
  if (!title) return null;

  const now = options.now ?? new Date();
  const nctId = str(trial.externalRefs?.clinicalTrialsGovNumber) || null;
  const status = deriveIsrctnStatus(trial.participants, now);
  const sites = toArray(trial.participants?.trialCentres?.trialCentre)
    .map((centre) => normalizeSite(centre, status))
    .filter((site): site is TrialSite => site !== null);

  const interventions = toArray(trial.interventions?.intervention);
  const phase = normalizePhaseText(str(interventions[0]?.phase));
  const inclusion = str(trial.participants?.inclusion);
  const exclusion = str(trial.participants?.exclusion);

  return {
    candidateId: isrctnId,
    nctId,
    localTrialId: isrctnId,
    source: options.source ?? 'isrctn',
    tiers: ['tierB_indication'],
    title,
    phase,
    studyType: str(trial.trialDesign?.primaryStudyDesign).toUpperCase() || 'INTERVENTIONAL',
    primaryPurpose: '',
    minAgeYears: parseAgeLimit(trial.participants?.lowerAgeLimit),
    maxAgeYears: parseAgeLimit(trial.participants?.upperAgeLimit),
    eligibleSex: normalizeGender(trial.participants?.gender),
    eligibilityCriteria: [inclusion, exclusion].filter(Boolean).join('\n\n'),
    conditions: extractConditions(trial, title),
    biomarkers: [],
    recruitingStatus: status,
    briefSummary: firstParagraph(trial.trialDescription?.plainEnglishSummary),
    sites,
    studyUrl: `https://www.isrctn.com/${isrctnId}`,
    lastSyncedUtc: null,
    centralContact: null,
    statusVerified: null,
    synthetic: false,
  };
}
