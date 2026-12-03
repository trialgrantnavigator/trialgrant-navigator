/**
 * Private-beta feedback (/beta): what an invited tester may send, and the
 * only user-typed text this service stores. Connor, 2026-10-08.
 *
 * Kept narrow on purpose, because everywhere else the site stores nothing
 * a visitor enters (privacy page). A submission holds the tester's answers
 * and note, an optional first name, which *fictional* sample profile they
 * used (with that profile's fields only when its text was unedited), and
 * the IDs of the trials and programs shown. Never their own report or a
 * profile they typed. Everything is length-capped and allow-listed here,
 * on the server, whatever the browser sends.
 *
 * Shared with the browser for the answer lists and types, like feedback.ts.
 */

export const BETA_ANSWERS = {
  relevant: ['yes', 'some', 'no', 'unsure'],
  costHelp: ['yes', 'some', 'no', 'skipped'],
} as const;

export type BetaQuestion = keyof typeof BETA_ANSWERS;

export interface BetaFeedback {
  relevant?: (typeof BETA_ANSWERS)['relevant'][number];
  costHelp?: (typeof BETA_ANSWERS)['costHelp'][number];
  note: string;
  name: string;
  /** A betaProfiles.ts id, or null when no sample was used. */
  sampleId: string | null;
  /** The fictional sample's searched fields, only when its text was unedited. */
  sample: { cancerType: string; stage: string; age: number | null; country: string; location: string } | null;
  trialIds: string[];
  programIds: string[];
  /** Whether results came from the AI or the non-AI fallback. */
  aiRanked: boolean;
  language: 'en' | 'es';
  /** Links the note to its search in beta_searches (random, per search). */
  searchId: string | null;
}

/**
 * Every beta search's results, recorded automatically whether or not the
 * tester sends feedback (Connor, 2026-10-09), so each profile tried can be
 * reviewed against exactly what it returned. The searched fields only,
 * never the report or description text; trial IDs in ranked order.
 */
export interface BetaSearch {
  searchId: string;
  sampleId: string | null;
  /** True when the fields came from an unedited fictional sample. */
  sampleUnedited: boolean;
  profile: { cancerType: string; stage: string; age: number | null; sex: string; biomarkers: string[]; country: string; location: string };
  trialIds: string[];
  programIds: string[];
  /**
   * AI picks a safety check removed, with the check's name (2026-10-23):
   * Megan's two searches with a mistyped ZIP showed 0 trials though the
   * server logged 4 AI picks each, and nothing recorded what removed them.
   * Trial IDs and a fixed reason word only.
   */
  removed: Array<{ id: string; reason: (typeof REMOVAL_REASONS)[number] }>;
  /** Kept, but held back by "close to home only". */
  heldBackIds: string[];
  aiRanked: boolean;
  /**
   * Why the page used the no-AI list, when it did (2026-10-23: a search
   * fell back though the server answered twice, and nothing said why).
   */
  fallbackReason: (typeof FALLBACK_REASONS)[number] | null;
  language: 'en' | 'es';
}

/** proxyProvider.ts MatchDegradeReason, as the words a record may hold. */
export const FALLBACK_REASONS = [
  'app_check_failed', 'rate_limited', 'too_many_requests', 'upstream_failure', 'network_error', 'not_configured',
] as const;

/** gates/index.ts DropReason, as the words a record may hold. */
export const REMOVAL_REASONS = [
  'not_in_registry_pool', 'organ_mismatch', 'receptor_status_mismatch', 'her2_status_mismatch',
  'gene_status_mismatch', 'driver_excluded', 'msi_status_mismatch', 'stage_mismatch', 'contraindicated',
] as const;

const SEARCH_ID = /^[a-z0-9-]{8,40}$/;

export function cleanBetaSearch(body: unknown): BetaSearch | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.searchId !== 'string' || !SEARCH_ID.test(b.searchId)) return null;
  const p = (b.profile && typeof b.profile === 'object' ? b.profile : {}) as Record<string, unknown>;
  return {
    searchId: b.searchId,
    sampleId: typeof b.sampleId === 'string' && /^[a-z0-9-]{1,40}$/.test(b.sampleId) ? b.sampleId : null,
    sampleUnedited: b.sampleUnedited === true,
    profile: {
      cancerType: text(p.cancerType, 80),
      stage: text(p.stage, 20),
      age: typeof p.age === 'number' && p.age > 0 && p.age < 120 ? Math.round(p.age) : null,
      sex: text(p.sex, 20),
      biomarkers: Array.isArray(p.biomarkers) ? p.biomarkers.map((m) => text(m, 40)).filter(Boolean).slice(0, 12) : [],
      country: text(p.country, 60),
      location: text(p.location, 80),
    },
    trialIds: ids(b.trialIds, 60),
    programIds: ids(b.programIds, 40),
    removed: Array.isArray(b.removed)
      ? b.removed
          .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>) : {}))
          .map((r) => ({ id: ids([r.id], 1)[0], reason: oneOf(r.reason, REMOVAL_REASONS) }))
          .filter((r): r is BetaSearch['removed'][number] => Boolean(r.id && r.reason))
          .slice(0, 40)
      : [],
    heldBackIds: ids(b.heldBackIds, 60),
    aiRanked: b.aiRanked === true,
    fallbackReason: oneOf(b.fallbackReason, FALLBACK_REASONS) ?? null,
    language: b.language === 'es' ? 'es' : 'en',
  };
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const ids = (value: unknown, max: number) =>
  Array.isArray(value)
    ? [...new Set(value.filter((v): v is string => typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,60}$/.test(v)))].slice(0, max)
    : [];
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;

/** Null when there is nothing worth storing (no answer and no note). */
export function cleanBetaFeedback(body: unknown): BetaFeedback | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const sampleId = typeof b.sampleId === 'string' && /^[a-z0-9-]{1,40}$/.test(b.sampleId) ? b.sampleId : null;
  const s = (sampleId && b.sample && typeof b.sample === 'object' ? b.sample : null) as Record<string, unknown> | null;
  const relevant = oneOf(b.relevant, BETA_ANSWERS.relevant);
  const costHelp = oneOf(b.costHelp, BETA_ANSWERS.costHelp);
  const feedback: BetaFeedback = {
    // Left out when unanswered, never undefined: Firestore refuses to store
    // an undefined field, which made the first live test submission fail.
    ...(relevant ? { relevant } : {}),
    ...(costHelp ? { costHelp } : {}),
    note: text(b.note, 2000),
    name: text(b.name, 60),
    sampleId,
    sample: s
      ? {
          cancerType: text(s.cancerType, 80),
          stage: text(s.stage, 20),
          age: typeof s.age === 'number' && s.age > 0 && s.age < 120 ? Math.round(s.age) : null,
          country: text(s.country, 60),
          location: text(s.location, 80),
        }
      : null,
    trialIds: ids(b.trialIds, 60),
    programIds: ids(b.programIds, 40),
    aiRanked: b.aiRanked === true,
    language: b.language === 'es' ? 'es' : 'en',
    searchId: typeof b.searchId === 'string' && SEARCH_ID.test(b.searchId) ? b.searchId : null,
  };
  if (!feedback.relevant && !feedback.costHelp && feedback.note.length === 0) return null;
  return feedback;
}
