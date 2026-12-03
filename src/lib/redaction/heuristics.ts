/**
 * Shape-based fallback scan. Design doc §4 rec 2.
 *
 * Label-anchored matching alone fails silently: an unrecognized label format
 * means the identifier is simply left in place with no signal that anything was
 * missed. These patterns match on the *shape* of an identifier rather than the
 * label in front of it, so an unfamiliar layout still loses its obvious
 * identifiers.
 *
 * Patterns are deliberately specific. A loose pattern that also swallows lab
 * values or variant notation would corrupt the clinical content the matcher
 * depends on, which is a worse failure than a missed identifier — the missed
 * identifier is at least surfaced to the user for manual review.
 */

export interface HeuristicSpec {
  name: string;
  pattern: RegExp;
}

export const HEURISTIC_PATTERNS: HeuristicSpec[] = [
  {
    name: 'Email address',
    pattern: /[\w.+-]+@[\w-]+\.[\w.]{2,}/g,
  },
  {
    name: 'Clinician name',
    // Title followed by capitalised name parts. Requires whitespace after the
    // title so molecular abbreviations (MSS, MSI) cannot match. Name parts allow
    // a bare initial ("Dr. H. Ferreira"), which is common in signature blocks
    // and is exactly where a label-anchored pass finds no label to anchor to.
    pattern: /\b(?:Dr|Prof|Mr|Mrs|Ms|Miss)\.?\s+[A-Z][A-Za-z'’-]*\.?(?:\s+[A-Z][A-Za-z'’.-]*)*/g,
  },
  {
    name: 'National health identifier',
    // NHS (3-3-4) and US SSN (3-2-4) groupings.
    pattern: /\b(?:\d{3}[\s-]\d{3}[\s-]\d{4}|\d{3}-\d{2}-\d{4})\b/g,
  },
  {
    name: 'Medicare number',
    pattern: /\b\d{4}[\s-]\d{5}[\s-]\d\b/g,
  },
  {
    name: 'PPS number',
    pattern: /\b\d{7}[A-Za-z]{1,2}\b/g,
  },
  {
    name: 'Telephone number',
    pattern:
      /(?:\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4})|(?:\(\d{2,4}\)\s?\d{3,4}[\s-]?\d{3,4})|(?:\b\d{3}-\d{3}-\d{4}\b)|(?:\b0\d{1,3}\s\d{3,4}\s\d{3,4}\b)/g,
  },
];

export interface HeuristicScanResult {
  text: string;
  matches: string[];
}

/**
 * Runs after the label pass, over the already-redacted text, so it cannot
 * re-match content the label pass removed.
 */
export function applyHeuristicScan(text: string): HeuristicScanResult {
  let working = text;
  const matches: string[] = [];

  for (const { name, pattern } of HEURISTIC_PATTERNS) {
    const scanner = new RegExp(pattern.source, pattern.flags);
    if (!scanner.test(working)) continue;
    matches.push(name);
    working = working.replace(new RegExp(pattern.source, pattern.flags), '[REDACTED]');
  }

  return { text: working, matches: [...new Set(matches)] };
}
