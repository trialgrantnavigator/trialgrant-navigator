/**
 * Programmatic anatomical organ lock. Design doc §6 Layer 4, gate 2.
 *
 * Checks the registry's structured `conditions` list, never the model's
 * generated rationale (§6 rec 3). Two consequences follow, and both matter:
 * the check cannot be talked out of a decision by persuasive prose, and it is
 * language-independent — a Spanish-language rationale is simply not consulted,
 * so the failure mode §6 rec 2 warns about cannot occur.
 */

import type { TrialCandidate } from '@/types';
import { isPanTumorCondition, organsIn, type OrganKey } from './organProfiles';

export type OrganLockVerdict =
  | 'match'
  | 'pan_tumor'
  | 'mismatch'
  /** The trial's conditions name no recognized organ. Cannot judge; does not drop. */
  | 'trial_organ_unknown'
  /** The patient's cancer type names no recognized organ. The gate cannot run at all. */
  | 'patient_organ_unknown';

export interface OrganLockResult {
  verdict: OrganLockVerdict;
  patientOrgans: OrganKey[];
  trialOrgans: OrganKey[];
}

export function evaluateOrganLock(
  candidate: TrialCandidate,
  patientCancerType: string,
): OrganLockResult {
  const patientOrgans = [...organsIn(patientCancerType)];

  if (patientOrgans.length === 0) {
    // Without a known patient organ there is nothing to lock against. Reported
    // rather than silently passed, so the UI can say the check did not run
    // instead of implying it passed (§6 rec 4).
    return { verdict: 'patient_organ_unknown', patientOrgans, trialOrgans: [] };
  }

  if (candidate.conditions.some(isPanTumorCondition)) {
    return { verdict: 'pan_tumor', patientOrgans, trialOrgans: [] };
  }

  const trialOrgans = [...organsIn(candidate.conditions.join(' | '))];

  if (trialOrgans.length === 0) {
    return { verdict: 'trial_organ_unknown', patientOrgans, trialOrgans };
  }

  const overlaps = trialOrgans.some((organ) => patientOrgans.includes(organ));
  return {
    verdict: overlaps ? 'match' : 'mismatch',
    patientOrgans,
    trialOrgans,
  };
}

export function isOrganMismatch(candidate: TrialCandidate, patientCancerType: string): boolean {
  return evaluateOrganLock(candidate, patientCancerType).verdict === 'mismatch';
}
