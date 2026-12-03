/**
 * Client-side PII redaction. Design doc §4.
 *
 * Runs entirely in the browser; nothing here transmits anything. Order matters:
 * extraction reads the original text, the label pass redacts known fields, then
 * the heuristic pass sweeps the result for identifier shapes the labels missed.
 */

import type { RedactionResult } from '@/types';
import { extractDemographics } from './extract';
import { applyHeuristicScan } from './heuristics';
import { IDENTIFIER_LABELS, STRUCTURAL_LABELS, allKnownLabels, escapeRegExp } from './labels';

export * from './extract';
export * from './heuristics';
export * from './labels';

const REDACTED = '[REDACTED]';

/**
 * A value runs to end of line *or* to the next known label, whichever comes
 * first. End-of-line alone is wrong for the two-column headers real reports use:
 * `PATIENT NAME: Doe, Jane    FACILITY: Main Hospital` would lose the facility,
 * which is clinically relevant and not an identifier.
 */
function valuePattern(): string {
  const boundary = allKnownLabels().map(escapeRegExp).join('|');
  return `(?:(?!\\s{2,}(?:${boundary})\\s*[:#])[^\\n\\r])+`;
}

function countStructuralMarkers(text: string): number {
  return STRUCTURAL_LABELS.filter((label) =>
    new RegExp(`(?:^|\\n)\\s*${escapeRegExp(label)}\\s*:?`, 'i').test(text),
  ).length;
}

/**
 * A report counts as recognized if it carries at least two structural section
 * headers. One is too weak — an arbitrary document mentioning "diagnosis" would
 * pass and earn an unwarranted success banner.
 */
const MIN_STRUCTURAL_MARKERS = 2;

/**
 * A short, plain description ("My wife is 52. She has stage 4 breast
 * cancer...") is what the form asks for, not a report in an unknown layout
 * (Connor, 2026-10-29). Telling someone who typed two sentences "Report format
 * not recognized ... we cannot confirm that identifying details were removed"
 * read as if something had gone wrong. Anything longer or on more lines keeps
 * format_unrecognized, because that is what a pasted report in a layout we
 * don't know looks like, and there the strong warning is the point.
 *
 * Short is not enough on its own: a report copied out of a PDF as one line
 * ("PATIENT NAME: ... MRN: 88213345 ...") is short too, and its identifiers
 * are exactly the ones the label pass misses. So it stays a report if it has
 * any "Something:" label, an identifier word followed by a number ("MRN
 * 00482913", "DOB 4/11/1965"), or a report heading starting a line ("CLINICAL
 * HISTORY"). When unsure, the strong warning is the safer one. Checked over
 * the report library and beta profiles (2026-10-29): the lay descriptions
 * move to "description", every case with a name label, a record number or a
 * header keeps the warning.
 */
const MAX_DESCRIPTION_CHARS = 600;
const MAX_DESCRIPTION_LINES = 4;
const ANY_LABEL = /[A-Za-z][A-Za-z .]{0,30}:\s/;
const IDENTIFIER_THEN_NUMBER = new RegExp(
  `(?:^|[^a-z])(?:${IDENTIFIER_LABELS.flatMap((spec) => spec.synonyms).map(escapeRegExp).join('|')})\\s*[:#.]?\\s*\\d`,
  'i',
);
const HEADING_AT_LINE_START = new RegExp(`(?:^|\\n)\\s*(?:${STRUCTURAL_LABELS.map(escapeRegExp).join('|')})\\b`, 'i');

function isPlainDescription(text: string): boolean {
  const trimmed = text.trim();
  const lines = trimmed.split('\n').filter((line) => line.trim().length > 0);
  return (
    trimmed.length > 0 &&
    trimmed.length <= MAX_DESCRIPTION_CHARS &&
    lines.length <= MAX_DESCRIPTION_LINES &&
    !ANY_LABEL.test(trimmed) &&
    !IDENTIFIER_THEN_NUMBER.test(trimmed) &&
    !HEADING_AT_LINE_START.test(trimmed)
  );
}

export function scrubReport(rawText: string): RedactionResult {
  const extracted = extractDemographics(rawText);
  const value = valuePattern();

  let working = rawText;
  const redactedFields: string[] = [];

  for (const spec of IDENTIFIER_LABELS) {
    let fieldMatched = false;

    for (const synonym of [...spec.synonyms].sort((a, b) => b.length - a.length)) {
      const pattern = new RegExp(`((?:^|\\n|\\s{2,})${escapeRegExp(synonym)}\\s*[:#]\\s*)(${value})`, 'gi');

      working = working.replace(pattern, (_match, prefix: string) => {
        fieldMatched = true;
        if (spec.field === 'Date of Birth' && extracted.age !== null) {
          return `${prefix}[REDACTED — AGE: ${extracted.age}]`;
        }
        return `${prefix}${REDACTED}`;
      });
    }

    if (fieldMatched) redactedFields.push(spec.field);
  }

  const heuristic = applyHeuristicScan(working);
  const isRecognized = countStructuralMarkers(rawText) >= MIN_STRUCTURAL_MARKERS;

  // Format recognition takes precedence over what was caught. If the layout is
  // unfamiliar, the honest answer is "review this yourself" even when the
  // heuristic pass removed something — §4 rec 3. Reporting success here is the
  // false-safety signal that recommendation exists to prevent.
  const outcome = !isRecognized
    ? isPlainDescription(rawText) ? 'description' : 'format_unrecognized'
    : redactedFields.length > 0 || heuristic.matches.length > 0
      ? 'redacted'
      : 'recognized_nothing_found';

  return {
    outcome,
    scrubbedText: heuristic.text,
    redactedFields,
    heuristicMatches: heuristic.matches,
    // Only a short description says where the patient lives; the cities in a
    // report are the hospital's and the lab's (extractLocationMention).
    extracted: outcome === 'description' ? extracted : { ...extracted, locationMention: null },
  };
}
