/**
 * ISRCTN query construction. Deliberately simpler than ct.gov's multi-tier
 * fan-out (query.ts): ISRCTN is one national registry, not a global pool that
 * needs local/national/pan-tumor widening, so one broad `condition:` term is
 * enough. Favors the canonical organ label over the specific extracted text
 * for the same reason registryCondition() does for ct.gov — a narrow phrase
 * undercounts against a registry's own tagging, and the app's structured
 * gates (not this query) are what enforce precision.
 */

import type { PatientProfile } from '@/types';
import { CANONICAL_ORGAN_LABEL, organsIn } from '@/lib/gates/organProfiles';
import { cleanCancerType } from './query';
import type { IsrctnQuery } from './isrctnTypes';

export function buildIsrctnQuery(profile: PatientProfile): IsrctnQuery {
  const organ = [...organsIn(profile.cancerType)][0];
  const term = organ ? CANONICAL_ORGAN_LABEL[organ] : cleanCancerType(profile.cancerType);
  return { q: `condition:"${term}"`, limit: 50 };
}
