/**
 * Self-check against a trial's published exclusion criteria.
 *
 * Exclusions are where trials actually turn people away, and until now a
 * patient met them as an undifferentiated block of registry text. This lets
 * someone walk the list and mark what they recognise.
 *
 * What it deliberately does NOT do is reach a verdict. Nothing here returns
 * "eligible" or "not eligible", and no caller should derive one: exclusion
 * lists are full of terms only a clinician can settle — performance status,
 * "adequate organ function", washout windows — and many exclusions have
 * exceptions the registry text never mentions. A false "you don't qualify"
 * would stop someone making a phone call they should have made, and unlike a
 * merely irrelevant result, nobody would ever find out it happened. So the
 * output is a count and a list of things to raise, phrased as questions.
 *
 * `applies` and `unsure` are treated the same way on purpose — both are worth
 * asking about, and the difference between them is not one this tool is in a
 * position to weigh.
 */

import { parseCriteria } from './criteria';

export type ExclusionAnswer = 'applies' | 'does_not_apply' | 'unsure';

/** Answers by item index. Absent means unanswered. */
export type ExclusionAnswers = Record<number, ExclusionAnswer>;

export interface ExclusionSummary {
  total: number;
  answered: number;
  applies: number;
  unsure: number;
  doesNotApply: number;
  /** Items worth raising with a clinician: `applies` plus `unsure`. */
  flagged: number;
  /** Every item answered, none of them flagged. Still not an eligibility claim. */
  allCleared: boolean;
}

/**
 * The trial's exclusion items, or none.
 *
 * Only items under an explicit "Exclusion Criteria" heading are returned.
 * `parseCriteria` also reports unlabelled items for registry text that does
 * not follow the usual shape, and those are skipped here rather than guessed
 * at — presenting an inclusion criterion as something that rules you out
 * would invert its meaning entirely.
 */
export function exclusionItems(rawCriteria: string): string[] {
  return parseCriteria(rawCriteria)
    .filter((section) => section.kind === 'exclusion')
    .flatMap((section) => section.items);
}

export function summarizeExclusions(
  items: string[],
  answers: ExclusionAnswers,
): ExclusionSummary {
  let applies = 0;
  let unsure = 0;
  let doesNotApply = 0;

  items.forEach((_, index) => {
    const answer = answers[index];
    if (answer === 'applies') applies += 1;
    else if (answer === 'unsure') unsure += 1;
    else if (answer === 'does_not_apply') doesNotApply += 1;
  });

  const answered = applies + unsure + doesNotApply;
  const flagged = applies + unsure;

  return {
    total: items.length,
    answered,
    applies,
    unsure,
    doesNotApply,
    flagged,
    allCleared: items.length > 0 && answered === items.length && flagged === 0,
  };
}

export interface QuestionListLabels {
  heading: (trial: string) => string;
  preamble: string;
  appliesHeading: string;
  unsureHeading: string;
  source: string;
}

/**
 * The flagged items as text to take to an appointment. Items are reproduced
 * verbatim from the registry for the same reason the card shows them verbatim:
 * a paraphrase that drops a qualifier is worse than untidy wording.
 */
export function buildQuestionList(
  items: string[],
  answers: ExclusionAnswers,
  context: { trialTitle: string; trialId: string; studyUrl?: string },
  labels: QuestionListLabels,
): string {
  const pick = (want: ExclusionAnswer) =>
    items.filter((_, index) => answers[index] === want);

  const applies = pick('applies');
  const unsure = pick('unsure');
  if (applies.length === 0 && unsure.length === 0) return '';

  const lines: string[] = [
    labels.heading(`${context.trialTitle} (${context.trialId})`),
    '',
    labels.preamble,
  ];

  if (applies.length > 0) {
    lines.push('', labels.appliesHeading, ...applies.map((item) => `- ${item}`));
  }
  if (unsure.length > 0) {
    lines.push('', labels.unsureHeading, ...unsure.map((item) => `- ${item}`));
  }
  if (context.studyUrl) lines.push('', `${labels.source} ${context.studyUrl}`);

  return lines.join('\n');
}
