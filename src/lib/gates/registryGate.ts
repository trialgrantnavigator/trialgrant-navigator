/**
 * Strict 1-to-1 registry verification. Design doc §6 Layer 4, gate 1.
 *
 * Every identifier the model returns must correspond to a candidate that was
 * actually placed in its context. A hallucinated or altered id is dropped —
 * there is no fuzzy matching and no repair step, because a "corrected" id points
 * at a different real study than the one the rationale describes, which is worse
 * than dropping the result.
 *
 * The index covers both pools (§6 rec 1): ClinicalTrials.gov candidates keyed by
 * NCT id, and Firestore supplemental records keyed by local registry id. Both
 * are built from the same `TrialCandidate[]`, so international trials cannot
 * take a different verification path by accident.
 */

import type { TrialCandidate } from '@/types';

export interface RegistryIndex {
  byId: Map<string, TrialCandidate>;
  size: number;
}

export function buildRegistryIndex(pool: TrialCandidate[]): RegistryIndex {
  const byId = new Map<string, TrialCandidate>();

  for (const candidate of pool) {
    byId.set(candidate.candidateId, candidate);
    if (candidate.nctId) byId.set(candidate.nctId, candidate);
    if (candidate.localTrialId) byId.set(candidate.localTrialId, candidate);
  }

  return { byId, size: pool.length };
}

/** Resolves an identifier to its pool candidate, or null if it was never offered. */
export function verifyAgainstRegistry(
  index: RegistryIndex,
  candidateId: string,
  nctId: string | null,
): TrialCandidate | null {
  return index.byId.get(candidateId) ?? (nctId ? index.byId.get(nctId) ?? null : null);
}
