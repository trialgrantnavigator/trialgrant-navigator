/**
 * Deterministic post-processing safety gates. Design doc §6 Layer 4.
 *
 * These run after the model responds and cannot be bypassed by it. Order is
 * registry verification -> organ lock -> contraindication, cheapest and most
 * certain first: a hallucinated id is not worth running an organ check against.
 * The trial-level checks also run before the model, on the whole pool
 * (`showableCandidates`), so the shortlist isn't spent on trials that would
 * be removed here.
 *
 * Every drop is recorded with a reason. The report distinguishes checks that
 * *passed* from checks that could not *run*, which is what lets the UI describe
 * the screen honestly rather than showing one confident badge regardless of
 * outcome (§6 rec 4).
 */

import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import { evaluateContraindication } from './contraindication';
import { evaluateOrganLock, type OrganLockVerdict } from './organLock';
import { evaluateHealthExclusion } from './healthExclusion';
import { evaluateHer2Status, evaluateReceptorStatus } from './receptorStatus';
import { evaluateGeneStatus } from './geneStatus';
import { evaluateDriverExclusion } from './driverExclusion';
import { evaluateMsiStatus } from './msiStatus';
import { buildRegistryIndex, verifyAgainstRegistry } from './registryGate';
import { evaluateStageCompatibility } from './stageCompatibility';

export * from './contraindication';
export * from './grantFilter';
export * from './healthExclusion';
export * from './organLock';
export * from './organProfiles';
export * from './receptorStatus';
export * from './geneStatus';
export * from './driverExclusion';
export * from './msiStatus';
export * from './registryGate';
export * from './stageCompatibility';

export type DropReason =
  | 'not_in_registry_pool'
  | 'organ_mismatch'
  | 'receptor_status_mismatch'
  | 'her2_status_mismatch'
  | 'gene_status_mismatch'
  | 'driver_excluded'
  | 'msi_status_mismatch'
  | 'stage_mismatch'
  | 'health_excluded'
  | 'contraindicated';

export interface DroppedTrial {
  trial: LlmMatchedTrial;
  reason: DropReason;
  detail: string;
}

export interface KeptTrial {
  trial: LlmMatchedTrial;
  candidate: TrialCandidate;
  organVerdict: OrganLockVerdict;
}

export interface GateReport {
  kept: KeptTrial[];
  dropped: DroppedTrial[];
  /**
   * False when the patient's cancer type named no recognized organ, in which
   * case the organ lock could not run on any trial. The UI must not claim an
   * exclusion screen passed when it never executed.
   */
  organLockApplied: boolean;
  poolSize: number;
}

/** A gate's verdict on one trial, before or after the model has seen it. */
export interface CandidateGateResult {
  organVerdict: OrganLockVerdict;
  drop: { reason: Exclude<DropReason, 'not_in_registry_pool' | 'contraindicated'>; detail: string } | null;
}

/**
 * Every check that reads only the trial and the profile: organ lock,
 * receptor, HER2, gene status, driver exclusion, MSI, stage. The pipeline
 * runs these on the whole pool before the shortlist is cut
 * (`showableCandidates`) and applySafetyGates runs them again on what comes
 * back, so what the model is shown and what may be displayed can't drift.
 * Before 2026-11-04 they ran only after the model: over 31 beta profiles,
 * 142 of the model's 40-trial shortlists (often the top-ranked trial) were
 * trials these checks would then remove.
 */
export function evaluateCandidateGates(candidate: TrialCandidate, profile: PatientProfile): CandidateGateResult {
  const organ = evaluateOrganLock(candidate, profile.cancerType);
  const result = (drop: CandidateGateResult['drop']): CandidateGateResult => ({ organVerdict: organ.verdict, drop });

  if (organ.verdict === 'mismatch') {
    return result({
      reason: 'organ_mismatch',
      detail: `Trial conditions name ${organ.trialOrgans.join(', ')}; patient profile is ${organ.patientOrgans.join(', ')}.`,
    });
  }

  if (evaluateReceptorStatus(candidate, profile.cancerType, profile.biomarkers) === 'mismatch') {
    return result({
      reason: 'receptor_status_mismatch',
      detail: 'Trial requires hormone-receptor-positive disease; patient profile is triple-negative.',
    });
  }

  if (evaluateHer2Status(candidate, profile.biomarkers) === 'mismatch') {
    return result({
      reason: 'her2_status_mismatch',
      detail: 'Trial requires HER2-negative disease; patient profile is HER2-positive.',
    });
  }

  const geneStatus = evaluateGeneStatus(candidate, profile.biomarkers);
  if (geneStatus.verdict === 'mismatch') {
    return result({
      reason: 'gene_status_mismatch',
      detail: `Trial names ${geneStatus.gene} only as wild-type/negative; patient profile has a ${geneStatus.gene} finding.`,
    });
  }

  const driver = evaluateDriverExclusion(candidate, profile.biomarkers, profile.cancerType);
  if (driver.verdict === 'mismatch') {
    return result({
      reason: 'driver_excluded',
      detail: `Eligibility criteria exclude ${driver.gene}: "${driver.evidence}"`,
    });
  }

  if (evaluateMsiStatus(candidate, profile.biomarkers, profile.cancerType) === 'mismatch') {
    return result({
      reason: 'msi_status_mismatch',
      detail: 'Trial and profile disagree on microsatellite status (MSI-high/dMMR vs stable/pMMR).',
    });
  }

  if (evaluateStageCompatibility(candidate, profile.cancerStage) === 'mismatch') {
    return result({
      reason: 'stage_mismatch',
      detail: 'Trial is limited to resected/resectable/unresectable-non-metastatic disease; patient profile is Stage IV.',
    });
  }

  if (evaluateHealthExclusion(candidate, profile.healthFindings)) {
    return result({ reason: 'health_excluded', detail: 'Eligibility criteria exclude a health finding in the report.' });
  }

  return result(null);
}

/** Drops that may go in a beta record. A health drop would say something about
 *  the patient's health, which stays in the browser. */
export function recordableDrops(dropped: DroppedTrial[]) {
  return dropped.flatMap((drop) => (drop.reason === 'health_excluded' ? [] : [{ ...drop, reason: drop.reason }]));
}

/** The pool minus trials the gates would remove anyway: what the model and
 *  the ranking without AI choose from. */
export function showableCandidates(pool: TrialCandidate[], profile: PatientProfile): TrialCandidate[] {
  return pool.filter((candidate) => evaluateCandidateGates(candidate, profile).drop === null);
}

export function applySafetyGates(
  matched: LlmMatchedTrial[],
  pool: TrialCandidate[],
  profile: PatientProfile,
): GateReport {
  const index = buildRegistryIndex(pool);
  const kept: KeptTrial[] = [];
  const dropped: DroppedTrial[] = [];
  let organLockApplied = false;

  for (const trial of matched) {
    const candidate = verifyAgainstRegistry(index, trial.candidateId, trial.nctId);
    if (!candidate) {
      dropped.push({
        trial,
        reason: 'not_in_registry_pool',
        detail: `Identifier ${trial.candidateId} was not among the ${index.size} candidates supplied.`,
      });
      continue;
    }

    const gates = evaluateCandidateGates(candidate, profile);
    if (gates.organVerdict !== 'patient_organ_unknown') organLockApplied = true;

    if (gates.drop) {
      dropped.push({ trial, ...gates.drop });
      continue;
    }

    const contraindication = evaluateContraindication(trial.rating, trial.rationale);
    if (contraindication.flagged) {
      dropped.push({
        trial,
        reason: 'contraindicated',
        detail: `Rationale contains "${contraindication.matchedTerm}".`,
      });
      continue;
    }

    kept.push({ trial, candidate, organVerdict: gates.organVerdict });
  }

  return { kept, dropped, organLockApplied, poolSize: index.size };
}
