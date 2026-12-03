/**
 * Line-of-therapy screening against published eligibility criteria.
 *
 * Design doc §7 names this as the gap that would fail an oncologist's review:
 * nothing read inclusion/exclusion criteria, so a third-line patient was shown
 * first-line-only trials ranked top. Observed directly — four of the top five
 * results for a pancreatic profile were "first-line" or "previously untreated",
 * and the app had never asked whether the patient had been treated.
 *
 * This is a deliberately shallow reading of a deep problem. It detects the two
 * phrasings registries use most consistently — treatment-naive requirements and
 * minimum-prior-therapy requirements — and does nothing about ECOG status,
 * organ function, washout periods, or the dozens of other criteria that decide
 * real eligibility. It narrows an obvious failure; it does not close §7.
 *
 * Output is advisory and never excludes. A criteria mismatch is surfaced to the
 * patient and passed to the model, because a deterministic regex over prose is
 * not a basis for hiding a trial from someone.
 *
 * The inclusion criteria are what is read, apart from one exclusion rule
 * (BARS_PRIOR_SYSTEMIC).
 */

import { parseCriteria } from '@/lib/criteria';

export type LineOfTherapyFit =
  /** Criteria require treatment-naive patients; this patient has had therapy. */
  | 'requires_untreated'
  /** Criteria require prior therapy; this patient has had none. */
  | 'requires_prior_therapy'
  /** No conflict detected between the stated criteria and the patient. */
  | 'compatible'
  /** Criteria were absent, or say nothing about line of therapy. */
  | 'unknown';

/**
 * Lookaheads and lookbehinds added 2026-10-14, after a scan of 115 trials
 * this flagged for 18 treated beta profiles (every one read): a requirement
 * about one drug is not a requirement to be untreated ("no prior treatment
 * WITH docetaxel", "treatment naive TO BRAF/MEK inhibitors", "anti-EGFR
 * treatment naive"), nor is a permission ("may be treatment naive", "no
 * prior treatment is required") or a rule about one site ("no prior
 * treatment for leptomeningeal metastasis").
 */
const NOT_ONE_DRUG_OR_SITE = String.raw`(?!\s+(?:with\b|is required|are required|for (?:leptomeningeal|brain|CNS|central nervous)))`;
const TREATMENT_NAIVE = [
  /(?<!\banti-[\w/-]+\s)(?<!\bmay be\s)\btreatment[-\s]?na(?:i|ï)ve\b(?!\s+to\b)/i,
  /(?<!\bmay be\s)\bpreviously untreated\b/i,
  new RegExp(String.raw`\bno prior (?:systemic )?(?:therapy|treatment|chemotherapy)\b` + NOT_ONE_DRUG_OR_SITE, 'i'),
  // "received" was the only verb recognized here. A real trial's own
  // eligibility text -- "must not have HAD any prior systemic treatment for
  // metastatic disease" -- used a different one and matched nothing, so a
  // patient with a documented prior line saw a treatment-naive-only trial
  // ranked in the top 3, unflagged.
  new RegExp(
    String.raw`\bmust not have (?:received|had|undergone) (?:any )?prior (?:systemic )?(?:therapy|treatment|chemotherapy)\b` +
      NOT_ONE_DRUG_OR_SITE,
    'i',
  ),
  /\bfirst[-\s]line\b/i,
  /\bchemotherapy[-\s]?na(?:i|ï)ve\b/i,
];

/**
 * Registry wording is varied: "at least 1 prior systemic therapy", "received
 * only 1 prior Tx in the metastatic setting", "progressed on, or are refractory
 * to, standard of care", "2L PDAC". The first version of this list matched
 * little of it, so multi-arm trials with a previously-treated arm read as
 * untreated-only whenever another arm mentioned "treatment-naive".
 */
const REQUIRES_PRIOR = [
  /\b(?:at least|≥|>=)\s*(?:one|two|three|\d)\s*(?:\(\d\)\s*)?prior\s+(?:\S+\s+){0,2}?(?:lines?|regimens?|therap\w*|treatments?|tx)\b/i,
  /\breceived\s+(?:only\s+|exactly\s+)?(?:one|two|three|\d)\s+prior\b/i,
  /\bprogress(?:ed|ion)\s+(?:on|after|following|during)\b(?:,?\s+or\s+(?:are\s+)?refractory to\b)?/i,
  /\brefractory to\b/i,
  /\brelapsed (?:or|\/) refractory\b/i,
  /\bpreviously treated\b/i,
  /\b(?:second|third)[-\s]line\b/i,
  /\b[23]L\b/,
  /\bafter failure of\b/i,
  // Added 2026-10-14 from the same scan: each phrase belonged to a trial for
  // previously treated patients that read as untreated-only.
  // Never "prior TO": "at least one brain metastasis at baseline prior to
  // TKI therapy" is a trial for untreated patients.
  /\bat least\s*(?:one|two|three|\d)\b[^.;\n]{0,40}?\bprior\s+(?!to\b)(?:\S+\s+){0,2}?(?:lines?|regimens?|therap\w*|treatments?)\b/i,
  /\b(?:must have|has|have) (?:had|received) at least\s*(?:one|1)\b/i,
  /\bprior treatment with\s+(?:one|two|three|\d)(?=\s)/i,
  // Not a wash-out: "3 weeks since prior chemotherapy ... is required".
  /(?<!\b(?:since|from|after|last)\s)\bprior (?!to\b)(?:\S+\s+){0,3}?(?:treatment|therapy|chemotherapy|regimens?|lines?)\b[^.;\n]{0,40}?\bis required\b/i,
];

/**
 * Treated patients are welcome, which is not the same as required: "no more
 * than 2 prior lines" and "no limit on the number of prior lines" take an
 * untreated patient too. These cancel an untreated-only reading (2026-10-14
 * scan: DATO-BASE, uveal melanoma, recurrent glioblastoma) but never make a
 * trial "requires prior therapy".
 */
const ACCEPTS_PRIOR = [
  /\breceived\s+up to\s+(?:one|two|three|\d)\s+prior\b/i,
  /\b(?:no more than|not more than|maximum of|up to)\s*(?:one|two|three|\d)\b[^.;\n]{0,30}?\bprior\b/i,
  /\bno limit on (?:the )?number of prior\b/i,
  // Not "No prior systemic therapy for RCC (immunotherapy after surgery is
  // allowed)": that names an exception to an untreated-only rule.
  /(?<!\bno\s)(?<!\bnot\s)(?<!\bany\s)\bprior (?:systemic |anti-?cancer )?(?:treatments?|therap(?:y|ies)|regimens?)\b[^.;\n()]{0,60}?\b(?:are|is) (?:allowed|permitted)\b/i,
];

export interface LineOfTherapyAssessment {
  fit: LineOfTherapyFit;
  /** The phrase that triggered the verdict, for display. */
  evidence: string | null;
}

function firstMatch(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const found = pattern.exec(text);
    if (found) return found[0];
  }
  return null;
}

/**
 * Only the inclusion half is scanned where the two are separable. "No prior
 * therapy" under an *exclusion* heading means the opposite of what it means
 * under inclusion, and conflating them would invert the verdict.
 */
export function inclusionSection(criteria: string): string {
  const match = /inclusion criteria:?([\s\S]*?)(?:exclusion criteria:?|$)/i.exec(criteria);
  return match?.[1] ?? criteria;
}

/**
 * "first-line" describing treatment the patient has already had.
 *
 * The bare `first-line` pattern above reads as "treatment-naive", and on its
 * own it cannot tell "first-line treatment of metastatic disease" from
 * "progressed after first-line chemotherapy". Checked against 80 recruiting
 * pancreatic KRAS trials, 3 of the 13 flagged as untreated-only were trials
 * that require or accept a prior line ("must have had approved first-line
 * chemotherapy", "adjuvant therapy may count as the first line") — hidden from
 * exactly the previously treated patients they are for.
 *
 * Strong phrasings also count as evidence of requiring prior therapy; weak
 * ones are only removed from the untreated check.
 */
const PRIOR_FIRST_LINE_STRONG = [
  // "with", "while on", "within" and the longer gaps: "progression WITH first
  // line FOLFIRINOX", "progression WHILE ON a previous continuous treatment
  // with first-line osimertinib" (2026-10-14 scan).
  /\bprogress(?:ed|ion|ing)?\s+(?:on|after|following|during|through|with|while on|within)\s+(?:\S+\s+){0,6}?first[-\s]line\b/gi,
  /\b(?:after|following|beyond)\s+(?:\S+\s+){0,3}?first[-\s]line\b/gi,
  /\b(?:failure of|failed|refractory to|intolerant (?:of|to))\s+(?:\S+\s+){0,3}?first[-\s]line\b/gi,
  /\b(?:must have|has|have) (?:had|received)\b[^.;\n]{0,100}?\bfirst[-\s]line\b/gi,
];
/** "Treatment-naive or have received prior therapy" allows both. */
const EITHER_NAIVE_OR_TREATED = [
  /\b(?:either\s+)?(?:treatment|chemotherapy)[-\s]?na(?:i|ï)ve\s+or\b[^.;\n]{0,80}/i,
];
const PRIOR_FIRST_LINE_WEAK = [
  /\b(?:received?|receiving|had|completed)\s+(?:\S+\s+){0,4}?first[-\s]line\b/gi,
  /\bcounts?\s+as\s+(?:a\s+|the\s+)?(?:prior\s+)?first[-\s]line\b/gi,
];

/**
 * `progressedOnTreatment` (the report says the cancer grew on a named
 * treatment) counts as at least one prior line when the count itself is
 * blank. Before it, a blank count turned this whole check off, and most
 * reports name drugs without counting lines: 22 of 33 beta profiles, among
 * them one whose top candidate was a trial that "does not allow" prior EGFR
 * pills, for a patient who had taken osimertinib (2026-10-14). It never
 * stands in for zero, so `requires_prior_therapy` still needs a stated 0.
 */
/**
 * A rule for one cohort, part, arm or substudy ("For Cohort 3 and Cohort 4,
 * ... previously untreated"; "Part 4: must not have received prior systemic
 * therapy") says nothing about the others, which in those trials were for
 * treated patients. Left to the model, which reads the criteria.
 */
const COHORT_SCOPED = /\b(?:cohorts?|parts?|arms?|substud(?:y|ies)|phase\s+(?:1|2|I|II)[ab]?)\s*(?:[A-Z]?\d+[a-z]?\b|[A-Z]\b)/i;

/** "First-line" about which gene changes have approved treatments, not about the patient. */
const DRIVER_CONTEXT = /\b(?:actionable|driver|oncogen\w*|AGAs?|(?:genomic|molecular|gene) alterations?|targeted therap)/i;

/** Chemotherapy names, to tell "no prior chemotherapy" apart for pill and hormone patients. */
const CHEMOTHERAPY =
  /folf|capox|xelox|chop\b|platin|taxel|gemcitabine|pemetrexed|etoposide|doxorubicin|cyclophosphamide|temozolomide|capecitabine|5-?fu\b|fluorouracil|irinotecan|nalirifox|chemo/i;

/** The line of criteria text a match sits in. */
function lineAround(text: string, index: number): string {
  const start = text.lastIndexOf('\n', index) + 1;
  const end = text.indexOf('\n', index);
  return text.slice(start, end === -1 ? undefined : end);
}

/**
 * The first match that applies to the whole trial, plus the first one that
 * only applies to a cohort or part (for the either-way checks below).
 * "Cohorts A and B only: ... after progression on the prior therapy" says
 * nothing of a trial's other cohorts (NCT05440708, 2026-10-14).
 */
function scopedMatch(text: string, patterns: RegExp[]): { required: string | null; cohort: string | null } {
  let cohort: string | null = null;
  for (const pattern of patterns) {
    const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    for (const match of text.matchAll(global)) {
      if (COHORT_SCOPED.test(lineAround(text, match.index ?? 0))) {
        cohort ??= match[0];
        continue;
      }
      return { required: match[0], cohort };
    }
  }
  return { required: null, cohort };
}

/** The trial says untreated patients may join too. */
const ACCEPTS_UNTREATED = [
  /without prior (?:systemic )?(?:therapy|treatment)/i,
  /may be (?:treatment[-\s]?na(?:i|ï)ve|previously untreated)/i,
  /previously untreated patients are eligible/i,
  /no prior (?:systemic )?(?:therapy|treatment) is required/i,
];

/**
 * The first untreated-only requirement that applies to this patient, skipping
 * cohort-scoped rules, gene-approval "first-line" wording, and chemotherapy-
 * only rules when the patient's named treatments include no chemotherapy.
 */
function naiveRequirement(
  scope: string,
  hadChemotherapy: boolean | null,
): { required: string | null; cohort: string | null } {
  let cohort: string | null = null;
  for (const pattern of TREATMENT_NAIVE) {
    const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    for (const match of scope.matchAll(global)) {
      const line = lineAround(scope, match.index ?? 0);
      if (/first[-\s]line/i.test(match[0]) && DRIVER_CONTEXT.test(line)) continue;
      if (/chemo/i.test(match[0]) && hadChemotherapy === false) continue;
      // An untreated cohort still shows the trial takes untreated patients.
      if (COHORT_SCOPED.test(line)) {
        cohort ??= match[0];
        continue;
      }
      return { required: match[0], cohort };
    }
  }
  return { required: null, cohort };
}

/**
 * A title that says "first-line", "previously untreated" or "initial
 * treatment" is as clear as any criteria line. NCT04181060, "Osimertinib
 * With or Without Bevacizumab as Initial Treatment", was the model's pick for
 * a patient whose cancer grew on osimertinib (2026-10-14). A title naming
 * treated patients counts the other way, including "...Finished the First
 * Line Standard Treatment" (NCT05363280). Bare "untreated" is left out: it
 * is as often "untreated brain metastases".
 */
const TITLE_NAIVE = /\bfirst[-\s]line\b|\b1L\b|\bpreviously untreated\b|\btreatment[-\s]na(?:i|ï)ve\b|\binitial treatment\b/i;
/** A title offering an alternative: "Relapsed AML and High-risk MDS", "Locally Recurrent, Refractory or Oligometastatic". */
const TITLE_EITHER = /\bnewly diagnosed\b|\bde novo\b|\bhigh[-\s]risk\b|\buntreated\b|\blocally recurrent\b|\boligometastatic\b/i;
const TITLE_PRIOR =
  /\bpreviously treated\b|\bpre-?treated\b|\b(?:second|third|later)[-\s]line\b|\b[23]L\b|\brefractory\b|\brelapsed\b|\bresistant\b|\bafter (?:progression|failure)\b|\bprogress(?:ed|ion|ing) (?:on|after)\b|\b(?:finished|completed|after|following|beyond)\b[^,;]{0,30}\bfirst[-\s]line\b/i;

/**
 * An exclusion line barring earlier treatment: "Have received prior systemic
 * therapy for locally advanced or metastatic urothelial cancer" (NCT07218380),
 * "Any prior systemic therapy for their metastatic PDAC" (NCT07409272). The
 * inclusion scan can't see these, and they sit past the part of the criteria
 * the model is sent (Muse test, 2026-11-06).
 *
 * Run over 4,667 recruiting trials and every catch read. Left alone: a time
 * limit or another cancer ("within 5 years", "other forms of cancer"), a
 * permission or carve-out ("Prior ADT is allowed", "unless the investigator
 * ..."), and a line about one cohort.
 */
const BARS_PRIOR_SYSTEMIC =
  /^(?:(?:the\s+)?(?:patients?|participants?|subjects?)\s+(?:who\s+)?)?(?:(?:have|has|had)\s+)?(?:received\s+|undergone\s+)?(?:any\s+)?(?:prior|previous)\s+systemic\s+(?:anti-?(?:cancer|neoplastic|tumou?r)\s+)?(?:therapy|therapies|treatments?)\s*(?:or\s+definitive\s+chemoradiation\s+)?for\s+(?:the\s+|their\s+|this\s+)?(?:treatment\s+of\s+)?(?:[\w/-]+\s+){0,6}?(?:metastatic|advanced|recurrent|unresectable|cancer|carcinoma|disease|malignanc\w+|mUC|PDAC|mCRPC|NSCLC|HCC|LGSOC)\b/i;
const NARROWER_THAN_BAR = /\bwithin\b|\bother\b|\bunless\b|\ballowed\b|\bpermitted\b|\bcohorts?\b/i;
/** Names a setting, so a treatment given for earlier disease doesn't count. */
const SETTING_ONLY = /\b(?:metastatic|advanced|recurrent|unresectable|mUC|mCRPC)\b/i;

function priorSystemicBar(criteria: string): { line: string; settingOnly: boolean } | null {
  const line = parseCriteria(criteria)
    .filter((section) => section.kind === 'exclusion')
    .flatMap((section) => section.items)
    .find((item) => BARS_PRIOR_SYSTEMIC.test(item) && !NARROWER_THAN_BAR.test(item) && !COHORT_SCOPED.test(item));
  return line ? { line, settingOnly: SETTING_ONLY.test(line) } : null;
}

export interface LineOfTherapyContext {
  /** The patient's named prior treatments, free text. */
  priorTreatments?: string;
  /** The trial's title. */
  title?: string;
}

export function assessLineOfTherapy(
  eligibilityCriteria: string,
  statedPriorLines: number | null,
  progressedOnTreatment = false,
  context: LineOfTherapyContext = {},
): LineOfTherapyAssessment {
  const priorTherapyLines = statedPriorLines ?? (progressedOnTreatment ? 1 : null);
  if (eligibilityCriteria.trim().length === 0) return { fit: 'unknown', evidence: null };

  const inclusion = inclusionSection(eligibilityCriteria);
  const treatments = context.priorTreatments?.trim() ?? '';

  // An inclusion rule asking for prior treatment means the bar is about some
  // other setting, so that reading is left to the rest of this check.
  const bar = priorSystemicBar(eligibilityCriteria);
  if (bar && !scopedMatch(inclusion, REQUIRES_PRIOR).required) {
    const treated = (priorTherapyLines ?? 0) > 0;
    if (treated || (statedPriorLines === null && treatments !== '' && !bar.settingOnly)) {
      return { fit: 'requires_untreated', evidence: bar.line };
    }
  }

  if (priorTherapyLines === null) return { fit: 'unknown', evidence: null };

  const hadChemotherapy = treatments === '' ? null : CHEMOTHERAPY.test(treatments);
  const title = context.title ?? '';
  const titleNaive = TITLE_NAIVE.test(title) && !TITLE_PRIOR.test(title) ? TITLE_NAIVE.exec(title)?.[0] ?? null : null;
  const titlePrior = TITLE_EITHER.test(title) ? null : TITLE_PRIOR.exec(title)?.[0] ?? null;

  let naiveScope = inclusion;
  let priorFirstLine: string | null = null;
  for (const pattern of PRIOR_FIRST_LINE_STRONG) {
    naiveScope = naiveScope.replace(pattern, (phrase) => {
      priorFirstLine ??= phrase;
      return ' ';
    });
  }
  for (const pattern of PRIOR_FIRST_LINE_WEAK) naiveScope = naiveScope.replace(pattern, ' ');

  // An explicit either-or accepts both kinds of patient, so it is evidence of
  // each — not a phrase to discard. Discarding it removed the only sign that
  // a trial arm accepted untreated patients.
  const eitherOr = EITHER_NAIVE_OR_TREATED.map((pattern) => inclusion.match(pattern)?.[0]).find(Boolean) ?? null;

  const naiveFound = naiveRequirement(naiveScope, hadChemotherapy);
  const naive = naiveFound.required ?? eitherOr ?? titleNaive;
  const priorFound = scopedMatch(inclusion, REQUIRES_PRIOR);
  const prior = priorFound.required ?? priorFirstLine ?? eitherOr ?? titlePrior;
  const acceptsUntreated = firstMatch(inclusion, ACCEPTS_UNTREATED) ?? naiveFound.cohort;

  // Both signals usually mean separate cohorts — one for untreated patients,
  // one for previously treated — which is common in early-phase trials.
  // Excluding on either would hide a trial with a cohort that fits, so this
  // is left to the model, which reads the criteria text.
  const accepts = firstMatch(inclusion, ACCEPTS_PRIOR) ?? priorFound.cohort;
  if (naive && (prior || accepts)) return { fit: 'compatible', evidence: naive };

  if (naive && priorTherapyLines > 0) return { fit: 'requires_untreated', evidence: naive };
  if (prior && priorTherapyLines === 0 && !acceptsUntreated) return { fit: 'requires_prior_therapy', evidence: prior };

  if (naive || prior || accepts || acceptsUntreated) {
    return { fit: 'compatible', evidence: naive ?? prior ?? accepts ?? acceptsUntreated };
  }
  return { fit: 'unknown', evidence: null };
}

/** The check for a patient profile, so every caller reads the same fields. */
export function assessLineOfTherapyFor(
  candidate: { eligibilityCriteria: string; title?: string },
  profile: { priorTherapyLines: number | null; progressedOnTreatment?: boolean; priorTreatments?: string },
): LineOfTherapyAssessment {
  return assessLineOfTherapy(candidate.eligibilityCriteria, profile.priorTherapyLines, profile.progressedOnTreatment ?? false, {
    priorTreatments: profile.priorTreatments,
    title: candidate.title,
  });
}

/** A clear line-of-therapy conflict: the two verdicts the rankers act on. */
export function conflictsOnLineOfTherapy(fit: LineOfTherapyFit): boolean {
  return fit === 'requires_untreated' || fit === 'requires_prior_therapy';
}
