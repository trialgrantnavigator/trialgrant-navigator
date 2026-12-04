/**
 * Breast hormone-receptor-status gate. Design doc §6 Layer 4, organ-lock companion.
 *
 * The organ lock confirms a trial and the patient share an organ; it says nothing
 * about receptor subtype within that organ. A real trial (NCT06312176) required
 * "centrally-confirmed hormone receptor positive (HR+)/HER2- breast cancer" and
 * passed organ lock cleanly against a triple-negative patient — both are "breast" —
 * then passed the contraindication gate too, because that gate only reads the
 * model's own rationale for red-flag words, and the model's rationale hedged
 * ("relevance depends on confirmed hormone receptor status") instead of flagging
 * it outright. Verified live: the trial's own inclusion criteria state HR+/HER2-
 * as a requirement, which a triple-negative diagnosis cannot satisfy.
 *
 * Deliberately narrow, like organLock: only the one contradiction extract.ts can
 * currently state with confidence — "triple-negative" — is checked here. Guessing
 * at a receptor status the patient's own text never stated would be exactly the
 * "confidently wrong" failure this project avoids (see extract.ts's own header).
 */

import type { TrialCandidate } from '@/types';

const PATIENT_TRIPLE_NEGATIVE = /triple[- ]negative/i;
const TRIAL_TNBC = /triple[- ]negative|\bTNBC\b/i;
/** A trial naming an HR-negative group is open to a triple-negative patient
 *  even if it also names an HR-positive one: NCT05950945, "Hormone
 *  Receptor-negative and Hormone Receptor-positive HER2-low or HER2 IHC 0"
 *  (2026-12-03). Read from the title only (see below). */
const TRIAL_NAMES_HR_NEGATIVE = /\b(?:hormone[\s-]+receptors?|HR)[\s-]*(?:negative|neg\b)/i;

const TRIAL_REQUIRES_HR_POSITIVE = [
  /\bHR\s*\+\s*\/\s*HER2\s*-/i,
  /\bhormone receptor[- ]positive\b/i,
  /\bHR-positive\b/i,
  /\bER-positive\b/i,
  /\bestrogen receptor[- ]positive\b/i,
];

/** Any HR-positive or HR-low group named in a trial ("HR Low-Positive",
 *  "ER-low", "HR+", "hormone receptor"), which keeps a TNBC trial open to
 *  an HR-positive patient. */
const TRIAL_NAMES_HR_GROUP =
  /\bHR\s*(?:\+|[- ]?(?:low|positive|pos\b))|\bER[\s-]?(?:low|\+|positive)|\bhormone[\s-]+(?:receptor|resistant|refractory|sensitive|therapy)|\bendocrine\b|\bluminal\b|\bHER2[\s-]*low\b|\blow\s+(?:to\s+intermediate\s+)?HER2\b/i;
/** A title that, besides its TNBC wording, still names breast cancer in
 *  general ("...Advanced Breast Cancer and Triple Negative Breast Cancer",
 *  "CMF for People With Breast Cancer") is not TNBC-only. A "breast
 *  cancer" counts as general only when the words just before it name no
 *  subtype ("Triple-negative or HER2-positive Breast Cancer" names two). */
const BREAST_CANCER_WORDS = /\bbreast\s+(?:cancers?|carcinomas?|neoplasms?|tumou?rs?)\b/gi;
const SUBTYPE_BEFORE = /(?:negative|positive|\btnbc|her-?2|hr\s*\+|er\s*\+|low)['’)\s]*$/i;

function titleNamesGeneralBreastCancer(title: string): boolean {
  for (const match of title.matchAll(BREAST_CANCER_WORDS)) {
    if (!SUBTYPE_BEFORE.test(title.slice(0, match.index).slice(-30))) return true;
  }
  return false;
}

export type ReceptorStatusVerdict = 'compatible' | 'mismatch';

/**
 * `trialText` should include everything a reader would check — title and
 * conditions at minimum. Multi-cohort trials that also name a TNBC arm are
 * left as `compatible`: a regex over prose cannot tell "HR+ arm and a
 * separate TNBC arm" from "HR+ only", and excluding a trial that might fit
 * is the wrong direction to guess in.
 */
export function evaluateReceptorStatus(
  candidate: TrialCandidate,
  patientCancerType: string,
  /** Extracted status counts too (extract.ts adds "triple-negative" when ER,
   *  PR and HER2 are all negative), not only the cancer type's wording. */
  patientBiomarkers: string[] = [],
): ReceptorStatusVerdict {
  const tripleNegative =
    PATIENT_TRIPLE_NEGATIVE.test(patientCancerType) || patientBiomarkers.some((m) => PATIENT_TRIPLE_NEGATIVE.test(m));

  // The reverse (2026-10-12): a patient stated ER/PR/HR-positive against a
  // trial whose title and conditions are only for triple-negative disease
  // (ROSETTA Breast-01 reached an ER+/HER2- beta profile). Left compatible
  // when the trial also names any HR-positive or HR-low group, as with the
  // TNBC carve-out below. ER-low / HR-low (1-10%) is deliberately not
  // HR-positive here: many triple-negative trials accept it (extract.ts).
  const hormoneReceptorPositive = !tripleNegative && patientBiomarkers.some((m) => /^(?:ER|PR|HR)-positive$/i.test(m.trim()));
  if (hormoneReceptorPositive) {
    const trialText = [candidate.title, candidate.conditions.join(' ')].join(' \n ');
    if (!TRIAL_TNBC.test(trialText)) return 'compatible';
    if (TRIAL_REQUIRES_HR_POSITIVE.some((pattern) => pattern.test(trialText)) || TRIAL_NAMES_HR_GROUP.test(trialText)) return 'compatible';
    if (titleNamesGeneralBreastCancer(candidate.title)) return 'compatible';
    // "Triple-negative or HER2-positive": open to an HR+ patient who is
    // HER2-positive, not to one stated HER2-negative.
    const patientHer2Positive = patientBiomarkers.some((m) => /^(?:HER2|ERBB2)\b/i.test(m.trim()) && !/(?:negative|low)$/i.test(m.trim()));
    if (TRIAL_HER2_POSITIVE_MENTION.test(trialText) && patientHer2Positive) return 'compatible';
    return 'mismatch';
  }

  if (!tripleNegative) return 'compatible';

  const trialText = [candidate.title, candidate.conditions.join(' ')].join(' \n ');
  if (!TRIAL_REQUIRES_HR_POSITIVE.some((pattern) => pattern.test(trialText))) return 'compatible';
  // HR-negative only from the title: sponsors tag HR-positive trials with
  // "Hormone Receptor Negative Breast Carcinoma" among their conditions
  // (NCT05501704, NCT06805812).
  if (TRIAL_TNBC.test(trialText) || TRIAL_NAMES_HR_NEGATIVE.test(candidate.title)) return 'compatible';

  return 'mismatch';
}

/**
 * A bare trailing hyphen not followed by a word character is the standard
 * oncology shorthand for "-negative" ("ER+/HER2-"), same convention
 * receptorStatus's own TRIAL_REQUIRES_HR_POSITIVE list already relies on --
 * not a compound-word joiner like "HER2-targeted", which this correctly
 * does not match.
 *
 * "HER2-low" and "HER2 IHC 0/1+" are a third, real real category, not a
 * synonym for "negative" -- found the same day, in a genuinely different
 * trial (NCT05950945) than the one that found the first two patterns: its
 * title says "HER2-low or HER2 IHC 0", and its own inclusion criteria
 * separately exclude anyone "previously HER2-positive (IHC 3+ or IHC
 * 2+/ISH+)". Modern HER2-targeted therapy (trastuzumab deruxtecan) is
 * specifically studied in this HER2-low population precisely *because* it
 * is distinct from classic HER2-positive disease, so a HER2-positive
 * patient does not fit a HER2-low-specific trial any more than a HER2-
 * negative one -- this needed its own pattern, not a broader "negative"
 * one, since "low" doesn't generalize the way "negative"/"wild-type" do.
 */
const TRIAL_REQUIRES_HER2_NEGATIVE = [
  /\bHER2[\s-]?(?:negative|neg\b)/i,
  /\bHER2-(?!\w)/i,
  /\bHER2[\s-]?low\b/i,
  /\bHER2\s+IHC\s*0\b/i,
];
const TRIAL_HER2_POSITIVE_MENTION = /\bHER2[\s-]?(?:positive|pos\b|\+)/i;

/**
 * Symmetric to `evaluateReceptorStatus`, found the same day by the same
 * mechanism: a real trial (NCT05512364) requires "HER2-negative ... per
 * ASCO guidelines" in its own inclusion criteria and was handed to a
 * HER2-positive patient as a "Biomarker match" -- fixed at the matching
 * layer too (see relevance.ts's `positivelyMentions`), but this is the
 * gate-level backstop, same reasoning as the rest of this file: a bug in
 * scoring/badging should not be the only thing standing between a patient
 * and a trial that requires the opposite biomarker status they have.
 *
 * Only checks the one direction extract.ts can state with confidence: a
 * positive gene finding is the only thing ever placed in a patient's
 * biomarkers array (see extract.ts's own header), so `HER2` present there
 * means confirmed HER2-positive, never "tested, unclear" or "negative" --
 * there is no symmetric "confirmed HER2-negative" signal to check the other
 * direction against.
 */
export function evaluateHer2Status(
  candidate: TrialCandidate,
  patientBiomarkers: string[],
): ReceptorStatusVerdict {
  // "HER2-negative" and "HER2-low" also start with HER2: without the second
  // test, either would hide every HER2-negative (and HER2-low) trial.
  const patientIsHer2Positive = patientBiomarkers.some(
    (marker) => /^(?:HER2|ERBB2)\b/i.test(marker.trim()) && !/(?:negative|low)$/i.test(marker.trim()),
  );
  if (!patientIsHer2Positive) return 'compatible';

  const trialText = [candidate.title, candidate.conditions.join(' ')].join(' \n ');
  if (!TRIAL_REQUIRES_HER2_NEGATIVE.some((pattern) => pattern.test(trialText))) return 'compatible';
  // A multi-cohort trial naming both a HER2+ and a HER2- arm is left
  // compatible -- excluding a trial that might fit is the wrong direction
  // to guess in, same as the TNBC carve-out above.
  if (TRIAL_HER2_POSITIVE_MENTION.test(trialText)) return 'compatible';

  return 'mismatch';
}
