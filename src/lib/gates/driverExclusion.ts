/**
 * Driver-exclusion gate (2026-11-01): a trial whose eligibility criteria
 * shut out the patient's own driver alteration is not for them. Found on
 * the beta: NCT06627647 (rilvegostomig or pembrolizumab plus chemotherapy,
 * first-line non-squamous NSCLC), whose inclusion criteria require
 * "Absence of sensitizing EGFR mutations ... and ALK and ROS1
 * rearrangements", reached the "Lung, ALK" profiles (Megan 2026-10-14,
 * Connor 2026-10-25). The gene-status gate reads only titles and
 * conditions, and this trial names no gene there.
 *
 * Reads the eligibility text, criterion by criterion:
 *  - an inclusion criterion requiring the gene's absence ("Absence of ...
 *    ALK", "No known EGFR mutation", "EGFR wild-type", "negative for ALK");
 *  - an exclusion criterion naming the gene as present ("Known ALK
 *    rearrangement", "Tumors harboring EGFR mutations");
 *  - for lung cancer only, the generic form ("no actionable driver for which
 *    targeted 1L therapy is available") when the patient's driver has an
 *    approved first-line targeted therapy. "Any *other* actionable driver"
 *    counts only beside a criterion that names the drivers it is other than:
 *    in an EGFR C797S trial (NCT06955988) "any other known driver gene
 *    alterations" means other than EGFR, which it never names.
 *
 * Blank beats wrong: the trial stays whenever the wording leaves room.
 *  - Any criterion naming the gene with an exception, a cohort, treatment
 *    history or a permission ("unless", "eligible if", "who progressed on",
 *    "Cohort B", "no limitations for RAS mutations") keeps it, wherever it
 *    sits, as does a condition on another gene ("mutated NPM1 without
 *    FLT3-ITD").
 *  - The gene named positively in the inclusion criteria, title or
 *    conditions (a dedicated cohort) keeps it.
 *  - A criterion about another variant of the gene ("KRAS G12C" or "other
 *    KRAS mutations" for a G12D patient, "non-V600", "sensitizing EGFR" for
 *    an exon 20 insertion, "MET amplification" for exon 14 skipping), about
 *    testing ("EGFR and ALK status must be known"), or about another cancer
 *    ("NSCLC with EGFR" in a basket, for a colorectal patient) does not
 *    apply.
 *  - Criteria split into several inclusion sections (one per part or
 *    cohort) are not read at all.
 * HER2 counts only for a HER2 *mutation*; HER2-positive disease has its own
 * gate. Genes whose "positive" result is ambiguous (TP53, PTEN, MGMT, VHL,
 * the mismatch-repair genes) are not read.
 */

import { organsIn } from '@/lib/gates/organProfiles';
import { inclusionSection } from '@/lib/retrieval/lineOfTherapy';
import { positivelyMentions } from '@/lib/retrieval/relevance';
import type { TrialCandidate } from '@/types';

/** Gene -> the other names criteria use for it ("RAS wild-type" covers KRAS). */
const DRIVER_TERMS: Record<string, string[]> = {
  ALK: [], ROS1: ['ROS-1'], RET: [], MET: [], EGFR: [], BRAF: [],
  KRAS: ['RAS'], NRAS: ['RAS'], HRAS: ['RAS'],
  NTRK1: ['NTRK'], NTRK2: ['NTRK'], NTRK3: ['NTRK'],
  PIK3CA: [], ESR1: [], FGFR2: ['FGFR'], FGFR3: ['FGFR'],
  IDH1: ['IDH'], IDH2: ['IDH'], FLT3: [], NPM1: [],
  BRCA1: ['BRCA', 'BRCA1/2'], BRCA2: ['BRCA'], PALB2: [],
  HER2: ['ERBB2', 'HER-2'], ERBB2: ['HER2', 'HER-2'],
};
const ALL_TERMS = [...new Set(Object.entries(DRIVER_TERMS).flat(2))].sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** Case-sensitive: "MET" and "RET" are also English words. */
const ANY_DRIVER = new RegExp(`(?<!\\w)(?:${ALL_TERMS.map(escape).join('|')})(?!\\w)`, 'g');
/** "KRASG12D", "BRAFV600E": the variant written onto the gene. */
const GLUED_VARIANT = /\b(KRAS|NRAS|HRAS|BRAF|EGFR|IDH[12]|PIK3CA|ERBB2|HER2|FLT3)([A-Z]\d{2,4}[A-Z]?)\b/g;

/**
 * Lung drivers with an approved targeted therapy: first line, for "for
 * which first-line targeted therapy is approved" wording and the generic
 * form; any line, for "for which an approved targeted therapy exists".
 */
const LUNG_FIRST_LINE = /^(?:ALK|ROS1|RET|NTRK[123])$|^EGFR:(?:EX19DEL|L858R|EX20INS|G719\w|L861Q|S768I)$|^BRAF:V600E$|^MET:EX14/;
const LUNG_APPROVED = /^KRAS:G12C$|^(?:HER2|ERBB2):/;
const FIRST_LINE_WORDING = /\b(?:first[- ]line|1L|front[- ]line|frontline)\b/i;
const APPROVED_WORDING = /\b(?:for which|approved|available|standard[- ]of[- ]care|SoC|indicated|guideline)\b/i;
const CLASSIC_EGFR = /^(?:EX19DEL|L858R|G719\w|L861Q|S768I)$/;

/** Variant tokens, normalized: G12C, V600E, V600, EX19DEL, EX20INS, EX14SKIP, ITD. */
function variantTokens(text: string): { tokens: string[]; negated: string[] } {
  const tokens: string[] = [];
  const negated: string[] = [];
  const add = (token: string, index: number) =>
    (/non[- ]?$/i.test(text.slice(Math.max(0, index - 4), index)) ? negated : tokens).push(token);
  for (const m of text.matchAll(/\b(?:exon|ex)\s*(\d{1,2})\s*(del\w*|ins\w*|skip\w*|[A-Z]\d{2,4}[A-Z]?\b)?/gi)) {
    const kind = m[2] ?? '';
    // "exon 21 L858R" names the point mutation; the exon is only where it is.
    if (/^[A-Z]\d/.test(kind)) continue;
    add(`EX${m[1]}${/^skip/i.test(kind) ? 'SKIP' : kind.slice(0, 3).toUpperCase()}`, m.index);
  }
  for (const m of text.matchAll(/\b(?:del|ins)\s*(19|20)\b|\b(19|20)\s*del\b/gi)) {
    add(`EX${m[1] ?? m[2]}${/ins/i.test(m[0]) ? 'INS' : 'DEL'}`, m.index);
  }
  for (const m of text.matchAll(/\b[A-Z]\d{2,4}(?:[A-Z]|X)?\b/g)) add(m[0], m.index);
  for (const m of text.matchAll(/\b(?:ITD|TKD)\b/g)) add(m[0], m.index);
  return { tokens, negated };
}

function variantMatches(patient: string, criterion: string): boolean {
  if (patient === criterion) return true;
  // "V600" covers V600E, "exon 19" covers an exon 19 deletion, "G719X" G719S.
  if (/\d$/.test(criterion) && patient.startsWith(criterion)) return true;
  if (criterion.endsWith('X') && patient.slice(0, -1) === criterion.slice(0, -1)) return true;
  return false;
}

type Kind = 'fusion' | 'amplification' | 'mutation' | null;
function patientKind(marker: string): Kind {
  if (/fusion|rearrange|translocation/i.test(marker)) return 'fusion';
  if (/amplif|overexpress|copy number/i.test(marker)) return 'amplification';
  if (/mutat|mutant|variant|exon|deletion|insertion|skipping|ITD|TKD|\b[A-Z]\d{2,4}[A-Z]?\b/.test(marker)) return 'mutation';
  return null;
}

interface PatientDriver {
  gene: string;
  terms: string[];
  variants: string[];
  kind: Kind;
  firstLineLung: boolean;
  approvedLung: boolean;
}

function patientDrivers(biomarkers: string[]): PatientDriver[] {
  const drivers: PatientDriver[] = [];
  for (const raw of biomarkers) {
    const marker = raw.trim().replace(GLUED_VARIANT, '$1 $2');
    if (/(?:negative|wild[- ]?type|low|loss)$/i.test(marker)) continue;
    const gene = Object.keys(DRIVER_TERMS).find((g) => new RegExp(`^${g}\\b`, 'i').test(marker));
    if (!gene) continue;
    const kind = patientKind(marker);
    // HER2-positive disease (a receptor result) has its own gate.
    if ((gene === 'HER2' || gene === 'ERBB2') && kind !== 'mutation') continue;
    const variants = variantTokens(marker.slice(gene.length)).tokens;
    const keys = [gene, ...variants.map((v) => `${gene}:${v}`)];
    const firstLineLung = keys.some((k) => LUNG_FIRST_LINE.test(k));
    drivers.push({
      gene,
      terms: [gene, ...DRIVER_TERMS[gene]!],
      variants,
      kind,
      firstLineLung,
      approvedLung: firstLineLung || keys.some((k) => LUNG_APPROVED.test(k)),
    });
  }
  return drivers;
}

/** One criterion: its own text, plus its parent and child bullets as context. */
interface Criterion {
  text: string;
  context: string;
  include: boolean;
}

function criteria(section: string, include: boolean): Criterion[] {
  const lines = section
    .split('\n')
    .map((line) => ({ indent: /^\s*/.exec(line)![0].length, text: line.trim().replace(/^(?:[*•·-]|\d+\\?[.)])\s*/, '') }))
    .filter((line) => line.text.length > 0);
  return lines.map((line, i) => {
    const context = [line.text];
    let indent = line.indent;
    for (let j = i - 1; j >= 0 && indent > 0; j--) {
      if (lines[j]!.indent < indent) {
        context.unshift(lines[j]!.text);
        indent = lines[j]!.indent;
      }
    }
    for (let j = i + 1; j < lines.length && lines[j]!.indent > line.indent; j++) context.push(lines[j]!.text);
    return { text: line.text, context: context.join(' \n '), include };
  });
}

/** Sentences of one criterion ("e.g." and "i.e." do not end one). */
function sentences(text: string): string[] {
  return text
    .replace(/\b(e\.g|i\.e|vs|approx|incl|etc)\./gi, '$1․')
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .map((s) => s.replace(/․/g, '.'));
}

/**
 * Exceptions, cohorts, treatment history and permissions: any of these in
 * the criterion and it is not a plain "this driver is out".
 */
const EXCEPTION = new RegExp(
  [
    String.raw`\bunless\b`, String.raw`\bexcept`, String.raw`\bother than\b`,
    String.raw`\bhowever\b`, String.raw`\bbut (?!not limited)`, String.raw`\bmay\b`, String.raw`\beligible\b`,
    String.raw`\ballowed\b`, String.raw`\bpermitted\b`, String.raw`\bacceptable\b`,
    String.raw`\bcan (?:be )?(?:enrolled|included|participate)`, String.raw`\bprovided\b`, String.raw`\bif\b`,
    String.raw`\bprogress\w*`, String.raw`\bpreviously\b`, String.raw`\bprior\b`, String.raw`\breceiv\w*`,
    String.raw`\btreated\b`, String.raw`\bpretreated\b`, String.raw`\buntreated\b`, String.raw`\bna[iï]ve\b`,
    String.raw`\bafter\b`, String.raw`\bfollowing\b`, String.raw`\bresist\w*`, String.raw`\brefractory\b`,
    String.raw`\bfail\w*`, String.raw`\bintoleran\w*`, String.raw`\bcohorts?\b`, String.raw`\barms?\b`,
    String.raw`\bonly\b`, String.raw`\bunknown\b`, String.raw`\buntested\b`, String.raw`\bnot (?:been )?tested\b`,
    String.raw`\bno (?:limitations?|restrictions?)\b`, String.raw`\bregardless\b`, String.raw`\birrespective\b`,
    String.raw`\bany\s+(?:[\w-]+\s+)?status\b`, String.raw`\bdiscuss\w*`,
  ].join('|'),
  'i',
);
/** "Part B", "Group 2" (case matters: "part of" is not one). */
const SUBGROUP = /\b(?:[Pp]arts?|[Gg]roups?|[Ss]tratum|[Mm]odule)\s+(?:[A-Z]|\d{1,2}|I{1,3}|IV)\b/;
const hasException = (context: string) => EXCEPTION.test(context) || SUBGROUP.test(context);

const STATUS_WORD = /^(?:[\s(-]*)(?:mutations?|mutated|mutant|rearrange\w*|fusions?|fused|translocations?|alterations?|altered|aberrations?|positive|positivity|\+|amplif\w*|overexpress\w*|variants?|insertions?|deletions?|skipping|activating|sensiti[sz]ing|sensitive|driver|gene|genomic|status|wild[- ]?type|negative|wt\b|exon|[A-Z]\d{2,4}|ITD|TKD|codon)/i;
const DRUG_WORD = /^(?:[\s(-]*)(?:(?:mutation|mutant|mutated|fusion)[\s-]+(?:selective[\s-]+|specific[\s-]+)?)?(?:inhibitors?|TKIs?|tyrosine kinase inhibitors?|targeted|targeting|directed|antibod\w*|blockers?|degraders?|therapy|therapies|agents?|drugs?|treatment|ADCs?|bispecific)/i;
const STATUS_BEFORE = /\b(?:mutated|mutant|positive|activating|sensiti[sz]ing|harbou?r\w*|altered|rearranged|known|documented|presence of|actionable|driver|oncogenic|confirmed|carry\w*|with|has|have|having)\s+(?:[\w-]+\s+){0,2}$/i;
const LIST_GLUE = /^(?:\s*(?:,|\/|or|and|and\/or|&)\s*)+$/i;
const NEGATION_LEAD = /\b(?:absence of|absent|no|not(?! limited)|without|negative (?:[\w-]+ ){0,3}?for|lack of|lacking|free of|wild[- ]?type for)\b/gi;
const POSITIVE_PIVOT = /\b(?:who|whose|that (?:are|have)|must have|with|harbou?r\w*|carry\w*|having|has|have)\b/i;
const POSITIVE_RESULT_WORD = /positiv|mutat|mutant|fusion|rearrange|alteration|altered|amplif|translocation|insertion|deletion|skipping|\b[A-Z]\d{2,4}/i;
/** "EGFR/ALK status must be known", "tissue for ALK testing": about the test, not the result. */
const ABOUT_TESTING = /\b(?:test(?:s|ing|ed)?|status|results?|assay)\b/i;
/** "other KRAS mutations", "any other documented co-existing common RAS mutation". */
const OTHER_BEFORE = /\b(?:other|another|additional|concomitant|co-?existing|second|non)\b(?:[\s-]+[\w-]+){0,3}?[\s-]*$/i;
const CO_MUTATION = new RegExp(`^[^;,]{0,40}?\\bwithout\\s+(?:[\\w-]+\\s+){0,2}?(?:${ALL_TERMS.map(escape).join('|')})(?!\\w)`);
const CONDITION_BEFORE = new RegExp(`(?:${ALL_TERMS.map(escape).join('|')})[\\s-]*(?:mutant|mutated|positive)\\b[^;]{0,40}\\b(?:who (?:have|has)|with)\\b`);
const GENERIC_DRIVER =
  /\b(?:actionable|targetable|druggable|oncogenic|driver)\b(?:\s+[\w-]+){0,3}?\s+(?:alterations?|mutations?|oncogenes?|drivers?|aberrations?|variants?|fusions?|rearrangements?)\b|\bdriver (?:genes?|mutations?|alterations?|oncogenes?)\b|\bAGAs?\b/i;

interface Mention {
  term: string;
  index: number;
  end: number;
}

function mentionsIn(sentence: string): Mention[] {
  return [...sentence.matchAll(ANY_DRIVER)].map((m) => ({ term: m[0], index: m.index, end: m.index + m[0].length }));
}

interface Reading {
  /** The gene through its status, which a list shares ("EGFR, ALK, or ROS1 alterations"). */
  window: string;
  /** The gene up to the next gene: where its own variants are. */
  own: string;
  /** Its clause before the list it sits in ("Known activating " EGFR). */
  before: string;
  kind: 'status' | 'drug' | 'bare';
}

/** Up to the first comma or semicolon outside brackets: "ALK) were negative" stops before ", and PD-L1 expression". */
function ownClause(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
    else if ((c === ',' || c === ';') && depth === 0) return text.slice(0, i + 1);
  }
  return text;
}

function read(sentence: string, mentions: Mention[], i: number): Reading {
  const m = mentions[i]!;
  let j = i;
  while (j + 1 < mentions.length && LIST_GLUE.test(sentence.slice(mentions[j]!.end, mentions[j + 1]!.index))) j++;
  const nextOwn = i + 1 < mentions.length ? mentions[i + 1]!.index : sentence.length;
  const ownEnd = j === i ? nextOwn : sentence.length;
  const tail = sentence.slice(mentions[j]!.end, Math.min(ownEnd, mentions[j]!.end + 80));
  const window = sentence.slice(m.index, mentions[j]!.end) + tail;
  const own = ownClause(sentence.slice(m.index, nextOwn));
  let k = i;
  while (k > 0 && LIST_GLUE.test(sentence.slice(mentions[k - 1]!.end, mentions[k]!.index))) k--;
  const clauseStart = Math.max(k > 0 ? mentions[k - 1]!.end : 0, sentence.slice(0, mentions[k]!.index).search(/[^;)]*$/));
  const before = sentence.slice(clauseStart, mentions[k]!.index);

  // Variants can sit between the gene and its status ("KRAS G12C inhibitor").
  const afterVariant = tail.replace(/^(?:[\s(-]*(?:[A-Z]\d{2,4}[A-Z]?|exon\s*\d+\s*\w*|ITD|TKD|V600|ex\d+\w*)[\s,)/]*(?:or|and)?)+/i, ' ');
  if (DRUG_WORD.test(afterVariant) || /\banti-?\s*$/i.test(sentence.slice(Math.max(0, m.index - 6), m.index))) {
    return { window, own, before, kind: 'drug' };
  }
  if (STATUS_WORD.test(afterVariant) || STATUS_WORD.test(tail) || STATUS_BEFORE.test(before)) {
    return { window, own, before, kind: 'status' };
  }
  return { window, own, before, kind: 'bare' };
}

/** A negation word before the gene, in its own clause, with no pivot back to "patients with". */
function negatedByLead(sentence: string, index: number): boolean {
  const before = sentence.slice(0, index);
  const leads = [...before.matchAll(NEGATION_LEAD)];
  const lead = leads[leads.length - 1];
  if (!lead) return false;
  return !POSITIVE_PIVOT.test(before.slice(lead.index + lead[0].length));
}

function negated(sentence: string, mention: Mention, reading: Reading): boolean {
  if (negatedByLead(sentence, mention.index)) return true;
  // "known RAS-, BRAF and MSI- status" (FUTURE-001): a hyphen standing in
  // for a repeated word, not "RAS-negative".
  if (/^-\s*,/.test(sentence.slice(mention.end))) return false;
  return !positivelyMentions(reading.window, mention.term);
}

type Statement = 'excludes' | 'keeps' | 'neutral';

/**
 * What one criterion says about one gene mention, before anything about the
 * patient's own variant: the gene is out ('excludes'), welcome or allowed
 * under some condition ('keeps'), or not a statement about it ('neutral').
 */
function statementAbout(criterion: Criterion, sentence: string, mentions: Mention[], i: number): Statement {
  const mention = mentions[i]!;
  const reading = read(sentence, mentions, i);
  const isNegated = negated(sentence, mention, reading);
  if (criterion.include) {
    if (reading.kind === 'drug') return isNegated ? 'neutral' : 'keeps';
    if (!isNegated) {
      // "Tissue to confirm EGFR or ALK status": the test, not a cohort.
      if (ABOUT_TESTING.test(sentence) && !POSITIVE_RESULT_WORD.test(reading.own.slice(mention.term.length))) return 'neutral';
      return 'keeps';
    }
  } else {
    if (reading.kind === 'drug' || reading.kind === 'bare') return 'neutral';
    // "Tumors without EGFR mutation" excluded: EGFR-mutant are wanted.
    if (isNegated) return 'keeps';
    // "EGFR and ALK mutation status needs to be identified".
    const after = sentence.slice(mention.end, mention.end + 30);
    const around = sentence.slice(Math.max(0, mention.index - 25), mention.end + 30);
    if (/\b(?:test\w*|status|assay)\b/i.test(after) && !/positiv|known|harbou?r|presence|confirmed|carr(?:y|ies)/i.test(around)) {
      return 'neutral';
    }
  }
  if (hasException(criterion.context)) return 'keeps';
  // "mutated NPM1 without FLT3-ITD": a condition on another gene.
  if (CO_MUTATION.test(sentence.slice(mention.end))) return 'keeps';
  // "Patients with KRAS mutant aCRC who have ... BRAF V600E mutation".
  if (CONDITION_BEFORE.test(sentence.slice(0, mention.index))) return 'keeps';
  // "other KRAS mutations (excluding KRAS G12D)": other variants than some,
  // and the one carved out.
  if (/\bexcluding\s+$/i.test(sentence.slice(0, mention.index))) return 'keeps';
  if (OTHER_BEFORE.test(sentence.slice(Math.max(0, mention.index - 45), mention.index))) return 'neutral';
  return 'excludes';
}

/** Whether the criterion's own wording reaches this patient's variant and alteration kind. */
function appliesToVariant(driver: PatientDriver, reading: Reading): boolean {
  const ownClause = reading.before.split(/[,(]/).pop()!.slice(-15) + reading.own;
  const { tokens, negated: notThese } = variantTokens(ownClause);
  if (notThese.some((n) => driver.variants.some((v) => variantMatches(v, n)))) return false;
  if (notThese.length > 0 && tokens.length === 0) return false;
  if (tokens.length > 0 && !tokens.some((t) => driver.variants.some((v) => variantMatches(v, t)))) return false;
  // Its own words first ("MET amplification, RET fusion"), then the list's.
  const wording = KIND_WORD.test(reading.own) ? reading.own : `${reading.before} ${reading.window}`;
  const ownBefore = reading.before.split(/[,;)\]]/).pop()!;
  if (driver.gene === 'EGFR' && /\b(?:sensiti[sz]ing|sensitive|sensitivity|activating|active|classic(?:al)?|common)\b/i.test(`${ownBefore} ${reading.own}`)) {
    if (!driver.variants.some((v) => CLASSIC_EGFR.test(v))) return false;
  }
  const amp = /amplif|overexpress|expression|copy number|\bIHC\b/i.test(wording);
  const fusion = /fusion|fused|rearrange|translocation/i.test(wording);
  const mutation = /mutat|mutant|variant|insertion|deletion|skipping|alteration|aberration|altered|driver/i.test(wording) || tokens.length > 0;
  if (driver.kind === 'amplification' && !amp && !/positive|\+/i.test(wording) && (fusion || mutation)) return false;
  if (driver.kind !== 'amplification' && amp && !fusion && !mutation) return false;
  // "RET fusion" says nothing about a RET point mutation (thyroid).
  if (driver.kind === 'mutation' && fusion && !mutation) return false;
  // "HER2-positive" is a receptor result, not a HER2 mutation.
  if ((driver.gene === 'HER2' || driver.gene === 'ERBB2') && !mutation) return false;
  return true;
}

const KIND_WORD = /amplif|overexpress|expression|copy number|\bIHC\b|fusion|fused|rearrange|translocation|mutat|mutant|variant|insertion|deletion|skipping|alteration|aberration|altered/i;

/** A criterion that names other cancers only (a basket's "NSCLC with EGFR") is not about this patient. */
function appliesToOrgan(sentence: string, patientOrgans: Set<string>): boolean {
  // "ALK (anaplastic lymphoma kinase)" names a gene, not lymphoma (NCT06868277).
  const named = organsIn(sentence.replace(/anaplastic lymphoma kinase/gi, 'ALK'));
  if (named.size === 0 || patientOrgans.size === 0) return true;
  return [...named].some((o) => patientOrgans.has(o));
}

/** The title or conditions name the gene with a positive result ("ALK-positive", "EGFR mutation"). */
function namesPositively(named: string, terms: string[]): boolean {
  return named.split('|').some((piece) => {
    const mentions = mentionsIn(piece);
    return mentions.some((m, i) => {
      if (!terms.includes(m.term)) return false;
      const reading = read(piece, mentions, i);
      return reading.kind === 'status' && !negated(piece, m, reading);
    });
  });
}

export interface DriverExclusionVerdict {
  verdict: 'compatible' | 'mismatch';
  gene?: string;
  /** The criterion that excluded the patient's driver. */
  evidence?: string;
}

export function evaluateDriverExclusion(
  candidate: TrialCandidate,
  patientBiomarkers: string[],
  patientCancerType = '',
): DriverExclusionVerdict {
  const drivers = patientDrivers(patientBiomarkers);
  const text = (candidate.eligibilityCriteria ?? '').replace(GLUED_VARIANT, '$1 $2');
  if (drivers.length === 0 || !text) return { verdict: 'compatible' };
  // One inclusion list per part or cohort: which applies to whom is not
  // something to guess.
  if ((text.match(/inclusion criteria/gi) ?? []).length > 1) return { verdict: 'compatible' };

  const inclusion = inclusionSection(text);
  const exclusionAt = text.search(/exclusion criteria/i);
  const exclusion = exclusionAt > text.indexOf(inclusion) ? text.slice(exclusionAt).replace(/^exclusion criteria:?/i, '') : '';
  const parsed = [...criteria(inclusion, true), ...criteria(exclusion, false)].map((criterion) => ({
    criterion,
    sentences: sentences(criterion.text).map((sentence) => ({ sentence, mentions: mentionsIn(sentence) })),
  }));
  const patientOrgans = organsIn(patientCancerType);
  const isLung = patientOrgans.has('lung');
  const named = [candidate.title, candidate.conditions.join(' | ')].join(' | ').replace(GLUED_VARIANT, '$1 $2');

  // The drivers a criterion shuts out by name: what "any other actionable
  // driver" is other than. An EGFR exon 20 insertion is not "other" beside
  // "Absence of sensitizing EGFR mutations": EGFR is the gene named there.
  const namedExcluded = new Set(parsed.flatMap(({ criterion, sentences }) =>
    sentences.flatMap(({ sentence, mentions }) =>
      mentions.filter((_, i) => statementAbout(criterion, sentence, mentions, i) === 'excludes').map((m) => m.term))));

  for (const driver of drivers) {
    if (namesPositively(named, driver.terms)) continue;
    let evidence: string | null = null;
    let otherGeneric: string | null = null;
    let keep = false;

    for (const { criterion, sentences } of parsed) {
      for (const { sentence, mentions } of sentences) {
        mentions.forEach((mention, i) => {
          if (!driver.terms.includes(mention.term)) return;
          const statement = statementAbout(criterion, sentence, mentions, i);
          if (statement === 'keeps') keep = true;
          if (statement !== 'excludes') return;
          const reading = read(sentence, mentions, i);
          if (!appliesToOrgan(sentence, patientOrgans) || !appliesToVariant(driver, reading)) return;
          // "...for which an approved first-line therapy exists" reaches only
          // drivers that have one.
          if (isLung && APPROVED_WORDING.test(sentence)) {
            if (FIRST_LINE_WORDING.test(sentence) ? !driver.firstLineLung : !driver.approvedLung) return;
          }
          evidence ??= criterion.text;
        });

        // The generic form, for lung drivers with a first-line targeted therapy.
        if (!isLung || !driver.firstLineLung || mentions.length > 0) continue;
        const generic = GENERIC_DRIVER.exec(sentence);
        if (!generic || hasException(criterion.context)) continue;
        // "actionable driver mutation testing results are required".
        if (/^\s*(?:[\w-]+\s+){0,2}?(?:test\w*|status|results?|panels?)\b/i.test(sentence.slice(generic.index + generic[0].length))) continue;
        const absent = negatedByLead(sentence, generic.index);
        if (criterion.include ? !absent : absent) continue;
        if (OTHER_BEFORE.test(sentence.slice(0, generic.index))) otherGeneric ??= criterion.text;
        else evidence ??= criterion.text;
      }
    }
    if (!evidence && otherGeneric && namedExcluded.size > 0 && !driver.terms.some((t) => namedExcluded.has(t))) {
      evidence = otherGeneric;
    }
    if (evidence && !keep) return { verdict: 'mismatch', gene: driver.gene, evidence };
  }
  return { verdict: 'compatible' };
}
