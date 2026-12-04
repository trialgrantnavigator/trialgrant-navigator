/**
 * Retrieval-side relevance and eligibility filters. Design doc §6 Layer 2.
 *
 * These live here, not in the safety gates. The gates are *exclusion* checks —
 * they remove trials that are wrong for this patient. These are *relevance*
 * checks — they remove trials that were never about this patient's situation.
 * Keeping the two apart matters: an exclusion gate that also does relevance
 * would start dropping trials for reasons a patient would read as a safety
 * judgment, and the drop counts shown in the UI (§6.1) would stop meaning what
 * they say.
 *
 * Measured motivation: a Stage IV pancreatic / KRAS G12D profile returned 70
 * candidates, of which only 25 mentioned G12D and the tail included a cancer
 * cachexia study and an unrelated solid-tumor basket. Both were real, open, and
 * passed every gate — they were simply not answers to the question asked.
 */

import type { PatientProfile, RetrievalTier, TrialCandidate } from '@/types';
import { isPanTumorCondition, organsIn, type OrganKey } from '@/lib/gates/organProfiles';
import { GENES, NEGATIVE_RESULT, POSITIVE_RESULT } from '@/lib/redaction/extract';
import { inclusionSection } from './lineOfTherapy';

/**
 * Purposes that are not treatment options.
 *
 * A patient asking "what could I be treated with" is not served by a cachexia
 * supportive-care study or a diagnostic-accuracy study, even though both are
 * legitimate cancer trials at their own sites.
 *
 * HEALTH_SERVICES_RESEARCH is deliberately not here, unlike the others — see
 * `isMistaggedNonTreatment` below. Unlike SUPPORTIVE_CARE/DIAGNOSTIC/SCREENING/
 * BASIC_SCIENCE/DEVICE_FEASIBILITY, which reliably describe non-treatment
 * research regardless of study design, ct.gov sponsors also use this category
 * for a genuine randomized drug-vs-drug comparison — found via testing:
 * NCT04038502 randomizes prostate cancer patients to carboplatin or olaparib
 * and is tagged HEALTH_SERVICES_RESEARCH despite being exactly the kind of
 * treatment trial this app exists to surface. It never reached this patient's
 * results because of this one blanket exclusion, verified directly against
 * the live registry record and the actual retrieval/relevance code.
 */
const NON_TREATMENT_PURPOSES = new Set([
  'SUPPORTIVE_CARE',
  'DIAGNOSTIC',
  'SCREENING',
  'BASIC_SCIENCE',
  'DEVICE_FEASIBILITY',
  'OTHER',
]);

/**
 * HEALTH_SERVICES_RESEARCH gets the narrower test the categories above don't
 * need: an INTERVENTIONAL study under this purpose is, by definition,
 * assigning patients to receive something — a real treatment option,
 * mistagged administratively, not a care-delivery or health-economics study.
 * A non-interventional one is excluded exactly as before; the separate
 * `studyType === 'OBSERVATIONAL'` check below still catches those on its own
 * terms regardless of purpose.
 */
function isMistaggedNonTreatment(candidate: TrialCandidate): boolean {
  if (candidate.primaryPurpose === 'HEALTH_SERVICES_RESEARCH' && candidate.studyType !== 'INTERVENTIONAL') return true;
  // Prevention and health services research with no phase are care-delivery
  // and behavioral studies, not cancer treatment (Connor, 2026-10-12; results
  // say they "focus on trials that test a treatment"). Over 5 cancers' US
  // searches all 112 such studies were read: navigation, screening outreach,
  // education, telehealth, exercise, wound care, polyp technique, precancerous
  // cysts. Phased ones stay: two real metastatic TNBC drug trials
  // (NCT04265872, NCT06008275) are labeled HEALTH_SERVICES_RESEARCH.
  const unphased = /^(?:|na|n\/a|not applicable)$/i.test(candidate.phase.trim());
  return unphased && (candidate.primaryPurpose === 'PREVENTION' || candidate.primaryPurpose === 'HEALTH_SERVICES_RESEARCH');
}

export type ExclusionReason =
  | 'non_treatment_purpose'
  | 'observational'
  | 'age_out_of_range'
  | 'sex_ineligible'
  | 'not_relevant'
  /**
   * No open site in the patient's country. Counted like the others because it
   * used to discard candidates without recording anything: when a status
   * vocabulary mismatch made every NCI site read as closed, all of them
   * vanished here and the only visible symptom was that the second registry
   * appeared to add nothing.
   */
  | 'no_open_site_in_country';

export interface RelevanceVerdict {
  keep: boolean;
  reason: ExclusionReason | null;
}

/**
 * Markers that describe what a tumour is *not*, and so cannot pull a trial in.
 *
 * MSS means microsatellite **stable**; TMB-Low means a **low** mutational
 * burden. Clinically these matter — they predict poor response to checkpoint
 * inhibitors — but they are exclusion signals, not targets. Treating them as
 * matching keys means any trial whose text happens to mention microsatellite
 * status becomes "relevant" to every MSS patient, which is how an unrelated
 * solid-tumour study ends up in a pancreatic patient's results.
 *
 * They stay on the patient profile and are still shown; they just do not
 * establish relevance.
 */
const NON_ACTIONABLE_MARKERS = [
  /^mss$/i,
  /microsatellite\s+stable/i,
  /^tmb[-\s]?low$/i,
  /^pmmr$/i,
  /mismatch\s+repair\s+proficient/i,
  /wild[-\s]?type/i,
  /negative$/i,
];

/** "HER2-low", "HER2 low", "low HER2", "HER2-low expression". */
const HER2_LOW_MENTION = /\b(?:her2|erbb2)[\s-]?low\b|\blow\s+(?:to\s+intermediate\s+)?her2\b/gi;
/** A no-word just before it in the same sentence: "never previously
 *  HER2-positive ... or HER2-low" (NCT06750484) excludes HER2-low rather
 *  than naming it. */
const NEGATED_IN_SENTENCE = /\b(?:never|not|no|without|exclud\w*|ineligible)\b|\bnon[-\s]?$/i;

function namesHer2Low(text: string): boolean {
  for (const match of text.matchAll(HER2_LOW_MENTION)) {
    const start = match.index ?? 0;
    // The words just before it in its own sentence: "not fully elucidated,
    // moreover ... patients with HER2-low" (NCT07653893) and "but not
    // limited to: ... (if HER2-low)" (NCT07743723) name it, not exclude it.
    const sentence = (text.slice(0, start).split(/[.;\n]/).pop() ?? '').slice(-70).replace(/\bnot\s+limited\s+to\b/gi, '');
    if (!NEGATED_IN_SENTENCE.test(sentence)) return true;
  }
  return false;
}

function isActionable(marker: string): boolean {
  const value = marker.trim();
  if (value.length < 3) return false;
  return !NON_ACTIONABLE_MARKERS.some((pattern) => pattern.test(value));
}

/**
 * Two haystacks, not one, plus the eligibility text as a tiebreaker.
 *
 * `title`, `conditions`, and `briefSummary` are the registry's own
 * description of what a trial studies. `biomarkers` is populated from the
 * registry's raw, sponsor-written keyword tags (see `ctgovNormalize.ts`),
 * which carry no polarity: a trial that *excludes* patients already treated
 * for a mutation is tagged with that mutation's name the same way one that
 * *targets* it would be. Naming the exact variant ("kras g12d") is specific
 * enough to trust from any field, including keywords — that pattern is how
 * registries commonly index a real targeted trial, and stays trusted
 * unconditionally. A bare gene symbol ("braf") is weaker: trusted from the
 * curated fields, but when it appears only in the noisy keyword tags, it is
 * checked against the trial's own inclusion criteria before counting.
 *
 * Verified against a real case: NCT05727904, a general melanoma
 * immunotherapy trial with no biomarker requirement, is tagged "BRAF v600"
 * in its registry keywords — its only actual mention of BRAF is an
 * *exclusion* criterion about prior therapy, never in the inclusion
 * criteria. Without this check it read as a "Biomarker match".
 */
function describedText(candidate: TrialCandidate): string {
  return [candidate.title, candidate.conditions.join(' '), candidate.briefSummary].join(' | ').toLowerCase();
}

/** A bare trailing hyphen not followed by a word character is oncology's own
 *  shorthand for "-negative" ("ER+/HER2-"), not a compound-word joiner like
 *  "HER2-targeted", which this correctly does not match. */
const SHORTHAND_NEGATIVE_SUFFIX = /^\s*-(?!\w)/;

/** Negation written as a word directly before the gene ("without KRAS
 *  mutations", "no KRAS mutation", "absence of any KRAS mutation") and the
 *  "WT" abbreviation directly after it ("KRAS WT", "KRAS (WT)"). Neither is in
 *  extract.ts's NEGATIVE_RESULT: found live on NCT06998940 (see
 *  positivelyMentions). Anchored to the gene itself, so "with or without
 *  panitumumab" earlier in a title does not negate a later gene mention. */
const NEGATING_PREFIX = /\b(?:without|no|absence of|lacking)\s+(?:any\s+|known\s+)?$/i;
const WT_SUFFIX = /^\s*\(?\s*wt\b/i;

/**
 * Base codes for markers with a real, distinct clinical "low" tier that is
 * genuinely incompatible with the patient's "-High"/positive status -- not
 * just another way of saying "negative". Found live for HER2 (NCT05950945,
 * fixed separately in receptorStatus.ts's dedicated gate) and confirmed the
 * same shape is real for TMB too (16 currently-recruiting trials mention
 * "TMB-Low"): a TMB-High patient matched a TMB-Low-specific trial, and an
 * MSI-H patient matched an MSI-Low-specific one, both via the same gene-
 * splitting path ("TMB-High" -> "tmb", "MSI-H" -> "msi") that the earlier
 * negation vocabulary never covered, since neither "wild-type" nor "not
 * detected" nor a bare trailing hyphen appears in "TMB-Low"/"MSI-Low" text.
 *
 * Deliberately a short, explicit list rather than treating "low" as a
 * universal negation word: "low" means something different for most
 * single-mutation genes (there is no established "KRAS-low" category) and
 * for unrelated modifiers ("low risk", "low grade") that have nothing to do
 * with a gene's own polarity -- treating it as negation everywhere would
 * risk excluding a trial that might genuinely fit, the wrong direction to
 * guess in.
 */
const TIERED_MARKER_BASE_CODES = new Set(['tmb', 'msi', 'her2', 'pd-l1', 'pdl1']);

/**
 * True if `needle` (a gene/marker name) appears in `haystack` at least once
 * without being negated at that specific occurrence. Checks a window of text
 * immediately around each occurrence against the same negative-result
 * vocabulary `extract.ts` already uses ("wild-type", "not detected",
 * "negative", etc. -- see its own `NEGATIVE_RESULT`, reused here rather than
 * a second hand-maintained copy), plus the bare-hyphen shorthand above and a
 * "non-" prefix. A separate positive mention of the same gene elsewhere in
 * the same text still counts, since a multi-cohort trial naming both a
 * HER2+ and a HER2- arm should not be excluded on a regex guess (same
 * reasoning as receptorStatus.ts).
 *
 * Real case that found this: NCT05512364's title and conditions both read
 * "HER2-negative" -- the only mention of HER2 anywhere in the trial's own
 * text -- but a plain substring check (`tagged.includes(needle)`) doesn't
 * see the difference between that and a trial that actually targets HER2,
 * so a HER2-negative-only trial was badged "Biomarker match" and handed to
 * a HER2-positive patient by the deterministic safety net, specifically
 * because it scored as the strongest "match" in the pool. The window-based,
 * shared-vocabulary check (rather than checking only for the literal word
 * "negative") is deliberate: a gene's negative status is at least as often
 * written "KRAS wild-type" or "KRAS mutation not detected" as "KRAS-negative",
 * and the fix needs to hold for every biomarker this app tracks, not just
 * the one that happened to surface it.
 */
/**
 * The part of the text after a gene that is about that gene (2026-10-12).
 * "NPM1 Mutated/FLT3 Wildtype" read NPM1 as negated, the window reaching
 * FLT3's status; it stops at the next gene once this one has a status word
 * of its own. A bare list ("KRAS/NRAS wild-type") has none before the next
 * gene, so one status still covers the whole list.
 */
const STATUS_START = /^\s*(?:-|negative|positive|wild[- ]?type|mutat\w*|mutant|amplif\w*|(?:not )?detected|altered|deficient|proficient|high|low)\b/i;
const NEXT_GENE = new RegExp(`\\b(?:${GENES.join('|')})\\b`, 'i');
function ownStatus(window: string): string {
  // Conditions are joined with " | ": one condition's status is not the
  // next one's ("ESR1 Gene Mutation | ER Wildtype", CAPELA, 2026-10-12).
  // Unless the next piece starts with a status word: sponsors split one
  // phrase across keywords ("(HER2)" | "Negative breast cancers", RADIANT).
  const pieces = window.split(/[|;]/);
  let after = pieces[0] ?? '';
  for (const piece of pieces.slice(1)) {
    if (!STATUS_START.test(piece)) break;
    after += ` ${piece}`;
  }
  const next = NEXT_GENE.exec(after);
  if (!next) return after;
  const own = after.slice(0, next.index);
  return NEGATIVE_RESULT.test(own) || POSITIVE_RESULT.test(own) ? own : after;
}

export function positivelyMentions(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\b`, 'gi');
  const checkLowTier = TIERED_MARKER_BASE_CODES.has(needle.toLowerCase());
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(haystack)) !== null) {
    // Only what sits right before this gene with no separator: in "HER2-
    // Negative, PIK3CA Mutated" the "Negative" is HER2's (NCT05646862 was
    // read as PIK3CA-negative, 2026-10-12); "wild-type KRAS" still counts.
    const before = haystack.slice(Math.max(0, match.index - 15), match.index).split(/[,;/|]/).pop() ?? '';
    const after = ownStatus(haystack.slice(match.index + match[0].length, match.index + match[0].length + 40));
    const negated =
      NEGATIVE_RESULT.test(before) ||
      NEGATIVE_RESULT.test(after) ||
      SHORTHAND_NEGATIVE_SUFFIX.test(after) ||
      NEGATING_PREFIX.test(before) ||
      WT_SUFFIX.test(after) ||
      /non[- ]$/i.test(before) ||
      (checkLowTier && /^\s*[-\s]\s*low\b/i.test(after));
    if (!negated) return true;
    if (match.index === pattern.lastIndex) pattern.lastIndex += 1;
  }
  return false;
}

/** Same shape as extract.ts's own variant-naming patterns (SHORT_VARIANT,
 *  EXON_VARIANT), reused here so a trial's own text is scanned for a named
 *  variant the same way a patient's report is -- not a second, hand-copied
 *  vocabulary. */
const SHORT_VARIANT_PATTERN = /\b[a-z]\d{1,4}[a-z]\b/gi;
const EXON_VARIANT_PATTERN = /\bexon\s*\d+\s*(?:deletion|insertion|skipping)\b/gi;

function namedVariantsNear(haystack: string, gene: string): string[] {
  const genePattern = new RegExp(`\\b${gene}\\b`, 'gi');
  const found: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = genePattern.exec(haystack)) !== null) {
    const window = haystack.slice(
      Math.max(0, match.index - 20),
      Math.min(haystack.length, match.index + match[0].length + 60),
    );
    for (const m of window.matchAll(SHORT_VARIANT_PATTERN)) found.push(m[0]);
    for (const m of window.matchAll(EXON_VARIANT_PATTERN)) found.push(m[0].replace(/\s+/g, ' '));
    if (match.index === genePattern.lastIndex) genePattern.lastIndex += 1;
  }
  return found;
}

/**
 * True if the trial's text, near a mention of `gene`, names a specific
 * variant that is not the patient's own -- or explicitly excludes the
 * patient's mutation family ("non-V600"/"not V600" against a V600E patient),
 * even without naming a specific competing variant. `patientVariant` empty
 * means the patient's own marker was a bare gene name with nothing else
 * stated, so there is nothing to compete with (the existing, intended case
 * this fallback exists for -- a real trial commonly tags a bare gene in its
 * keywords with nothing else to say).
 *
 * Real cases that found this: a patient with EGFR exon 19 deletion matched
 * NCT06706713, which requires EGFR *exon 20 insertion* specifically -- a
 * different, non-overlapping mutation needing an entirely different drug.
 * The same shape held for KRAS G12C against a KRAS G12D-only trial, and
 * BRAF V600E against a real "BRAF non-V600" trial category (confirmed live:
 * 17 currently-recruiting trials reference it). The bare-gene fallback
 * below was built to trust a real trial tagging just "BRAF" with nothing
 * else to say -- it was never meant to erase a variant the patient's own
 * marker *did* state, which is exactly what happened when the full needle
 * ("kras g12c") didn't match verbatim and the code fell back to the gene
 * alone ("kras"), discarding the specific variant it had a moment earlier.
 */
function competingVariantMentioned(haystack: string, gene: string, patientVariant: string, curated = false): boolean {
  if (!patientVariant) return false;
  const normalizedPatient = patientVariant.toLowerCase().replace(/\s+/g, ' ').trim();

  const codonMatch = /^([a-z])(\d{1,4})/i.exec(normalizedPatient);
  if (codonMatch) {
    const codon = `${codonMatch[1]}${codonMatch[2]}`;
    if (new RegExp(`\\bnon[- ]?${codon}\\b|\\bnot\\s+${codon}\\b`, 'i').test(haystack)) return true;
  }

  // A trial that names the patient's own variant anywhere is not competing
  // just because it names others too: NCT06162221 enrolls any RAS mutation
  // ("KRAS G12C-mutated ..." and "RAS G12D-mutated NSCLC") and was no match
  // for a G12D patient (wide biomarker scan, 2026-10-12).
  const ownVariant = /^[a-z]\d{1,4}[a-z]$/.test(normalizedPatient) ? normalizedPatient : null;
  // Curated fields only (title, conditions): in eligibility prose the variant
  // can be an exclusion ("absence of ... L858R", NCT06627647).
  if (curated && ownVariant && new RegExp(`\\b${ownVariant}\\b`, 'i').test(haystack) && positivelyMentions(haystack, ownVariant)) return false;

  const variants = namedVariantsNear(haystack, gene).map((v) => v.toLowerCase().replace(/\s+/g, ' ').trim());
  return variants.some(
    (v) => v !== normalizedPatient && !normalizedPatient.includes(v) && !v.includes(normalizedPatient),
  );
}

export function matchedBiomarkers(patientBiomarkers: string[], candidate: TrialCandidate): string[] {
  const described = describedText(candidate);
  const tagged = [...candidate.biomarkers, described].join(' | ').toLowerCase();
  const inclusion =
    candidate.eligibilityCriteria.trim().length > 0
      ? inclusionSection(candidate.eligibilityCriteria).toLowerCase()
      : null;

  return patientBiomarkers.filter((marker) => {
    if (!isActionable(marker)) return false;
    const needle = marker.toLowerCase().trim();
    if (needle.length === 0) return false;
    // HER2-low (2026-12-03) is its own group: a match only where the trial
    // names it. Falling through to the gene rule below would count every
    // HER2-positive trial as a HER2-low match.
    if (/^(?:her2|erbb2)-low$/.test(needle)) {
      return namesHer2Low(tagged) || (inclusion !== null && namesHer2Low(inclusion));
    }
    if (tagged.includes(needle) && positivelyMentions(tagged, needle)) return true;

    const gene = needle.split(/[\s-]/)[0] ?? '';
    if (gene.length <= 2) return false;
    const variantPart = needle.slice(gene.length).trim();

    if (described.includes(gene)) {
      // Named in the trial's own title/conditions text, not just noisy
      // keyword tags -- trust that mention's own polarity, whatever it is,
      // and stop here. Falling through to the noisy-keyword-only rule below
      // would let "no eligibility text to check" override a negation this
      // trial's own title already showed ("KRAS Wild-Type Colorectal
      // Cancer") -- the bug this exact restructuring fixed.
      if (!positivelyMentions(described, gene)) return false;
      return !competingVariantMentioned(described, gene, variantPart, true);
    }

    if (!tagged.includes(gene)) return false;
    // Named only via the noisy keyword tags, nowhere in the title/conditions
    // text. Trust it when there is no eligibility text to check against;
    // otherwise require the trial's own inclusion criteria to actually name
    // the gene, without being negated, and without naming a different variant.
    if (inclusion === null) return true;
    if (!inclusion.includes(gene) || !positivelyMentions(inclusion, gene)) return false;
    return !competingVariantMentioned(inclusion, gene, variantPart);
  });
}

function biomarkerOverlap(profile: PatientProfile, candidate: TrialCandidate): boolean {
  return matchedBiomarkers(profile.biomarkers, candidate).length > 0;
}

/**
 * Structured demographic eligibility, the one part of the criteria the registry
 * exposes as data rather than prose. Absent bounds mean "not stated", which is
 * treated as eligible — never as a reason to drop.
 */
export function meetsDemographics(
  candidate: TrialCandidate,
  profile: PatientProfile,
): ExclusionReason | null {
  if (profile.age !== null) {
    if (candidate.minAgeYears !== null && profile.age < candidate.minAgeYears) return 'age_out_of_range';
    if (candidate.maxAgeYears !== null && profile.age > candidate.maxAgeYears) return 'age_out_of_range';
  }

  const sex = candidate.eligibleSex.toUpperCase();
  if (sex === 'FEMALE' && profile.biologicalSex === 'male') return 'sex_ineligible';
  if (sex === 'MALE' && profile.biologicalSex === 'female') return 'sex_ineligible';

  return null;
}

/**
 * A trial is relevant when it connects to this patient at all — through the
 * organ, or through a biomarker they actually have.
 *
 * Note what this deliberately does NOT do: it does not require the organ to
 * *match*. An NSCLC trial targeting KRAS G12D is relevant to a KRAS G12D
 * pancreatic patient in the sense that matters here — it is about their
 * mutation — and it is the organ lock's job, not retrieval's, to decide that the
 * organ is nonetheless disqualifying. Filtering it out here would mean the
 * safety gate never sees it, the drop would never be counted, and two separate
 * pieces of code would be making the same judgment with only one of them
 * tested for it.
 *
 * What it does remove is trials with no connection at all: a generic "advanced
 * solid tumors" protocol of an unrelated mechanism is not a match for everyone
 * who happens to have a solid tumor, even though it would enrol them.
 */
/** Tiers whose registry query searched by the patient's own cancer type. */
const CONDITION_TIERS = new Set<RetrievalTier>([
  'tier0_local',
  'tier0_local_condition',
  'tierA_national',
  'tierB_indication',
]);

/**
 * Basket trials that name the patient's cancer (Connor, 2026-10-12). Many
 * new-drug studies register only "Advanced Solid Tumors" as the condition
 * and list their cancer groups in keywords and inclusion criteria, so the
 * organ test below dropped them for exactly the patients they recruit
 * (SMP-3124LP lists "Squamous cell carcinoma of the anus" as a group).
 * Measured over 7 cancers' US searches: 163 dropped treatment trials had
 * keywords naming the cancer. Both must name it, so an any-solid-tumor
 * study whose keywords merely list target types (KIVU-107) stays out, as
 * do: keywords that are not cancers ("Pulmonary Embolism"); conditions that
 * name another organ or no cancer at all (an insomnia study); a required
 * marker in the title or conditions ("MTAP-deleted", "HER2-Positive"),
 * which the biomarker test below handles for patients who have it; and an
 * inclusion line that excludes the cancer ("except breast cancer") or only
 * mentions an organ ("adequate renal function"). The organ lock then sees
 * a pan-tumor trial, as before.
 */
const CANCER_WORD =
  /\b(?:cancers?|carcinomas?|adenocarcinomas?|neoplasms?|tumou?rs?|malignan\w*|sarcomas?|lymphomas?|nsclc|sclc|hnscc|scchn|crc|tnbc|pdac|mscca)\b/i;
const MARKER_GATED =
  /\b(?:mutat\w*|mutant|alterations?|amplif\w*|fusions?|delet\w*|rearrang\w*|harbou?r\w*|overexpress\w*|deficien\w*)\b|\b[a-z0-9]{2,}[- ](?:positive|negative|low|high|deleted|mutant|mutated)\b/i;
const EXCLUDING = /\b(?:except|excluding|other than|not including|history of)\b/i;
/** This only restores treatment studies. Found on the first real-trial run:
 *  a screening-outreach study (NCT05524480) and a weight study for cancer
 *  patients (NCT06937177), both registered as TREATMENT. */
const NOT_CANCER_TREATMENT =
  /\b(?:screening|prevent\w*|vaccination|implementation|survivorship|quality of life|body weight|cachexia|insomnia|fatigue|fistulas?)\b/i;

const sharesOrgan = (text: string, organs: Set<OrganKey>) => [...organsIn(text)].some((organ) => organs.has(organ));

function basketNamesCancer(candidate: TrialCandidate, patientOrgans: Set<OrganKey>): boolean {
  const conditions = candidate.conditions.join(' | ');
  if (organsIn(conditions).size > 0) return false;
  if (!candidate.conditions.some(isPanTumorCondition) && !CANCER_WORD.test(conditions)) return false;
  if (MARKER_GATED.test(`${candidate.title} | ${conditions}`)) return false;
  if (NOT_CANCER_TREATMENT.test(`${candidate.title} | ${conditions}`)) return false;
  if (!candidate.biomarkers.some((keyword) => CANCER_WORD.test(keyword) && sharesOrgan(keyword, patientOrgans))) return false;
  if (!/inclusion criteria/i.test(candidate.eligibilityCriteria)) return false;
  return inclusionSection(candidate.eligibilityCriteria)
    .split(/\n|;/)
    .some((line) => CANCER_WORD.test(line) && !EXCLUDING.test(line) && sharesOrgan(line, patientOrgans));
}

export function isRelevant(candidate: TrialCandidate, profile: PatientProfile): boolean {
  const patientOrgans = organsIn(profile.cancerType);

  // A cancer type the organ profiles do not cover used to reach the organ
  // check below with nothing to compare, so every trial was discarded unless a
  // biomarker overlapped — "No trials found" for patients the registry had
  // plenty for. For those, trust the registry's own condition search, which
  // already matched the typed diagnosis (with synonyms) to return the trial.
  // Results for these patients carry the organ-check-could-not-run warning.
  if (patientOrgans.size === 0) {
    return candidate.tiers.some((tier) => CONDITION_TIERS.has(tier)) || biomarkerOverlap(profile, candidate);
  }

  const trialOrgans = organsIn(candidate.conditions.join(' | '));

  if ([...trialOrgans].some((organ) => patientOrgans.has(organ))) return true;
  if (basketNamesCancer(candidate, patientOrgans)) return true;
  return biomarkerOverlap(profile, candidate);
}

export function evaluateRelevance(
  candidate: TrialCandidate,
  profile: PatientProfile,
): RelevanceVerdict {
  if (NON_TREATMENT_PURPOSES.has(candidate.primaryPurpose) || isMistaggedNonTreatment(candidate)) {
    return { keep: false, reason: 'non_treatment_purpose' };
  }
  if (candidate.studyType === 'OBSERVATIONAL') {
    // Natural-history and registry studies are real research but are not
    // treatment options; showing them among "trials worth asking about" dilutes
    // the list. One line to revisit if that framing changes.
    return { keep: false, reason: 'observational' };
  }

  const demographic = meetsDemographics(candidate, profile);
  if (demographic) return { keep: false, reason: demographic };

  if (!isRelevant(candidate, profile)) return { keep: false, reason: 'not_relevant' };

  return { keep: true, reason: null };
}
