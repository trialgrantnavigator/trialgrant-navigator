/**
 * Disease-stage / treatment-intent gate. Design doc §6 Layer 4, organ-lock companion.
 *
 * The organ lock confirms a trial and the patient share an organ; it says nothing
 * about whether the trial is even studying the right *stage* of that disease. A
 * trial for early-stage, potentially curable disease (resected, resectable, or
 * unresectable-but-non-progressing) is not a fit for a patient with Stage IV /
 * metastatic disease.
 *
 * Real case (NCT06890598): "Study of Olomorasib... in Participants With Resected
 * or Unresectable KRAS G12C-mutant NSCLC" -- its own inclusion criteria are
 * Stage II-IIIB only (post-resection, or unresectable-but-non-progressing Stage
 * III), no Stage IV/metastatic arm anywhere. It passed organ lock and biomarker
 * matching cleanly (a real, exact KRAS G12C match) and was added by the
 * deterministic biomarker safety net as "the strongest biomarker match" for a
 * Stage IV metastatic patient -- the safety net's own scoring has no concept of
 * stage/treatment-intent compatibility, only biomarker overlap.
 *
 * Deliberately narrow, like organLock and receptorStatus: only checks the one
 * direction confidently knowable from a structured field the app already
 * collects (`profile.cancerStage`) -- a patient stated as Stage IV against a
 * trial whose own inclusion criteria describe only earlier, resectable/
 * unresectable-non-progressing stages with no metastatic arm at all. Guessing
 * the reverse (excluding an early-stage trial for a patient whose stage isn't
 * Stage IV) is not attempted -- this app never asserts a stage the patient
 * didn't state, so there is nothing confident to check there.
 */

import type { TrialCandidate } from '@/types';
import { inclusionSection } from '../retrieval/lineOfTherapy';
import { parseCriteria } from '../criteria';

const PATIENT_METASTATIC = /^stage\s*iv\b/i;

/** "Resected", "resectable", or "unresectable" -- all three describe a
 *  curative-or-locoregional-intent population, distinct from metastatic
 *  disease, which this app's own extraction never labels either way. */
const TRIAL_RESECTABLE_LANGUAGE = /\b(?:resected|(?:un)?resectable)\b/i;

/** A trial mentioning Stage IV or metastatic disease as part of its own
 *  eligible population is not early-stage-only -- left compatible rather
 *  than guessed at, same reasoning as the multi-cohort carve-outs in
 *  receptorStatus.ts: excluding a trial that might fit is the wrong
 *  direction to guess in. */
const TRIAL_MENTIONS_METASTATIC_ELIGIBLE = /\bstage\s*iv\b|\bmetastatic\b/i;

/**
 * An exclusion line that is *about* Stage IV / metastatic disease itself:
 * "Stage IV cancer or metastatic breast cancer at any time" (NCT05232916,
 * GLSI-100, a vaccine after curative treatment, shown to a Stage IV beta
 * profile on 2026-10-09: its inclusion never says "resected", so the check
 * below missed it). The line must open with it (after bullets, numbering
 * and "evidence/presence/history of"), so "Known untreated brain
 * metastases" never matches, and any line naming the brain, CNS or other
 * single site is left alone: those exclude a complication of metastatic
 * disease, not metastatic patients, and such trials are often for exactly
 * them.
 *
 * It may also open with who it is about or how it is known ("Patient with
 * distant metastases", NCT07214532; "Definitive clinical or radiologic
 * evidence of distant metastases", NCT06953882; both reached Stage IV beta
 * profiles in the Muse test, 2026-11-06). Run over 4,667 recruiting trials,
 * that added 48 catches, every one read: 45 right, and the 3 wrong ones are
 * why SETS_CONDITION, TITLE_ABOUT_METASTASES and "without" exist.
 */
const EXCLUDES_METASTATIC =
  /^[\s*•\-–\d.)(]*(?:(?:patients?|participants?|subjects?|women|men|people)\s+(?:with|who have|having)\s+)?(?:(?:any|known|prior|current|definitive|clinical|radiographic|radiologic(?:al)?)\s+(?:(?:or|and|and\/or)\s+\w+\s+)?)*(?:(?:evidence|presence|history|diagnosis)\s+of\s+)?(?:stage\s*iv\b|metastatic\s+(?:disease|cancer|breast cancer|[a-z]+\s+cancer)\b|distant\s+metasta)/i;
const SINGLE_SITE = /\b(?:brain|cns|central nervous|leptomening|spinal|bone[- ]only|liver|hepatic|untreated|symptomatic|active)\b/i;
/** A line narrowing *which* metastatic patients are excluded keeps the rest
 *  eligible: "Metastatic disease deemed R0 resectable" (NCT04689347) and
 *  "Metastatic disease defined as >= 3 lesions" (NCT05209243) are trials
 *  *for* metastatic patients. Found running this rule over 1,000 real
 *  recruiting trials (2026-10-09); the other 20 it caught were early-stage,
 *  neoadjuvant or adjuvant trials, correctly. */
const SUBSET_ONLY = /\b(?:deemed|defined as|resectable|oligo|polymetasta|amenable|eligible for|candidate for|at least|more than|greater than|fewer than|without)\b|[≥>]\s*\d|\d+\s*(?:or more\s+)?(?:lesions|sites|metastases)/i;
/** "Patients with metastatic disease must have measurable lesions" sets a
 *  condition on metastatic patients, it doesn't exclude them. */
const SETS_CONDITION = /\b(?:must|may|if|unless|eligible|allowed|permitted)\b/i;
/** "Resectable Liver Metastases" (NCT05797077): a trial about metastases
 *  means "distant metastases" as somewhere other than those. */
const TITLE_ABOUT_METASTASES = /\bmetasta/i;

function exclusionRulesOutMetastatic(candidate: TrialCandidate): boolean {
  if (TITLE_ABOUT_METASTASES.test(candidate.title)) return false;
  return parseCriteria(candidate.eligibilityCriteria)
    .filter((section) => section.kind === 'exclusion')
    .some((section) =>
      section.items.some(
        (line) =>
          EXCLUDES_METASTATIC.test(line) &&
          !SINGLE_SITE.test(line) &&
          !SUBSET_ONLY.test(line) &&
          !SETS_CONDITION.test(line),
      ),
    );
}

export type StageCompatibilityVerdict = 'compatible' | 'mismatch';

export function evaluateStageCompatibility(
  candidate: TrialCandidate,
  patientCancerStage: string,
): StageCompatibilityVerdict {
  if (!PATIENT_METASTATIC.test(patientCancerStage)) return 'compatible';

  if (candidate.eligibilityCriteria.trim().length > 0 && exclusionRulesOutMetastatic(candidate)) {
    return 'mismatch';
  }

  const inclusion =
    candidate.eligibilityCriteria.trim().length > 0
      ? inclusionSection(candidate.eligibilityCriteria)
      : `${candidate.title} ${candidate.conditions.join(' ')}`;

  if (!TRIAL_RESECTABLE_LANGUAGE.test(inclusion)) return 'compatible';
  if (TRIAL_MENTIONS_METASTATIC_ELIGIBLE.test(inclusion)) return 'compatible';

  return 'mismatch';
}
