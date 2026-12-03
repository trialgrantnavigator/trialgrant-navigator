/**
 * Health-finding gate (Muse test, 2026-11-06): NCT07094113 excludes HIV and
 * reached a patient living with HIV; NCT06324357 and NCT06251544 exclude a low
 * ejection fraction and reached a patient at 40%. The form collects neither,
 * so nothing could check them.
 *
 * Runs only on what a report plainly states (`extractHealthFindings`). Those
 * findings stay in the browser: they are not in the AI request, and this
 * gate's reason is left out of the beta record. A patient's report saying
 * nothing means this does nothing, not that they were checked.
 *
 * 1,780 of 4,667 recruiting trials name HIV in their exclusions, most of them
 * with a condition attached, so only a flat exclusion hides a trial. Blank
 * beats wrong: a viral-load or treatment carve-out, one cohort, or a line that
 * only mentions HIV (a drug interaction, a vaccine, neuropathy, a glossary)
 * keeps it. Trials with donors are left out, since the line can be about the
 * donor. Every kind of line this catches or leaves was read in that scan.
 */

import { parseCriteria } from '@/lib/criteria';
import type { HealthFindings, TrialCandidate } from '@/types';

const HIV = /\bHIV\b|human immunodeficiency/i;
const HIV_NOT_FLAT =
  /uncontrolled|not controlled|poorly controlled|unless|except|detectable|viral load|cd4|anti-?(?:retro)?viral|\bART\b|haart|untreated|\baids\b|opportunistic|well[- ]controlled|\bstable\b|\bmay\b|allowed|eligible|permitted|requir|\bmust\b|\bif\b|\bonly\b|provided|symptomatic|negative|replicat|at risk|risk of|neuropath|inhibitors?\b|diuretic|vaccin|kaposi|castleman|HIV[- ]associated|comorbid|activation|abnormalit|exposure|clinically significant|considerations|HIV:\s*Human/i;
const ACTIVE_HIV = /\bactive\s+(?:HIV|human immunodeficiency)/i;
const COHORT = /\b(?:cohorts?|arms?|parts?|for participants|for patients|receiving)\b/i;
const DONOR = /\bdonors?\b/i;

const EF_NAME = String.raw`(?:LVEF|EF\b|ejection fraction)`;
const BELOW = new RegExp(String.raw`${EF_NAME}[^.;\n]{0,40}?(?:\\?<|≤|˂|less than|below|lower than|under)\s*(\d{2})\s*%`, 'i');
const AT_LEAST = new RegExp(String.raw`${EF_NAME}[^.;\n]{0,40}?(?:≥|>=|\\?>|at least|greater than|more than|above)\s*(\d{2})\s*%`, 'i');

/** A limit for some patients, or one of two ways to qualify. Reading the 111
 *  catches with a condition nearby is what found these. */
const EF_NOT_FLAT =
  /\bif\b|\bunless\b|\bonly\b|anthracycline|doxorubicin|after day|years of age|years or older|shortening fraction|decreas|requiring treatment with/i;

export interface HealthExclusion {
  condition: 'hiv' | 'ejection_fraction';
  evidence: string;
}

export function evaluateHealthExclusion(candidate: TrialCandidate, findings: HealthFindings | undefined): HealthExclusion | null {
  if (!findings) return null;
  const sections = parseCriteria(candidate.eligibilityCriteria);
  const items = (kind: 'inclusion' | 'exclusion') => sections.filter((s) => s.kind === kind).flatMap((s) => s.items);

  if (findings.hiv && !DONOR.test(candidate.eligibilityCriteria)) {
    // Every line naming HIV has to be flat: NCT06412198's exception is the
    // bullet after its exclusion, and describes a well-controlled patient.
    const flat = (item: string) => !HIV_NOT_FLAT.test(item) && !ACTIVE_HIV.test(item) && !COHORT.test(item);
    const lines = sections.flatMap((section) => section.items).filter((item) => HIV.test(item));
    const line = items('exclusion').find((item) => HIV.test(item));
    if (line && lines.every(flat)) return { condition: 'hiv', evidence: line };
  }

  const ef = findings.ejectionFraction;
  if (ef !== null) {
    const limited = (pattern: RegExp, section: 'inclusion' | 'exclusion') =>
      items(section).find((item) => {
        const limit = Number(pattern.exec(item)?.[1]);
        return limit > ef && !COHORT.test(item) && !EF_NOT_FLAT.test(item);
      });
    const line = limited(BELOW, 'exclusion') ?? limited(AT_LEAST, 'inclusion');
    if (line) return { condition: 'ejection_fraction', evidence: line };
  }

  return null;
}
