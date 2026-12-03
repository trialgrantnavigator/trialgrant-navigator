/**
 * Fixture transport. The only implementation that exists before Phase 5.
 *
 * Returns fabricated responses per tier. It performs no I/O whatsoever — there
 * is no network code in this file and no dependency that could introduce one.
 */

import {
  BREAST_HER2,
  CLOSED_TRIAL,
  COLORECTAL_MSI,
  FOREIGN_ONLY,
  NSCLC_DECOY,
  NTRK_BASKET,
  PANCREATIC_CHEMO_NATIONAL,
  PANCREATIC_KRAS_LOCAL,
} from '@/data/fixtures/ctgovStudies';
import type { NciSearchRequest, RetrievalTier, TrialCandidate } from '@/types';
import type { CtgovQuery, CtgovSearchResponse, CtgovStudy } from './ctgovTypes';
import type { IsrctnQuery } from './isrctnTypes';
import type { TrialSearchTransport } from './transport';

/**
 * Per-tier results, shaped to mirror how the real fan-out behaves: narrow tiers
 * return few studies, broad tiers return more, and the same study legitimately
 * appears in several tiers — which is what makes the merge step meaningful.
 */
const TIER_RESULTS: Record<RetrievalTier, CtgovStudy[]> = {
  tier0_local: [PANCREATIC_KRAS_LOCAL, NSCLC_DECOY],
  tier0_local_condition: [PANCREATIC_KRAS_LOCAL],
  tierA_national: [PANCREATIC_KRAS_LOCAL, PANCREATIC_CHEMO_NATIONAL, CLOSED_TRIAL, FOREIGN_ONLY],
  tierB_indication: [PANCREATIC_CHEMO_NATIONAL, BREAST_HER2, COLORECTAL_MSI],
  tierC_pantumor: [NTRK_BASKET, PANCREATIC_KRAS_LOCAL],
};

export interface FixtureTransportOptions {
  /** Override per-tier results for a specific test case. */
  tierResults?: Partial<Record<RetrievalTier, CtgovStudy[]>>;
  /** Candidates the NCI proxy would return. Empty by default, matching the flag being off. */
  nciCandidates?: TrialCandidate[];
  /** Candidates ISRCTN would return. Empty by default, matching the flag being off. */
  isrctnCandidates?: TrialCandidate[];
}

export function createFixtureTransport(options: FixtureTransportOptions = {}): TrialSearchTransport {
  const results = { ...TIER_RESULTS, ...options.tierResults };

  return {
    name: 'fixture',
    synthetic: true,

    async searchClinicalTrialsGov(
      tier: RetrievalTier,
      _params: CtgovQuery,
    ): Promise<CtgovSearchResponse> {
      const studies = results[tier] ?? [];
      return { totalCount: studies.length, studies };
    },

    async searchNci(_request: NciSearchRequest): Promise<TrialCandidate[]> {
      return options.nciCandidates ?? [];
    },

    async searchIsrctn(_query: IsrctnQuery): Promise<TrialCandidate[]> {
      return options.isrctnCandidates ?? [];
    },
  };
}
