/**
 * Splits a registry eligibility-criteria block into readable sections.
 *
 * The text is shown to patients verbatim. It is deliberately not summarised,
 * shortened, or passed through the model first: this is the one place someone
 * may decide for themselves that a trial is not worth a phone call, and a
 * generated paraphrase that drops a qualifier would be a worse error than an
 * unformatted wall of text. Formatting only — no words are changed.
 *
 * ClinicalTrials.gov publishes these as free text, but in practice almost
 * always in the shape:
 *
 *   Inclusion Criteria:
 *
 *   * At least 18 years old...
 *   * ECOG performance status of 0 or 1
 *
 *   Exclusion Criteria:
 *
 *   * Untreated central nervous system metastases
 *
 * Trials that do not follow it fall back to a single unlabelled list, which is
 * still an improvement on one undifferentiated paragraph.
 */

export interface CriteriaSection {
  /** 'inclusion' | 'exclusion' | null when the source had no heading. */
  kind: 'inclusion' | 'exclusion' | null;
  items: string[];
}

/**
 * A section heading, as registries write them: "Exclusion Criteria: Subjects
 * who meet ...", "Major Exclusion Criteria:", "4.2 Exclusion Criteria",
 * "Exclusion Criteria for both cohorts:", "Exclusion:". Up to four capitalized
 * words or numbers may come first, which is what keeps "Patients meeting any exclusion
 * criteria ..." a criterion. 224 of 4,667 recruiting trials read as having no
 * exclusion section when this took only the bare heading, so every check of
 * that section passed them (2026-11-06).
 */
const HEADING =
  /^(?:[*•–—-]\s+|\d+(?:\.\d+)*\\?[.)]?\s+)?(?:(?:[Kk]ey\s+|[A-Z0-9][\w-]*\s+|\([A-Z]\w*\)\s+){0,4})(?:([Ii]nclusion|INCLUSION|[Ee]xclusion|EXCLUSION)\s+[Cc](?:riteria|RITERIA)\b|(Inclusion|Exclusion)(?=\s*:?\s*$))(.*)$/;

function readHeading(rawLine: string): { kind: 'inclusion' | 'exclusion'; rest: string } | null {
  const match = HEADING.exec(rawLine.replace(/(?:\\?\*){2}/g, '').trim());
  if (!match) return null;
  const kind = (match[1] ?? match[2] ?? '').toLowerCase() === 'inclusion' ? 'inclusion' : 'exclusion';
  const rest = (match[3] ?? '').trim();
  if (rest === '' || rest === ':') return { kind, rest: '' };
  if (rest.startsWith(':')) return { kind, rest: rest.slice(1).trim() };
  // "for both cohorts:", "(Breast Cancer Group)". Otherwise it is a sentence.
  return rest.endsWith(':') || /^\(.*\)$/.test(rest) ? { kind, rest: '' } : null;
}

/** Leading bullet glyphs registries use interchangeably. */
const BULLET = /^\s*(?:[*•–—-]|\d+[.)])\s+/;

export function parseCriteria(raw: string): CriteriaSection[] {
  const text = (raw ?? '').trim();
  if (text.length === 0) return [];

  const sections: CriteriaSection[] = [];
  let current: CriteriaSection = { kind: null, items: [] };
  let buffer = '';

  const flushItem = () => {
    const item = buffer.replace(/\s+/g, ' ').trim();
    if (item.length > 0) current.items.push(item);
    buffer = '';
  };
  const flushSection = () => {
    flushItem();
    if (current.items.length > 0) sections.push(current);
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    const heading = readHeading(line);
    if (heading) {
      flushSection();
      current = { kind: heading.kind, items: [] };
      buffer = heading.rest;
      continue;
    }

    if (line.length === 0) {
      flushItem();
      continue;
    }

    if (BULLET.test(line)) {
      // A new bullet ends the previous one; without this, wrapped lines and
      // genuine new items would merge into a single run-on entry.
      flushItem();
      buffer = line.replace(BULLET, '');
    } else {
      buffer = buffer.length > 0 ? `${buffer} ${line}` : line;
    }
  }

  flushSection();
  return sections;
}

/** True when there is anything worth rendering a disclosure control for. */
export function hasCriteria(raw: string): boolean {
  return parseCriteria(raw).some((section) => section.items.length > 0);
}
