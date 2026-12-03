/**
 * Client-side pipeline orchestration.
 *
 * Wires the phases together: retrieval (§6 Layer 2-3) -> match provider
 * (§6 Layer 1) -> deterministic gates (§6 Layer 4), with the grant filter
 * running before the match so the provider only ever sees eligible grants.
 *
 * Nothing here is transmitted anywhere except the ClinicalTrials.gov query.
 * Patient details stay in memory for the life of the page.
 */

import type { GrantDoc, PatientProfile, SupplementalTrialDoc, TrialCandidate } from '@/types';
import { applySafetyGates, filterGrants, showableCandidates, type EligibleGrant, type GateReport } from '@/lib/gates';
import { ensureTopBiomarkerMatchIncluded } from '@/lib/matching/biomarkerSafetyNet';
import type { MatchProvider } from '@/lib/matching/localRanker';
import { assembleCandidatePool, createLiveTransport, nearestSiteMiles } from '@/lib/retrieval';

export type PipelineStage =
  | 'extracting'
  | 'auditing'
  | 'querying'
  | 'pairing'
  | 'done';

export interface PipelineResult {
  pool: TrialCandidate[];
  report: GateReport;
  grants: EligibleGrant[];
  providerKind: 'model' | 'local';
  /** Candidates retrieved, for the "we screened N" copy (§6.1). */
  screened: number;
  /** Miles to the nearest open site, when measurable. */
  nearestSiteMiles: number | null;
  /**
   * Trials held back because the patient said they cannot travel and the trial
   * has no recruiting site near them.
   *
   * Kept as a separate list rather than dropped: `travelWillingness` was
   * previously written into the profile and then read by nothing at all — no
   * filter, no ranking, not even the prompt — so "Strictly local" silently
   * returned the same results as "willing to travel". Someone stating a real
   * constraint about their own life deserves it to have an effect.
   *
   * It is a preference, not a safety gate, so these are withheld rather than
   * discarded, counted out loud in the UI, and one click away. The grant
   * filter's reasoning applies here too: quietly hiding something a patient
   * might have wanted is its own kind of harm.
   */
  withheldNonLocal: GateReport['kept'];
}

export interface RunPipelineOptions {
  profile: PatientProfile;
  supplementalTrials: SupplementalTrialDoc[];
  grants: GrantDoc[];
  provider: MatchProvider;
  /**
   * Passed to the retrieval transport, not just the model provider. The NCI
   * query is the one retrieval call that goes through our proxy rather than
   * straight to a public registry, so it is the one that needs attesting.
   * Without it the request was rejected at the door, and the rejection path
   * logs nothing — so the second registry failed in complete silence.
   */
  getAppCheckToken?: () => Promise<string | null>;
  proxyBaseUrl?: string;
  onStage?: (stage: PipelineStage) => void;
  /** How many studies retrieval found, reported as soon as it is known so the
   *  loading screen can show it. The same number the results page later
   *  reports as "N trials reviewed" (result.pool.length). */
  onPoolAssembled?: (count: number) => void;
}

export async function runPipeline(options: RunPipelineOptions): Promise<PipelineResult> {
  const { profile, supplementalTrials, grants, provider, onStage, onPoolAssembled } = options;

  onStage?.('extracting');
  const transport = createLiveTransport({
    getAppCheckToken: options.getAppCheckToken,
    proxyBaseUrl: options.proxyBaseUrl,
  });

  onStage?.('querying');
  // VITE_ENABLE_NCI existed, and the pool checked an enableNci option, but
  // nothing ever connected the two: the option was always undefined, so the
  // second registry was never queried no matter what the environment said.
  const pool = await assembleCandidatePool(profile, {
    transport,
    supplementalTrials,
    enableNci: import.meta.env.VITE_ENABLE_NCI === 'true',
    // Off by default — see AssemblePoolOptions.enableIsrctn for why.
    enableIsrctn: import.meta.env.VITE_ENABLE_ISRCTN === 'true',
  });

  onPoolAssembled?.(pool.candidates.length);
  onStage?.('pairing');
  const hasLocalSite = pool.candidates.some((candidate) =>
    candidate.sites.some((site) => site.isLocalRecruiting),
  );
  // Deterministic filter runs first; the provider receives only eligible grants
  // and never decides membership (§3.4 rec 3).
  // Nearest measured distance across the whole pool, when coordinates allowed
  // it. This is what turns the grant distance check from an inference into a
  // measurement (§3.4.2).
  const measured = pool.candidates
    .map(nearestSiteMiles)
    .filter((miles): miles is number => miles !== null);
  const eligibleGrants = filterGrants(grants, profile, {
    hasLocalSite,
    nearestSiteMiles: measured.length > 0 ? Math.min(...measured) : null,
  });

  // Chosen from trials the safety gates would let through, so the 40 the
  // model sees (and the ranking without AI) aren't spent on trials removed
  // after it answers. The gates still run on the answer below.
  const showable = showableCandidates(pool.candidates, profile);
  const selected = await provider.match(profile, showable, profile.language);
  // Catches the model silently dropping its own strongest biomarker match —
  // see biomarkerSafetyNet.ts. A no-op on the local-ranker path, which
  // already includes its own top pick by construction; meaningful only when
  // the model's selection actually diverged from the deterministic ranking.
  const matched = ensureTopBiomarkerMatchIncluded(selected, showable, profile);

  onStage?.('auditing');
  const report = applySafetyGates(matched, pool.candidates, profile);

  // Locality preference, applied after the safety gates and deliberately kept
  // out of them: the gates decide what is *unsafe* to show, this decides what
  // the patient asked not to be shown. Conflating the two would let a
  // preference masquerade as a safety finding in the drop counts.
  const strictlyLocal = profile.travelWillingness === 'strictly_local';
  // Named distinctly from the `hasLocalSite` boolean above, which is a
  // pool-wide flag for the grant filter rather than a per-trial test.
  const keptHasLocalSite = (kept: GateReport['kept'][number]) =>
    kept.candidate.sites.some((site) => site.isLocalRecruiting);

  const withheldNonLocal = strictlyLocal
    ? report.kept.filter((kept) => !keptHasLocalSite(kept))
    : [];
  const visible = strictlyLocal ? report.kept.filter(keptHasLocalSite) : report.kept;

  onStage?.('done');
  return {
    pool: pool.candidates,
    report: { ...report, kept: visible },
    grants: eligibleGrants,
    providerKind: provider.kind,
    screened: matched.length,
    nearestSiteMiles: measured.length > 0 ? Math.min(...measured) : null,
    withheldNonLocal,
  };
}

/**
 * How the result set should be described to the user. Design doc §6.1 —
 * counts, never identities, and the three empty outcomes distinguished.
 */
export type ResultSummary =
  | { kind: 'results'; kept: number; dropped: number }
  | { kind: 'empty_pool' }
  | { kind: 'none_selected'; screened: number }
  | { kind: 'all_dropped'; dropped: number };

export function summarizeResults(result: PipelineResult): ResultSummary {
  if (result.pool.length === 0) return { kind: 'empty_pool' };
  if (result.screened === 0) return { kind: 'none_selected', screened: result.pool.length };
  if (result.report.kept.length === 0) {
    return { kind: 'all_dropped', dropped: result.report.dropped.length };
  }
  return { kind: 'results', kept: result.report.kept.length, dropped: result.report.dropped.length };
}
