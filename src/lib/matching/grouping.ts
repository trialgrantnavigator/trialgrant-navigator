/**
 * Groups kept trials for display.
 *
 * A ranked list alone buries the thing that often decides whether someone can
 * take part at all: a strongly-matched trial 400 miles away and a local one
 * are different kinds of option, and flattening them into one order hides
 * that. These groups say which is which.
 *
 * Membership is mutually exclusive, so no trial appears twice. Biomarker match
 * is the primary axis, because it answers whether a trial is *right* for this
 * person; distance answers whether they can reach it. Within the best group
 * local trials sort first, so a trial that is both lands at the very top
 * rather than being demoted into a weaker bucket.
 *
 * Membership is derived from structured registry fields, never from the
 * model's rating text: on the AI path that string is generated, and grouping
 * a clinical result by generated prose is the failure the organ lock exists to
 * prevent.
 */

import type { KeptTrial } from '@/lib/gates';
import type { PatientProfile } from '@/types';
import { biomarkerHits } from './score';

export type TrialGroupKey = 'best' | 'nearest' | 'other';

export interface TrialGroup {
  key: TrialGroupKey;
  items: KeptTrial[];
}

export function isLocal(kept: KeptTrial): boolean {
  return kept.candidate.sites.some((site) => site.isLocalRecruiting);
}

export function hasBiomarkerMatch(profile: PatientProfile, kept: KeptTrial): boolean {
  return biomarkerHits(profile, kept.candidate).length > 0;
}

/**
 * Returns the groups in display order, omitting any that are empty. Order
 * within each group is preserved from the ranking, except that the best group
 * floats local trials to the front.
 */
export function groupTrials(profile: PatientProfile, kept: KeptTrial[]): TrialGroup[] {
  const best: KeptTrial[] = [];
  const nearest: KeptTrial[] = [];
  const other: KeptTrial[] = [];

  for (const trial of kept) {
    if (hasBiomarkerMatch(profile, trial)) best.push(trial);
    else if (isLocal(trial)) nearest.push(trial);
    else other.push(trial);
  }

  // Stable: equal-priority trials keep their ranked order.
  const localFirst = [...best].sort((a, b) => Number(isLocal(b)) - Number(isLocal(a)));

  return [
    { key: 'best' as const, items: localFirst },
    { key: 'nearest' as const, items: nearest },
    { key: 'other' as const, items: other },
  ].filter((group) => group.items.length > 0);
}

/** The grouped trials as one flat list, for pagination. */
export function flattenGroups(groups: TrialGroup[]): KeptTrial[] {
  return groups.flatMap((group) => group.items);
}
