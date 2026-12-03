/**
 * The results-page filter chips. Like grouping.ts, every filter reads
 * structured registry fields (site recruiting status, the biomarker overlap
 * check, the registry's own phase), never the model's generated text, so a
 * filter can't hide or show a trial because of how the AI happened to word it.
 */

import type { KeptTrial } from '@/lib/gates';
import type { PatientProfile } from '@/types';
import { hasBiomarkerMatch, isLocal } from './grouping';

export type TrialFilter = 'all' | 'near' | 'biomarker' | 'phase3';

/** "Phase 3", "PHASE3", "Phase 2/Phase 3", "Phase III". A Phase 2/3 trial
 *  has a Phase 3 part, so it counts. */
function isPhase3(kept: KeptTrial): boolean {
  return /(?:phase\s*)(?:3|iii)\b|\/\s*(?:phase\s*)?(?:3|iii)\b/i.test(kept.candidate.phase);
}

export function matchesFilter(filter: TrialFilter, profile: PatientProfile, kept: KeptTrial): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'near':
      return isLocal(kept);
    case 'biomarker':
      return hasBiomarkerMatch(profile, kept);
    case 'phase3':
      return isPhase3(kept);
  }
}

/**
 * Every filter, always, with its count and whether picking it would change
 * the list. Connor (2026-10-02) saw chips vanish when they matched nothing
 * or everything and read it as the feature being gone, so a chip that would
 * not narrow the list is shown disabled instead of hidden.
 */
export function filterOptions(
  profile: PatientProfile,
  kept: KeptTrial[],
): Array<{ filter: Exclude<TrialFilter, 'all'>; count: number; narrows: boolean }> {
  const filters: Array<Exclude<TrialFilter, 'all'>> = ['near', 'biomarker', 'phase3'];
  return filters.map((filter) => {
    const count = kept.filter((k) => matchesFilter(filter, profile, k)).length;
    return { filter, count, narrows: count > 0 && count < kept.length };
  });
}
