/**
 * The network boundary for trial retrieval.
 *
 * Every upstream call the pipeline makes passes through this interface. Phases
 * 0–4 ship only the fixture implementation, so those phases contain no `fetch`
 * call at all — the "no live API calls before Phase 5" constraint is enforced by
 * there being no code that could make one, rather than by convention. Phase 5
 * adds a live implementation alongside the fixture one; nothing upstream of this
 * file changes when it does.
 */

import type { NciSearchRequest, RetrievalTier, TrialCandidate } from '@/types';
import type { CtgovQuery, CtgovSearchResponse } from './ctgovTypes';
import type { IsrctnQuery } from './isrctnTypes';

export interface TrialSearchTransport {
  /** Identifies the implementation in logs and in the provenance line shown to users. */
  readonly name: string;
  /** True when responses are fabricated, which propagates to `TrialCandidate.synthetic`. */
  readonly synthetic: boolean;

  searchClinicalTrialsGov(tier: RetrievalTier, params: CtgovQuery): Promise<CtgovSearchResponse>;

  /**
   * Routed through the backend proxy in Phase 5, since NCI CTRP requires a
   * developer key (§3.2). Returns already-normalized candidates because the
   * proxy does the mapping server-side.
   */
  searchNci(request: NciSearchRequest): Promise<TrialCandidate[]>;

  /**
   * Called directly from the browser, like ClinicalTrials.gov: ISRCTN needs no
   * key and its API sends an open CORS header (confirmed live). Gated behind
   * VITE_ENABLE_ISRCTN and only queried for UK-resolved profiles — see
   * pool.ts. Returns already-normalized candidates, same contract as NCI.
   */
  searchIsrctn(query: IsrctnQuery): Promise<TrialCandidate[]>;
}
