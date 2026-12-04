/**
 * Extraction of clinically necessary values, run on the original text *before*
 * redaction strips the source lines. Design doc §4, "extraction-first".
 *
 * Guiding rule throughout: **blank beats wrong.** A field left empty prompts the
 * user to fill it in; a field confidently pre-filled with the wrong value is
 * carried silently into matching. That asymmetry is sharpest for cancer type,
 * which the organ lock (§6 Layer 4) anchors to — a wrong cancer type there does
 * not merely degrade results, it filters out every correct trial while still
 * showing a confident-looking result set. So every extractor below returns null
 * on ambiguity rather than picking the most likely candidate.
 */

import type { BiologicalSex, ExtractedDemographics, HealthFindings, PatientRelationship } from '@/types';
import { COUNTRIES } from '@/data/countries';
import { DIAGNOSIS_HEADERS } from './labels';
import type { OrganKey } from '@/lib/gates/organProfiles';

const MAX_PLAUSIBLE_AGE = 120;

/**
 * Everyday wording (Connor, 2026-10-12): "my mom ... she is 67", "my dad is
 * 66", "My husband (62)", "58 yo woman" left age and sex blank, including
 * the site's own example text. The hard part is the wrong person: the
 * writer ("I'm 41 and my mom..."), a relative who is only mentioned ("my
 * husband found this site"), a doctor called "he", and numbers that are not
 * ages ("6 months out", "3 cycles into"). A relative is the patient only
 * when the text says they have the cancer; the writer's own age counts only
 * when no relative is; anything still conflicting stays blank.
 */
const FEMALE_RELATIVES = ['mom', 'mother', 'mum', 'wife', 'sister', 'daughter', 'grandma', 'grandmother', 'aunt', 'girlfriend', 'niece'];
const MALE_RELATIVES = ['dad', 'father', 'husband', 'brother', 'son', 'grandpa', 'grandfather', 'uncle', 'boyfriend', 'nephew'];
const RELATIVE_WORD = [...FEMALE_RELATIVES, ...MALE_RELATIVES, 'partner', 'friend', 'spouse', 'parent', 'child'].join('|');
/** "my mom has", "my husband (62) was diagnosed", "my wife, 58,": the relative is the one with cancer. */
const PATIENT_RELATIVE = new RegExp(
  String.raw`\bmy\s+(${RELATIVE_WORD})\b(?=[\s,(]*(?:\d{1,3}\b[\s,)]*)?(?:is\s+\d|has|had|have|was\s+(?:just\s+)?diagnosed|is\s+(?:being\s+treated|fighting|battling)|got|just\s+(?:got|found\s+out)|with\b|\d))`,
  'gi',
);
const NOT_AN_AGE = String.raw`(?!\s*(?:%|['’"]|ft\b|feet|cm|mm|weeks?|months?|days?|cycles?|lines?|rounds?|doses?|years?\s+(?:out|post|since|ago|after|from)|\+))`;
const THIRD_PERSON_AGE = new RegExp(String.raw`\b(she|he)\s*(?:is|'s|’s)\s+(\d{1,3})\b${NOT_AN_AGE}`, 'gi');
const RELATIVE_AGE = new RegExp(String.raw`\bmy\s+(?:${RELATIVE_WORD})\b\s*(?:,|\(|is|who\s+is)\s*(\d{1,3})\b${NOT_AN_AGE}`, 'gi');
const YO_AGE = new RegExp(String.raw`\b(\d{1,3})\s*(?:yo|y\/o|y\.o\.?)(?![a-z])`, 'gi');
const FIRST_PERSON_AGE = new RegExp(String.raw`\bI(?:'m|’m|\s+am)\s+(\d{1,3})\b${NOT_AN_AGE}`, 'gi');

function patientRelatives(text: string): Set<string> {
  return new Set([...text.matchAll(PATIENT_RELATIVE)].map((m) => (m[1] ?? '').toLowerCase()));
}

function casualAge(text: string): number | null {
  const plausible = (n: number) => n > 0 && n <= MAX_PLAUSIBLE_AGE;
  const relativeIsPatient = patientRelatives(text).size > 0;
  const ages = new Set<number>();
  for (const pattern of [THIRD_PERSON_AGE, RELATIVE_AGE, YO_AGE]) {
    for (const m of text.matchAll(pattern)) ages.add(Number(m[m.length - 1]));
  }
  if (!relativeIsPatient) for (const m of text.matchAll(FIRST_PERSON_AGE)) ages.add(Number(m[1]));
  const valid = [...ages].filter(plausible);
  return valid.length === 1 ? (valid[0] ?? null) : null;
}

function casualSex(text: string): BiologicalSex | null {
  const relatives = patientRelatives(text);
  const sexes = new Set<BiologicalSex>();
  for (const r of relatives) {
    if (FEMALE_RELATIVES.includes(r)) sexes.add('female');
    else if (MALE_RELATIVES.includes(r)) sexes.add('male');
    else return null; // "my partner" says nothing about sex
  }
  // Only the pronoun that states the age ("she is 67"), never a stray "he"
  // that could be the doctor.
  for (const m of text.matchAll(THIRD_PERSON_AGE)) sexes.add((m[1] ?? '').toLowerCase() === 'she' ? 'female' : 'male');
  const yo = /\b\d{1,3}\s*(?:yo|y\/o|y\.o\.?)\s+(woman|female|man|male)\b/i.exec(text)?.[1]?.toLowerCase();
  if (yo) sexes.add(yo === 'woman' || yo === 'female' ? 'female' : 'male');
  return sexes.size === 1 ? ([...sexes][0] ?? null) : null;
}

/**
 * Who is writing, for the form's "Who is this for?" (Connor, 2026-10-12),
 * by the same test as age and sex: a relative counts only when the text
 * says they have the cancer, so "my husband found this site" stays null
 * (the form's default, Self). It is not sent anywhere or used in matching.
 */
export function extractRelationship(text: string): PatientRelationship | null {
  if (/\bmy\s+patient\b/i.test(text)) return 'clinician';
  const relatives = [...patientRelatives(text)];
  if (relatives.length === 0) return null;
  if (relatives.every((r) => r === 'friend')) return 'caregiver';
  if (relatives.includes('friend')) return null;
  return 'family_member';
}

export function extractAge(text: string): number | null {
  const patterns = [
    /\(\s*age\s*[:\s]\s*(\d{1,3})\s*\)/i,
    /\bage\s*[:\s]\s*(\d{1,3})\b/i,
    /\b(\d{1,3})[\s-]*(?:year|yr)s?[\s-]*old\b/i,
    /\baged\s+(\d{1,3})\b/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    const captured = match?.[1];
    if (!captured) continue;
    const age = Number.parseInt(captured, 10);
    if (age > 0 && age <= MAX_PLAUSIBLE_AGE) return age;
  }
  return casualAge(text);
}

export function extractBiologicalSex(text: string): BiologicalSex | null {
  const labelled = /\b(?:sex|gender)\s*[:\s]\s*(female|male|f|m)\b/i.exec(text);
  const labelledValue = labelled?.[1]?.toLowerCase();
  if (labelledValue) {
    if (labelledValue === 'f' || labelledValue === 'female') return 'female';
    if (labelledValue === 'm' || labelledValue === 'male') return 'male';
  }

  const narrative = /\b\d{1,3}[\s-]*(?:year|yr)s?[\s-]*old\s+(female|male|woman|man)\b/i.exec(text);
  const narrativeValue = narrative?.[1]?.toLowerCase();
  if (narrativeValue) {
    return narrativeValue === 'female' || narrativeValue === 'woman' ? 'female' : 'male';
  }

  // "Aged 59, male." — the Australian report's phrasing.
  const aged = /\baged\s+\d{1,3}\s*,\s*(female|male)\b/i.exec(text);
  const agedValue = aged?.[1]?.toLowerCase();
  if (agedValue) return agedValue === 'female' ? 'female' : 'male';

  return casualSex(text);
}

/**
 * Every stage named, not just the first (found 2026-10-12): a report that
 * tells the history ("Stage IIA in 2019. Now Stage IV") came out Stage IIA,
 * and the stage gate then treated a metastatic patient as early-stage.
 * Stages in a clause marked as history are set aside; whatever conflict is
 * left gives blank, never a guess. "Stage 4" counts too (the site's own
 * example text), but not another condition's stage ("Stage 3 chronic
 * kidney disease") or a study's ("Stage 2 of the study").
 */
const NOT_CANCER_STAGE = String.raw`(?!\s*(?:of\b|chronic|ckd\b|kidney|renal\s+disease|hypertension|pressure|sleep|labou?r))`;
const STAGE_MENTION = new RegExp(String.raw`\bstage\s+(IV|III|II|I|[1-4])\s?([ABC])?\b${NOT_CANCER_STAGE}`, 'gi');
const ARABIC_TO_ROMAN: Record<string, string> = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV' };
const HISTORICAL_CLAUSE =
  /\b(?:originally|initially|previously|prior|formerly|history|at\s+(?:initial\s+)?diagnosis|in\s+(?:19|20)\d\d)\b|\((?:19|20)\d\d\)/i;

function romanStage(text: string): string | null {
  const mentions: Array<{ numeral: string; letter: string; historical: boolean }> = [];
  for (const clause of text.split(/[.;\n,]/)) {
    const historical = HISTORICAL_CLAUSE.test(clause);
    for (const match of clause.matchAll(STAGE_MENTION)) {
      const raw = (match[1] ?? '').toUpperCase();
      mentions.push({ numeral: ARABIC_TO_ROMAN[raw] ?? raw, letter: (match[2] ?? '').toUpperCase(), historical });
    }
  }
  const current = mentions.filter((m) => !m.historical);
  const pick = current.length > 0 ? current : mentions;
  const numerals = new Set(pick.map((m) => m.numeral));
  if (numerals.size !== 1) return null;
  // "Stage III ... Stage IIIB" is one stage, said generally then exactly.
  const letters = new Set(pick.map((m) => m.letter).filter(Boolean));
  if (letters.size > 1) return null;
  return `Stage ${[...numerals][0]}${[...letters][0] ?? ''}`;
}

export function extractStage(text: string): string | null {
  if (STAGE_MENTION.test(text)) {
    STAGE_MENTION.lastIndex = 0;
    return romanStage(text);
  }

  const tnm = /\bp?T(\d|is|X)[a-c]?\s*N(\d|X)[a-c]?\s*M(\d|X)\b/i.exec(text);
  if (tnm) return tnm[0].toUpperCase();

  return null;
}

/** Histology-bearing phrases only. Bare organ mentions are excluded deliberately:
 *  "hepatic metastases" names a site of spread, not a primary diagnosis. */
const CANCER_PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/invasive ductal carcinoma/i, 'Invasive Ductal Carcinoma (Breast)'],
  [/invasive lobular carcinoma/i, 'Invasive Lobular Carcinoma (Breast)'],
  [/triple[- ]negative breast cancer/i, 'Triple-Negative Breast Cancer'],
  [/ductal carcinoma in situ/i, 'Ductal Carcinoma In Situ (Breast)'],
  [/pancreatic ductal adenocarcinoma/i, 'Pancreatic Ductal Adenocarcinoma'],
  [/adenocarcinoma of the pancreas/i, 'Pancreatic Ductal Adenocarcinoma'],
  [/non[- ]small cell lung (?:carcinoma|cancer)/i, 'Non-Small Cell Lung Cancer'],
  // Lookbehind is load-bearing: "non-small cell lung carcinoma" contains "small
  // cell lung carcinoma", so without it every NSCLC report matches two distinct
  // cancer types and the ambiguity rule discards both.
  [/(?<!non[- ])small cell lung (?:carcinoma|cancer)/i, 'Small Cell Lung Cancer'],
  [/lung adenocarcinoma/i, 'Non-Small Cell Lung Cancer'],
  [/adenocarcinoma of the colon/i, 'Colorectal Adenocarcinoma'],
  [/colonic adenocarcinoma/i, 'Colorectal Adenocarcinoma'],
  [/colorectal adenocarcinoma/i, 'Colorectal Adenocarcinoma'],
  [/rectal adenocarcinoma/i, 'Colorectal Adenocarcinoma'],
  // The everyday word order, as people type it (beta profiles, 2026-10-08).
  [/colon adenocarcinoma/i, 'Colorectal Adenocarcinoma'],
  [/gastric adenocarcinoma/i, 'Gastric Adenocarcinoma'],
  [/adenocarcinoma of the stomach/i, 'Gastric Adenocarcinoma'],
  [/prostatic adenocarcinoma/i, 'Prostate Adenocarcinoma'],
  [/adenocarcinoma of the prostate/i, 'Prostate Adenocarcinoma'],
  [/prostate adenocarcinoma/i, 'Prostate Adenocarcinoma'],
  [/high[- ]grade serous (?:ovarian )?carcinoma/i, 'High-Grade Serous Ovarian Carcinoma'],
  // Lookbehind for the same reason as small cell lung above: "high-grade
  // serous ovarian carcinoma", the most common way ovarian cancer is
  // written, also contains "ovarian carcinoma", and two matches made the
  // ambiguity rule return nothing (found 2026-10-08).
  [/(?<!serous )ovarian carcinoma/i, 'Ovarian Carcinoma'],
  [/cutaneous melanoma/i, 'Cutaneous Melanoma'],
  [/uveal melanoma/i, 'Uveal Melanoma'],
  [/malignant melanoma/i, 'Melanoma'],
  [/renal cell carcinoma/i, 'Renal Cell Carcinoma'],
  [/urothelial carcinoma/i, 'Urothelial Carcinoma'],
  [/hepatocellular carcinoma/i, 'Hepatocellular Carcinoma'],
  [/cholangiocarcinoma/i, 'Cholangiocarcinoma'],
  [/glioblastoma/i, 'Glioblastoma'],
  [/astrocytoma/i, 'Astrocytoma'],
  [/acute myeloid leukemia|acute myeloid leukaemia/i, 'Acute Myeloid Leukemia'],
  [/chronic lymphocytic leukemia|chronic lymphocytic leukaemia/i, 'Chronic Lymphocytic Leukemia'],
  [/multiple myeloma/i, 'Multiple Myeloma'],
  [/diffuse large b[- ]cell lymphoma/i, 'Diffuse Large B-Cell Lymphoma'],
  [/follicular lymphoma/i, 'Follicular Lymphoma'],
  [/anal (?:canal |margin )?squamous cell carcinoma|squamous cell carcinoma of the (?:anus|anal (?:canal|margin))/i,
    'Anal Squamous Cell Carcinoma'],
  // Co-occurrence-requiring, same shape as the CNS/TBI overmatch fix: "head
  // and neck" alone is a site, not a histology, and the two words can be up
  // to ~40 characters apart in real phrasing ("Head and neck cancer
  // (squamous cell)"), so a simple concatenated phrase would miss it.
  [/head\s*(?:and|&)\s*neck.{0,40}squamous|squamous.{0,40}head\s*(?:and|&)\s*neck|hnscc/i,
    'Head and Neck Squamous Cell Carcinoma'],
];

const SECTION_HEADER = /^[A-Z][A-Z0-9\s&()/,.'-]{3,}:?\s*$/;

/**
 * A specimen label inside the diagnosis — "A. LIVER, SEGMENT 6, CORE NEEDLE
 * BIOPSY:" or "PART 1:" — not the start of a new section. Most US surgical
 * pathology reports open each diagnosis this way, in capitals, which the
 * section-header test alone mistook for the next section: the diagnosis block
 * came back empty and the cancer type was never found.
 */
const PART_DESIGNATOR = /^(?:[A-Z]|\d{1,2})[.)]\s+\S|^PART\s+[A-Z0-9]+\b/i;

/**
 * Capitalized lines that are the diagnosis itself: a site-and-procedure line
 * ("PANCREAS, BODY, CORE BIOPSY:") or diagnosis text written in capitals
 * ("METASTATIC ADENOCARCINOMA"). Real section headings — IMMUNOHISTOCHEMISTRY,
 * COMMENT, GROSS DESCRIPTION — contain none of these words, so they still end
 * the block.
 */
const DIAGNOSIS_CONTENT =
  /\b(?:biops(?:y|ies)|resection|excision|aspirat(?:e|ion)|fna|core|needle|whipple|\w+ectomy|curettage|\w*carcinoma|\w*sarcoma|\w*blastoma|lymphoma|leuka?emia|melanoma|myeloma|neoplasm|malignan\w*|metastatic|differentiated|consistent with|negative for|positive for|benign|dysplasia|invasive)\b/i;

function endsDiagnosisSection(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.length > 0 &&
    SECTION_HEADER.test(trimmed) &&
    !PART_DESIGNATOR.test(trimmed) &&
    !DIAGNOSIS_CONTENT.test(trimmed)
  );
}

/**
 * Text of the diagnosis block, or null when the report has no such section —
 * or has one with nothing in it, so callers fall back to the whole report
 * rather than searching an empty string.
 */
export function findDiagnosisSection(text: string): string | null {
  const lines = text.split(/\r?\n/);
  const startIndex = lines.findIndex((line) =>
    DIAGNOSIS_HEADERS.some((header) => new RegExp(`^\\s*${header}\\s*:?\\s*$`, 'i').test(line)),
  );
  if (startIndex === -1) return null;

  const body: string[] = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line === undefined) break;
    if (endsDiagnosisSection(line)) break;
    body.push(line);
  }
  const section = body.join('\n').trim();
  return section.length > 0 ? section : null;
}

/**
 * Returns null when zero or more than one distinct cancer type matches.
 * Ambiguity here is common and benign — a metastatic report names several sites
 * — but resolving it by guessing is not, for the reason given at the top of this
 * file.
 */
/**
 * Lay phrasing for the same organs CANCER_PHRASES already covers, tried only
 * when nothing in that precise-terminology list matched.
 *
 * Deliberately mapped to a generic label ("Pancreatic Cancer"), never to the
 * more specific subtype CANCER_PHRASES would use ("Pancreatic Ductal
 * Adenocarcinoma") — even though ductal adenocarcinoma is the most common
 * pancreatic cancer by far, "pancreatic cancer" alone does not say that, and
 * asserting a subtype the patient never stated is the same overreach §4.2
 * already rules out for a cancer type the extractor cannot confidently
 * determine at all. A generic label still drives retrieval and the organ lock
 * correctly (both match on the organ word, not the exact canonical string).
 */
//
// Keyed by organ so the compiler refuses a cancer type the search form offers
// (CANONICAL_ORGAN_LABEL) with no phrase here. It was a separate hand-kept
// list, and 10 of the form's 28 types had fallen out of it: "my mom has
// thyroid cancer" came out blank (found 2026-10-17). Labels already in use
// were kept as they were, since the label also feeds the registry query.
const GENERIC_CANCER_PHRASES: Record<OrganKey, readonly [RegExp, string]> = {
  breast: [/breast cancer/i, 'Breast Cancer'],
  pancreatic: [/pancreatic cancer/i, 'Pancreatic Cancer'],
  lung: [/lung cancer/i, 'Lung Cancer'],
  colorectal: [/(?:colon|colorectal|rectal) cancer/i, 'Colorectal Cancer'],
  gastric: [/(?:stomach|gastric) cancer/i, 'Gastric Cancer'],
  prostate: [/prostate cancer/i, 'Prostate Cancer'],
  ovarian: [/ovarian cancer/i, 'Ovarian Cancer'],
  // Not "non-melanoma skin cancer", which names the opposite.
  melanoma: [/(?<!non-?\s?)melanoma/i, 'Melanoma'],
  renal: [/(?:kidney|renal) cancer/i, 'Renal Cancer'],
  // Not "gallbladder cancer" or "gall bladder cancer", which read as Bladder
  // Cancer (found 2026-10-17; ClinicalTrials.gov uses both spellings).
  bladder: [/(?<!gall\s?)bladder cancer/i, 'Bladder Cancer'],
  // The abbreviations matter beside MDS: "AML arising from MDS" read as MDS
  // alone. With AML read too, two types match and the field stays blank.
  leukemia: [/[Ll]euka?emia|LEUKA?EMIA|\b(?:AML|CML|CLL)\b/, 'Leukemia'],
  cns: [/brain (?:tumor|tumour|cancer)/i, 'Brain Cancer'],
  liver: [/liver cancer/i, 'Liver Cancer'],
  head_neck: [/head\s*(?:and|&)\s*neck cancer/i, 'Head and Neck Cancer'],
  // Had no entry at all, so any lymphoma or sarcoma came out blank.
  lymphoma: [/lymphoma/i, 'Lymphoma'],
  sarcoma: [/sarcoma/i, 'Sarcoma'],
  // Had no entry either (2026-10-12). Needs "cancer"/"carcinoma" beside it:
  // "anal fistula" in a history section is not a diagnosis.
  anal: [/\banal (?:canal )?(?:cancer|carcinoma)|cancer of the anus/i, 'Anal Cancer'],
  // The ten below were added 2026-10-17, as generic labels only. A specific
  // form ("endometrial carcinoma") would go in CANCER_PHRASES, which wins over
  // this list: "history of endometrial carcinoma, now colon cancer" would then
  // read as endometrial instead of blank. Of 2,221 recruiting trials' text,
  // such phrases also outranked the real subject in multi-cancer lists.
  // Each needs a cancer word beside the
  // organ word, for the same reason as anal: "cervical lymph nodes" are in
  // the neck, "thyroid" alone is a gland, "uterine leiomyosarcoma" is a
  // sarcoma, and "gastroesophageal junction" sits between two organs, so it
  // is left blank rather than guessed.
  myeloma: [/\bmyeloma\b/i, 'Multiple Myeloma'],
  mds: [/\b(?:[Mm]yelodysplas(?:tic|ia)|MYELODYSPLAS(?:TIC|IA)|MDS)\b/, 'Myelodysplastic Syndrome (MDS)'],
  biliary: [
    /bile duct (?:cancer|carcinoma)|biliary (?:tract )?(?:cancer|carcinoma)|gall ?bladder (?:cancer|carcinoma)|cancer of the (?:bile ducts?|gall ?bladder)/i,
    'Bile Duct (Biliary) Cancer',
  ],
  thyroid: [/thyroid (?:cancer|carcinoma)|(?:papillary|follicular|medullary|anaplastic) thyroid|cancer of the thyroid/i, 'Thyroid Cancer'],
  uterine: [
    /endometrial (?:cancer|carcinoma|adenocarcinoma)|uterine (?:cancer|carcinoma|serous carcinoma)|cancer of the (?:uterus|endometrium)/i,
    'Uterine (Endometrial) Cancer',
  ],
  cervical: [/cervical (?:cancer|carcinoma|adenocarcinoma)|(?:cancer|carcinoma) of the (?:uterine )?cervix/i, 'Cervical Cancer'],
  esophageal: [
    /\bo?esophageal (?:cancer|carcinoma|adenocarcinoma|squamous cell carcinoma)|(?:cancer|carcinoma|adenocarcinoma) of the o?esophagus/i,
    'Esophageal Cancer',
  ],
  mesothelioma: [/mesothelioma/i, 'Mesothelioma'],
  neuroendocrine: [/neuroendocrine (?:tumou?rs?|carcinoma|cancer|neoplasm)|carcinoid/i, 'Neuroendocrine Tumor'],
  testicular: [
    /testicular (?:cancer|carcinoma|germ cell|tumou?r)|\b(?:non-?)?seminoma|germ cell tumou?r of the testis|cancer of the testi(?:s|cle)/i,
    'Testicular Cancer',
  ],
  skin: [
    /skin cancer|basal cell carcinoma|cutaneous squamous cell carcinoma|squamous cell carcinoma of the skin|merkel cell carcinoma/i,
    'Skin Cancer',
  ],
};

/**
 * A cancer named only to be ruled out is not a diagnosis (2026-10-12,
 * report library): "Lymph node biopsy to rule out lymphoma. Reactive
 * lymphoid hyperplasia. No evidence of lymphoma." read as Lymphoma. Each
 * span from a ruling-out phrase to the end of its clause is dropped before
 * matching, so "Invasive ductal carcinoma, no evidence of lymphovascular
 * invasion" keeps its diagnosis.
 */
const RULED_OUT =
  /\b(?:rul(?:e|ed|ing)\s+out|r\/o|to\s+exclude|no\s+(?:evidence|signs?)\s+of|negative\s+for|free\s+of|without\s+evidence\s+of)\b[^.;,\n]*/gi;

export function extractCancerType(text: string): string | null {
  const scope = (findDiagnosisSection(text) ?? text).replace(RULED_OUT, ' ');
  const matches = new Set<string>();

  for (const [pattern, canonical] of CANCER_PHRASES) {
    if (pattern.test(scope)) matches.add(canonical);
  }

  if (matches.size === 1) return [...matches][0] ?? null;
  if (matches.size > 1) return null;

  const generic = new Set<string>();
  for (const [pattern, canonical] of Object.values(GENERIC_CANCER_PHRASES)) {
    if (pattern.test(scope)) generic.add(canonical);
  }
  // "Melanoma skin cancer" is one diagnosis, not two: melanoma is the more
  // specific of the pair, and the search for it is the one that fits.
  if (generic.has('Melanoma')) generic.delete('Skin Cancer');

  if (generic.size !== 1) return null;
  return [...generic][0] ?? null;
}

export const NEGATIVE_RESULT =
  /\b(?:wild[- ]?type|negative|not detected|no fusion|no rearrangement|no pathogenic|absent|retained|loss of expression|normal)\b/i;
export const POSITIVE_RESULT =
  /\b(?:positive|detected|mutation|mutated|amplified|amplification|high expression|pathogenic variant|deletion|insertion|fusion|rearrangement|loss)\b/i;

export const GENES = [
  'KRAS', 'NRAS', 'HRAS', 'TP53', 'EGFR', 'ALK', 'ROS1', 'BRAF', 'PIK3CA', 'PTEN',
  'BRCA1', 'BRCA2', 'PALB2', 'ATM', 'CDKN2A', 'SMAD4', 'HER2', 'ERBB2', 'MET', 'RET',
  'NTRK1', 'NTRK2', 'NTRK3', 'FLT3', 'NPM1', 'IDH1', 'IDH2', 'MGMT', 'VHL', 'PBRM1',
  'FGFR2', 'FGFR3', 'ESR1', 'MLH1', 'MSH2', 'MSH6', 'PMS2',
];

/** Short-form protein change, e.g. G12D, V600E, L858R. */
const SHORT_VARIANT = /\b([A-Z]\d{1,4}[A-Z])\b/;
const HGVS_VARIANT = /\b(p\.[A-Za-z0-9*]+)/;
const EXON_VARIANT = /\b(exon\s+\d+\s+(?:deletion|insertion|skipping))/i;

function describeVariant(line: string): string | null {
  const short = SHORT_VARIANT.exec(line)?.[1];
  if (short) return short;
  const exon = EXON_VARIANT.exec(line)?.[1];
  if (exon) return exon.replace(/\s+/g, ' ').toLowerCase();
  const hgvs = HGVS_VARIANT.exec(line)?.[1];
  if (hgvs) return hgvs;
  if (/\bfusion\b/i.test(line)) return 'fusion';
  if (/\bamplif/i.test(line)) return 'amplification';
  if (/\bloss\b|homozygous deletion/i.test(line)) return 'loss';
  return null;
}

/**
 * Only positive findings are returned. A negative result reported as a
 * biomarker would drive matching toward trials the patient is ineligible for —
 * reporting "HER2" from a line reading `HER2 (IHC): NEGATIVE (Score 0)` is worse
 * than reporting nothing.
 */
/**
 * A structured report puts one marker per line ("- BRCA1: PATHOGENIC VARIANT
 * DETECTED"), so a whole-line positive/negative check was enough. Free text
 * does not: "triple-negative, BRCA1-positive" is one sentence, and a
 * whole-line check read the word "negative" anywhere on the line as covering
 * every gene on it, so BRCA1-positive was silently dropped along with the
 * receptor status it had nothing to do with. Splitting on commas and
 * semicolons first scopes each check to the clause that actually contains
 * it, without changing anything for a line that was already one clause.
 */
function splitClauses(line: string): string[] {
  // Sentence ends too (a period, then a space and a capital): "HER2
  // negative. BRCA1 mutation." is two findings, and as one clause the
  // "negative" erased BRCA1 (found 2026-10-08, biomarkerSentences.test.ts).
  // Needs the space and capital, so "p.G12D" and "12.5%" stay whole.
  return line
    .split(/[,;]|(?<=\.)\s+(?=[A-Z(])/)
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
}

/**
 * Breast hormone-receptor and HER2 status (Connor, 2026-10-12). ER and PR
 * were never read at all, and "HER2 negative" was dropped like any negative
 * gene result, so the most common breast subtype (HR+/HER2-) reached
 * matching with no subtype. Each receptor takes only the result written
 * right after it ("ER+/PR-/HER2-"; "Oestrogen Receptor (ER): NEGATIVE"),
 * never one belonging to the next receptor, and only when a result is
 * actually stated: "ER and PR testing pending" gives nothing (blank beats
 * wrong). Labels end in -positive/-negative so the biomarker matcher's
 * "negative is not a target" rule applies to them unchanged.
 */
const NOT_ANOTHER_RECEPTOR = String.raw`(?:(?!\b(?:ER|PR|HR|HER2|ERBB2)\b|positive|\bpos\b|\+)[^,;\n])`;
const POLARITY = String.raw`(positive|\bpos\b|\+|negative|\bneg\b|-(?![\w]))`;
const RECEPTORS: ReadonlyArray<readonly [RegExp, string]> = [
  [new RegExp(String.raw`(?:\bER\b|\bo?estrogen\s+receptors?(?:\s*\(ER\))?)(?:\s*\/\s*PR\b)?${NOT_ANOTHER_RECEPTOR}{0,25}?${POLARITY}`, 'gi'), 'ER'],
  [new RegExp(String.raw`(?:\bPR\b|\bprogesterone\s+receptors?(?:\s*\(PR\))?)${NOT_ANOTHER_RECEPTOR}{0,25}?${POLARITY}`, 'gi'), 'PR'],
  [new RegExp(String.raw`(?:\bHR\b|\bhormone[\s-]+receptors?)${NOT_ANOTHER_RECEPTOR}{0,15}?${POLARITY}`, 'gi'), 'HR'],
];
const HER2_NEGATIVE = new RegExp(
  String.raw`\b(?:HER2|ERBB2)(?:\s*\/\s*neu)?(?:\s*\([^)]*\))?${NOT_ANOTHER_RECEPTOR}{0,20}?(negative|\bneg\b|-(?![\w]))`,
  'i',
);
// "ER/PR positive" states both; the ER pattern above stops before "PR". So
// does "ER and PR positive" (found 2026-10-29: only PR-positive was read),
// "ER & PR", "PR and ER", and "estrogen and progesterone receptor positive". The result
// must follow the pair directly: "ER positive and PR negative" is two
// results and is read by the patterns above.
const ER_PR_TOGETHER =
  /(?:\bER\s*(?:\/|&|\band\b)\s*PR\b|\bPR\s*(?:\/|&|\band\b)\s*ER\b|\bo?estrogen\s+(?:and|&|\/)\s+progesterone(?:\s+receptors?)?\b)[^,;\n]{0,20}?(positive|\bpos\b|\+|negative|\bneg\b)/i;

/**
 * ER-low (Connor, 2026-10-12): ER in 1-10% of cells is reported as its own
 * "low positive" band. These tumors often behave like triple-negative, and
 * about 65 of 291 recruiting triple-negative trials define TNBC to include
 * them (ER < 10%, "HR-low"), so reading them as plain ER-positive hid every
 * triple-negative-only trial from them (receptorStatus.ts). A stated
 * percentage decides; without one, "low" or "weak" in the result does. An
 * Allred score alone stays ER-positive, as before: it does not map cleanly
 * to the band. ER and HR only; there is no formal PR-low band.
 */
const STATED_LOW = /\b(ER|HR)[\s-]+low\b(?![\s-]+(?:risk|grade))/gi;
/**
 * HER2-low (Muse, 2026-12-03): "HER2-low", "HER2 low", "low HER2". A
 * distinct group since trastuzumab deruxtecan, with trials of its own. It is
 * also HER2-negative by the ASCO/CAP definition (IHC 1+, or 2+ with ISH not
 * amplified), so the patient keeps every HER2-negative trial too. Not
 * "HER2-ultralow" (IHC 0 with faint staining) and not "not HER2-low".
 */
const STATED_HER2_LOW = /(?<!\bnot\s|\bnon[-\s]?)\b(?:(?:HER2|ERBB2)(?:\s*\/\s*neu)?[\s-]+low\b(?![\s-]+(?:risk|grade))|low\s+HER2\b)/i;
const LOW_WORD = /\blow\b|\bweak(?:ly)?\b(?!\s+to\b)/i;
const PERCENT = /(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*%/g;

/** The rest of this receptor's own result: up to the end of the clause, a
 *  comma outside parentheses ("(5%, weak)" stays whole), or the next
 *  marker, so "ER positive, Ki-67 8%" never borrows Ki-67's percentage. */
function resultTail(text: string, from: number): string {
  let tail = text.slice(from, from + 40).split(/[;\n]|\.\s|\b(?:PR|HER2|ERBB2|HR|Ki-?67|progesterone)\b/i)[0] ?? '';
  let depth = 0;
  for (let i = 0; i < tail.length; i += 1) {
    if (tail[i] === '(') depth += 1;
    else if (tail[i] === ')') depth = Math.max(0, depth - 1);
    else if (tail[i] === ',' && depth === 0) { tail = tail.slice(0, i); break; }
  }
  return tail;
}

/**
 * HER2 written only as an IHC score (found 2026-10-12): "HER2 IHC 3+" gave
 * no HER2 and "HER2 IHC 1+" no HER2-negative, so a triple-negative report
 * written that way was not triple-negative. Standard scoring: 0 and 1+ are
 * negative, 3+ positive, 2+ whatever the ISH/FISH result says, and blank
 * while it is pending or unstated. A bare "HER2 0" (no IHC, score or "+")
 * is not read; nor is a score past the next marker ("HER2 pending. ER IHC
 * 3+"). A score that disagrees with a stated word leaves HER2 blank.
 */
const HER2_MENTION = /\b(?:HER2|ERBB2)(?:\s*\/\s*neu)?\b/gi;
const IHC_SCORE = /(?:\bIHC\b|\bscore\b)\D{0,12}?\b([0-3])\b\s*(\+)?|\b([0-3])\s*\+/i;
const ISH_RESULT = /\b(?:FISH|ISH|SISH|CISH|DISH)\b[^;\n]{0,25}?\b(not\s+amplified|non-?amplified|negative|amplified|positive)\b/i;

function her2FromScore(text: string): { verdict: 'HER2' | 'HER2-negative'; low: boolean } | null {
  const verdicts = new Set<string>();
  // Scores that mean HER2-low: IHC 1+, or 2+ with ISH not amplified. Any
  // IHC 0 alongside leaves "low" unread (blank beats wrong).
  let lowScore = false;
  let zeroScore = false;
  for (const match of text.matchAll(HER2_MENTION)) {
    const tail = text.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 60)
      .split(/[;\n]|\.\s|\b(?:ER|PR|HR|Ki-?67|o?estrogen|progesterone)\b/i)[0] ?? '';
    const score = IHC_SCORE.exec(tail);
    const value = score?.[1] ?? score?.[3];
    if (!value) continue;
    if (value === '0' || value === '1') {
      verdicts.add('HER2-negative');
      if (value === '1') lowScore = true;
      else zeroScore = true;
    } else if (value === '3') verdicts.add('HER2');
    else {
      const ish = ISH_RESULT.exec(tail)?.[1]?.toLowerCase();
      if (!ish) continue;
      const notAmplified = /not|non|negative/.test(ish);
      verdicts.add(notAmplified ? 'HER2-negative' : 'HER2');
      if (notAmplified) lowScore = true;
    }
  }
  if (verdicts.size !== 1) return null;
  const verdict = [...verdicts][0] as 'HER2' | 'HER2-negative';
  return { verdict, low: verdict === 'HER2-negative' && lowScore && !zeroScore };
}

function isLowPositive(result: string): boolean {
  const percents = [...result.matchAll(PERCENT)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map(Number);
  if (percents.length > 0) return Math.max(...percents) <= 10;
  return LOW_WORD.test(result);
}

function receptorStatus(text: string): string[] {
  const found = new Set<string>();
  for (const [pattern, name] of RECEPTORS) {
    for (const match of text.matchAll(pattern)) {
      const polarity = (match[1] ?? '').toLowerCase();
      const positive = polarity === '+' || polarity.startsWith('pos');
      // HR-negative is rarely written and never a trial target; ER and PR
      // carry it when it matters.
      if (name === 'HR' && !positive) continue;
      const low = positive && name !== 'PR' && isLowPositive(match[0] + resultTail(text, (match.index ?? 0) + match[0].length));
      found.add(`${name}-${low ? 'low' : positive ? 'positive' : 'negative'}`);
    }
  }
  for (const match of text.matchAll(STATED_LOW)) found.add(`${(match[1] ?? '').toUpperCase()}-low`);
  const together = ER_PR_TOGETHER.exec(text)?.[1]?.toLowerCase();
  if (together) {
    const sign = together === '+' || together.startsWith('pos') ? 'positive' : 'negative';
    found.add(`ER-${sign}`).add(`PR-${sign}`);
  }
  if (HER2_NEGATIVE.test(text)) found.add('HER2-negative');
  const scored = her2FromScore(text);
  if (scored) found.add(scored.verdict);
  if (scored?.low || STATED_HER2_LOW.test(text)) found.add('HER2-low').add('HER2-negative');
  // A stated low result is the more specific one: "ER positive" in a
  // summary line does not undo "ER: Low positive (4%)" below it.
  if (found.has('ER-low')) found.delete('ER-positive');
  if (found.has('HR-low')) found.delete('HR-positive');
  const tripleNegative =
    /triple[\s-]*negative/i.test(text) ||
    (found.has('ER-negative') && found.has('PR-negative') && found.has('HER2-negative'));
  if (tripleNegative) found.add('triple-negative');
  return [...found];
}

const PANEL_LINE =
  /\b(?:genes?\s+(?:tested|analy[sz]ed|evaluated|examined|included|assessed|sequenced)|tested\s+for|(?:gene|NGS|molecular)\s+panel)\b/i;
const NOTHING_FOUND = /\bno\s+(?:\w+\s+){0,2}(?:alterations?|mutations?|variants?|abnormalities)\b/i;
const RELATIVES = String.raw`(?:mother|father|sister|brother|daughter|son|aunt|uncle|cousin|grandmother|grandfather|niece|nephew|relatives?|siblings?)`;
const RELATIVE_FINDING = new RegExp(
  String.raw`\bfamily\s+history\b|\b(?:maternal|paternal)\b|\b(?:her|his|their|(?:the\s+)?patient'?s)\s+${RELATIVES}\b|\b(?:in|of)\s+(?:a\s+|her\s+|his\s+|the\s+)?${RELATIVES}\b`,
  'i',
);

function geneIn(clause: string): string | null {
  return GENES.find((gene) => new RegExp(`\\b${gene}\\b`, 'i').test(clause)) ?? null;
}

/** Only a gene name ("ALK", "and ROS1"), nothing about its result. */
function isBareGene(clause: string): boolean {
  const gene = geneIn(clause);
  if (!gene) return false;
  return clause.replace(new RegExp(`\\b${gene}\\b`, 'i'), '').replace(/\b(?:and|or)\b|[.\s]/gi, '').length === 0;
}

export function extractBiomarkers(text: string): string[] {
  const found: string[] = [];
  // A gene named with nothing else at all in its own clause -- "Ovarian
  // cancer, Stage IV, BRCA2, 1 prior line..." -- is, in this specific
  // unstructured style, as much a positive finding as naming an exact
  // variant: nobody types just "BRCA2" by itself for a gene that tested
  // negative. Scoped to unstructured text only (never a hint here), since a
  // structured multi-gene panel report commonly lists a gene bare in a
  // "genes tested" line regardless of result ("Genes tested: TP53, BRCA1,
  // BRCA2") -- there, a bare mention states nothing about polarity and must
  // still need an explicit positive word, exactly as before.
  const bareGeneImpliesPositive = !looksStructured(text);

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;

    // A list of genes is not a list of findings (2026-10-12, report
    // library): "Genes tested: EGFR, ALK, ROS1, BRAF, KRAS. No alterations
    // detected." read ALK, ROS1 and BRAF as positive, one bare gene per
    // clause. On a line that names a panel or says nothing was found, a
    // bare gene states no result.
    const listOnly = PANEL_LINE.test(line) || NOTHING_FOUND.test(line);
    const clauses = splitClauses(line);
    // "EGFR, ALK, ROS1 negative": one "negative" at the end of a run of
    // bare genes covers the whole run (it read EGFR and ALK as positive).
    const negatedByList = new Set<number>();
    clauses.forEach((clause, i) => {
      if (!NEGATIVE_RESULT.test(clause) || !geneIn(clause)) return;
      for (let j = i - 1; j >= 0 && isBareGene(clauses[j] ?? ''); j -= 1) negatedByList.add(j);
    });

    for (const [index, clause] of clauses.entries()) {
      // A relative's result is not the patient's ("Family history of BRCA2
      // mutation in sister", "Her mother carried a BRCA1 mutation"). "My mom
      // has ... BRCA1" is a caregiver describing the patient, and still counts.
      if (RELATIVE_FINDING.test(clause)) continue;
      // Status tokens are self-describing and carry their own polarity.
      if (/\bMSI-H\b|\bMSI[- ]High\b|microsatellite instability high/i.test(clause)) found.push('MSI-H');
      if (/\bMSS\b|microsatellite stable/i.test(clause)) found.push('MSS');
      if (/\bdMMR\b|mismatch repair deficient/i.test(clause)) found.push('dMMR');
      if (/\bTMB[- ]High\b|\bTMB-H\b/i.test(clause)) found.push('TMB-High');
      if (/\bTMB[- ]Low\b/i.test(clause)) found.push('TMB-Low');
      if (/\bHRD[- ]positive\b/i.test(clause)) found.push('HRD-positive');
      // HPV status splits head-and-neck (and cervical) trial eligibility into
      // genuinely distinct categories, same as MSI-H/MSS above -- p16 is the
      // accepted IHC surrogate for HPV status in oropharyngeal pathology
      // reports and is reported at least as often as direct HPV testing.
      if (/\bHPV[- ]?(?:positive|pos)\b|\bp16[- ]?positive\b/i.test(clause)) found.push('HPV-positive');
      if (/\bHPV[- ]?(?:negative|neg)\b|\bp16[- ]?negative\b/i.test(clause)) found.push('HPV-negative');
      // AR-V7 status is a real, clinically load-bearing marker in metastatic
      // castration-resistant prostate cancer: AR-V7-positive disease is a
      // known primary-resistance marker for abiraterone/enzalutamide (AR
      // pathway inhibitors), the opposite of a reason to try more of them.
      // Found completely unhandled while testing gaps in the app's biomarker
      // coverage -- "AR-V7 positive" silently produced zero biomarkers.
      if (/\bAR-V7[- ]?(?:positive|pos|detected)\b/i.test(clause)) found.push('AR-V7-positive');
      if (/\bAR-V7[- ]?(?:negative|neg|not detected)\b/i.test(clause)) found.push('AR-V7-negative');
      if (/\bPD-L1\b/i.test(clause) && !NEGATIVE_RESULT.test(clause) && /high|\b([5-9]\d|100)\s*%/i.test(clause)) {
        found.push('PD-L1 high');
      }

      if (NEGATIVE_RESULT.test(clause) || negatedByList.has(index)) continue;

      for (const gene of GENES) {
        if (!new RegExp(`\\b${gene}\\b`, 'i').test(clause)) continue;
        const variant = describeVariant(clause.replace(new RegExp(`\\b${gene}\\b`, 'gi'), ''));
        const isBareGeneClause =
          bareGeneImpliesPositive && !listOnly && clause.replace(new RegExp(`\\b${gene}\\b`, 'i'), '').trim().length === 0;
        // Naming an exact variant ("BRAF V600E", "KRAS G12D") is itself a
        // positive finding -- a report does not name a specific point
        // mutation for a gene that tested negative, so a bare mention like
        // "Melanoma, Stage IV, BRAF V600E" (no "mutation"/"positive"/"detected"
        // anywhere in the clause) was silently dropped until now. The same
        // reasoning extends to a gene with no other content at all in its
        // clause (BRCA1/BRCA2 are commonly self-reported this way, with no
        // variant notation) -- but only in unstructured text; see
        // `bareGeneImpliesPositive` above. A gene mentioned alongside other
        // words ("family history of BRCA2") is not bare, and still needs an
        // explicit positive-result word, since that context could go either way.
        if (!variant && !isBareGeneClause && !POSITIVE_RESULT.test(clause)) continue;
        found.push(variant ? `${gene} ${variant}` : gene);
      }
    }
  }

  const all = new Set([...found, ...receptorStatus(text)]);
  // Positive and negative both stated (say, a word and an IHC score that
  // disagree): blank beats wrong.
  if (all.has('HER2') && all.has('HER2-negative')) {
    all.delete('HER2');
    all.delete('HER2-negative');
    all.delete('HER2-low');
  }
  return [...all];
}

/**
 * Treatment history, read conservatively.
 *
 * A wrong line-of-therapy count quietly skews which trials appear — trials
 * are commonly written for "after one prior line" or "treatment-naive" — so
 * this only reports what the report states outright, and returns nothing
 * rather than guessing. Two rules keep it honest:
 *
 *  - It reads the clinical-history section when there is one. Elsewhere in a
 *    report, drug names turn up in comments and recommendations ("trials of
 *    RAS inhibitors may be relevant"), which are not treatments given.
 *  - Sentences about plans, options or refusals are skipped: "biopsy obtained
 *    to guide second-line options" names a line that has not happened.
 *
 * Cycles are not lines. "8 cycles of FOLFIRINOX" is one line of treatment.
 */
const HISTORY_HEADER =
  /^\s*(?:clinical\s+history(?:\s*(?:&|and)\s*indications?)?|clinical\s+information|clinical\s+data|history|indications?)\s*:\s*(.*)$/i;

export function findHistorySection(text: string): string | null {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => HISTORY_HEADER.test(line));
  if (start === -1) return null;

  const body: string[] = [HISTORY_HEADER.exec(lines[start] ?? '')?.[1] ?? ''];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line === undefined) break;
    const trimmed = line.trim();
    if (trimmed.length > 0 && (SECTION_HEADER.test(trimmed) || /^[A-Za-z][A-Za-z &/()-]{2,40}:\s*$/.test(trimmed))) break;
    if (/^[=_-]{5,}$/.test(trimmed)) break;
    body.push(line);
  }
  const section = body.join(' ').replace(/\s+/g, ' ').trim();
  return section.length > 0 ? section : null;
}

/** Plans, options, recommendations and refusals — not treatments given. */
const NOT_GIVEN =
  /\b(?:plan(?:ned|ning|s)?|consider(?:ed|ing)?|candidate|recommend(?:ed|ation)?|may|might|could|would|will|options?|eligible|declined|refused|to guide|intends?|scheduled|proposed)\b/i;

/**
 * Whether any line looks like a structured report's own section heading
 * (all-caps, e.g. "COMMENT:", "IMMUNOHISTOCHEMISTRY (IHC) PANEL:"). Used to
 * tell a multi-section pathology report with no clinical-history heading
 * (where treatment mentions could legitimately be leaking in from an
 * unrelated section, and staying silent is correct) apart from a short,
 * unstructured, plain-language profile with no sections at all (where there
 * is nowhere else for a treatment mention to leak in from, so the whole
 * text safely serves as the scope).
 */
function looksStructured(text: string): boolean {
  return text.split(/\r?\n/).some((line) => SECTION_HEADER.test(line.trim()));
}

function historySentences(text: string): string[] {
  const scope = findHistorySection(text) ?? (looksStructured(text) ? null : text);
  if (!scope) return [];
  return scope
    .split(/(?<=[.;])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0 && !NOT_GIVEN.test(sentence));
}

const TREATMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bnalirifox\b/i, 'NALIRIFOX'],
  [/\bm?folfirinox\b/i, 'FOLFIRINOX'],
  [/\bfolfoxiri\b/i, 'FOLFOXIRI'],
  [/\bfolfox\b/i, 'FOLFOX'],
  [/\bfolfiri\b/i, 'FOLFIRI'],
  [/\b(?:capox|xelox)\b/i, 'CAPOX'],
  [/\bR-?CHOP\b/i, 'R-CHOP'],
  [/\bgemcitabine\b/i, 'gemcitabine'],
  [/\bnab[- ]?paclitaxel\b|\babraxane\b/i, 'nab-paclitaxel'],
  [/(?<!nab[- ]?)\bpaclitaxel\b/i, 'paclitaxel'],
  [/\bdocetaxel\b/i, 'docetaxel'],
  [/\bcisplatin\b/i, 'cisplatin'],
  [/\bcarboplatin\b/i, 'carboplatin'],
  [/\boxaliplatin\b/i, 'oxaliplatin'],
  [/\bliposomal irinotecan\b|\bnal-?iri\b|\bonivyde\b/i, 'liposomal irinotecan'],
  [/(?<!liposomal )\birinotecan\b/i, 'irinotecan'],
  [/\bcapecitabine\b/i, 'capecitabine'],
  [/\b5-?FU\b|\b(?:5-)?fluorouracil\b/i, '5-FU'],
  [/\bpemetrexed\b/i, 'pemetrexed'],
  [/\bchemo-?\s?radi(?:ation|otherapy)\b|\bradio-?chemotherapy\b/i, 'chemoradiation'],
  [/\betoposide\b/i, 'etoposide'],
  [/\bdoxorubicin\b/i, 'doxorubicin'],
  [/\bcyclophosphamide\b/i, 'cyclophosphamide'],
  [/\btemozolomide\b/i, 'temozolomide'],
  [/\bpembrolizumab\b|\bkeytruda\b/i, 'pembrolizumab'],
  [/\bnivolumab\b|\bopdivo\b/i, 'nivolumab'],
  [/\batezolizumab\b/i, 'atezolizumab'],
  [/\bdurvalumab\b/i, 'durvalumab'],
  [/\bipilimumab\b/i, 'ipilimumab'],
  [/\bosimertinib\b/i, 'osimertinib'],
  [/\bsotorasib\b/i, 'sotorasib'],
  [/\badagrasib\b/i, 'adagrasib'],
  // Its own drug: a trial barring prior T-DXd says nothing about trastuzumab.
  [/\btrastuzumab[- ]deruxtecan\b|\bT-?DXd\b|\benhertu\b/i, 'trastuzumab deruxtecan'],
  [/\btrastuzumab\b(?![- ]deruxtecan)/i, 'trastuzumab'],
  [/\bbevacizumab\b/i, 'bevacizumab'],
  [/\bcetuximab\b/i, 'cetuximab'],
  [/\bpanitumumab\b/i, 'panitumumab'],
  [/\bolaparib\b/i, 'olaparib'],
  [/\benzalutamide\b/i, 'enzalutamide'],
  [/\babiraterone\b/i, 'abiraterone'],
  [/\btamoxifen\b/i, 'tamoxifen'],
  [/\bletrozole\b/i, 'letrozole'],
  [/\bpalbociclib\b/i, 'palbociclib'],
  [/\bribociclib\b/i, 'ribociclib'],
  [/\brituximab\b/i, 'rituximab'],
  [/\blenalidomide\b/i, 'lenalidomide'],
  [/\bbortezomib\b/i, 'bortezomib'],
  [/\bdaratumumab\b/i, 'daratumumab'],
  [/\bsorafenib\b/i, 'sorafenib'],
  [/\blenvatinib\b/i, 'lenvatinib'],
  // Targeted and hormone drugs common in the beta profiles (2026-10-14):
  // "alectinib for 2 years; the cancer grew" named no treatment the list
  // knew, so the patient read as never treated.
  [/\balectinib\b/i, 'alectinib'],
  [/\blorlatinib\b/i, 'lorlatinib'],
  [/\bbrigatinib\b/i, 'brigatinib'],
  [/\bcrizotinib\b/i, 'crizotinib'],
  [/\berlotinib\b/i, 'erlotinib'],
  [/\bgefitinib\b/i, 'gefitinib'],
  [/\bafatinib\b/i, 'afatinib'],
  [/\bpertuzumab\b/i, 'pertuzumab'],
  [/\benfortumab(?: vedotin)?\b/i, 'enfortumab vedotin'],
  [/\bleuprolide\b|\blupron\b/i, 'leuprolide'],
  [/\bdabrafenib\b/i, 'dabrafenib'],
  [/\btrametinib\b/i, 'trametinib'],
  [/\bfulvestrant\b/i, 'fulvestrant'],
  [/\babemaciclib\b/i, 'abemaciclib'],
];

/**
 * "Pembrolizumab with chemotherapy" (Muse test, 2026-11-06): chemotherapy
 * with no drug named. Counted only when no chemotherapy drug is, since then
 * it adds nothing. Left out, a patient who had chemotherapy read as one who
 * hadn't, and the check for "no prior chemotherapy" skipped them.
 */
const GENERIC_CHEMOTHERAPY = /\bchemo(?:therapy)?\b/i;
const NAMED_CHEMOTHERAPY =
  /nalirifox|folf|capox|chop\b|paclitaxel|docetaxel|gemcitabine|platin|irinotecan|capecitabine|5-fu|pemetrexed|etoposide|doxorubicin|cyclophosphamide|temozolomide/i;

/** Named treatments the history says were given, in the order first mentioned. */
export function extractPriorTreatments(text: string): string[] {
  const found: Array<[number, string]> = [];
  const history = historySentences(text).join(' ');
  for (const [pattern, name] of TREATMENTS) {
    const match = pattern.exec(history);
    if (match && !found.some(([, n]) => n === name)) found.push([match.index, name]);
  }
  const generic = GENERIC_CHEMOTHERAPY.exec(history);
  if (generic && !found.some(([, name]) => NAMED_CHEMOTHERAPY.test(name))) found.push([generic.index, 'chemotherapy']);
  return found.sort((a, b) => a[0] - b[0]).map(([, name]) => name);
}

const COUNT_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const ORDINALS: Record<string, number> = {
  first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4,
};

/**
 * Prior lines of systemic treatment, only when the report says so directly:
 * "treatment-naive" (0), "two prior lines" (2), or a completed line named by
 * ordinal after a verb of having been given ("treated with first-line…",
 * "progressed on second-line…"). Null when silent or contradictory.
 */
/**
 * Zero prior lines said in everyday words, anywhere in the text (2026-10-12):
 * the AML beta profile ("newly diagnosed", "Prior treatment: none yet") came
 * out blank, so the AI got no warning on two relapsed/refractory trials.
 * The strong forms say so outright. "Newly diagnosed" alone is weaker (a
 * newly diagnosed recurrence follows earlier treatment), so it counts only
 * when the text names no treatment at all.
 */
// "not yet treated WITH radiation" (brain metastases, 2026-10-14) is about
// one treatment, not all of them: that profile had two years of alectinib
// and read as 0 prior lines.
const NO_TREATMENT_YET =
  /\bprior (?:treatments?|therap(?:y|ies))\s*:\s*none\b|\bno (?:prior |previous )?(?:treatment|therapy|chemotherapy)\s+(?:yet|so far)\b|\bnot (?:been )?treated yet\b(?!\s+with\b)|\bnot yet (?:been )?treated\b(?!\s+with\b)|\bhas(?:n't| not) (?:started|had any) treatment\b/i;
const NEWLY_DIAGNOSED = /\bnewly diagnosed\b|\bjust (?:been )?diagnosed\b/i;
const ANY_TREATMENT_WORD =
  /\b(?:adjuvant|neoadjuvant|chemo\w*|radiation|radiotherapy|surgery|surgical|resect\w*|\w*ectomy|immunotherapy|treated with|received|completed|progressed|relapsed|recurren\w*|previously treated)\b/i;

export function extractPriorTherapyLines(text: string): number | null {
  const fromHistory = linesFromHistory(text);
  if (fromHistory !== null) return fromHistory;
  if (extractPriorTreatments(text).length > 0) return null;
  if (NO_TREATMENT_YET.test(text)) return 0;
  if (NEWLY_DIAGNOSED.test(text) && !ANY_TREATMENT_WORD.test(text)) return 0;
  return null;
}

/**
 * The cancer grew while on, or after, a treatment the history names:
 * "osimertinib for 18 months, then the cancer grew again". That is at least
 * one prior line, which is all the line-of-therapy check needs to warn about
 * a trial for untreated patients, without inventing an exact count for the
 * form's "Prior lines" box (2026-10-14: a first-treatment-only trial was the
 * top candidate for this profile because the count was blank).
 *
 * "Came back", "recurred" and "relapsed" do not count: after surgery and
 * adjuvant treatment, a cancer that comes back is often still a candidate
 * for first treatment of metastatic disease. Blank beats wrong.
 */
const PROGRESSED =
  /\bprogress(?:ed|ing|ion)\b|\bgrew\b|\bgrowing\b|\bgot worse\b|\bworsen(?:ed|ing)\b|\bstopped working\b|\bPSA (?:is |was |kept )?rising\b|\brising PSA\b/i;

export function extractProgressedOnTreatment(text: string): boolean {
  const sentences = historySentences(text);
  const namesTreatment = (sentence: string | undefined) =>
    sentence !== undefined &&
    (GENERIC_CHEMOTHERAPY.test(sentence) || TREATMENTS.some(([pattern]) => pattern.test(sentence)));
  // Same sentence, or the one before: sentences split at ";" too, so
  // "letrozole with palbociclib for 2 years; cancer progressed" is two.
  return sentences.some(
    (sentence, i) => PROGRESSED.test(sentence) && (namesTreatment(sentence) || namesTreatment(sentences[i - 1])),
  );
}

function linesFromHistory(text: string): number | null {
  const values = new Set<number>();
  for (const sentence of historySentences(text)) {
    if (/\btreatment[- ]na[iï]ve\b|\bno prior (?:systemic )?(?:therapy|treatment|chemotherapy)\b|\bpreviously untreated\b/i.test(sentence)) {
      values.add(0);
    }
    const count = /\b(one|two|three|four|five|\d)\s+(?:prior|previous)\s+lines?\b|\b(one|two|three|four|five|\d)\s+lines?\s+of\s+(?:prior\s+)?(?:systemic\s+)?(?:therapy|treatment|chemotherapy)\b/i.exec(sentence);
    const word = (count?.[1] ?? count?.[2])?.toLowerCase();
    if (word) values.add(COUNT_WORDS[word] ?? Number(word));

    const ordinals = sentence.matchAll(
      /\b(?:treated with|received|completed|progressed (?:on|after|through|following)|following|after|status post|s\/p)\s+(?:\S+\s+){0,2}?(first|second|third|fourth|1st|2nd|3rd|4th)[- ]line\b/gi,
    );
    for (const match of ordinals) {
      const ord = match[1]?.toLowerCase();
      if (ord) values.add(ORDINALS[ord] ?? 0);
    }
  }
  const positive = [...values].filter((v) => v > 0);
  if (values.has(0) && positive.length > 0) return null;
  if (values.size === 0) return null;
  return positive.length > 0 ? Math.max(...positive) : 0;
}

/**
 * HIV and ejection fraction, only as a plain statement about the patient. Both
 * can hide trials (gates/healthExclusion.ts), so a test result, a plan, a
 * relative or a range all stay blank. Never sent anywhere.
 */
const HIV_STATED =
  /\bliving with HIV\b|\bHIV[- ]positive\b|\bHIV\+|\bHIV infection\b|\bhistory of HIV\b|\bhas HIV\b|\bwith HIV\b|\bHIV,?\s+(?:well[- ]?)?controlled\b|\bHIV\b[^.;\n]{0,25}\bpositive\b|^\s*other health\s*:\s*HIV\b/i;
const HIV_NOT_STATED =
  /\bno\s+(?:\w+\s+){0,3}HIV\b|\bwithout HIV\b|\bnegative for HIV\b|\bdenies\b|\bHIV\b[^.;\n]{0,25}(?:\bneg\w*|non-?reactive|\bunknown\b|\bpending\b)|\b(?:mother|father|wife|husband|partner|spouse|sister|brother|son|daughter|family|donor)\b/i;
const EJECTION_FRACTION = /(?:LVEF|\bEF\b|[Ee]jection [Ff]raction)[^.;\n%]{0,25}?(?<!\d[-–])\b\d{2}\s*%/;

export function extractHealthFindings(text: string): HealthFindings {
  const sentences = text.split(/(?<=[.;])\s+|\n/);
  const hiv = sentences.some(
    (sentence) => HIV_STATED.test(sentence) && !HIV_NOT_STATED.test(sentence) && !NOT_GIVEN.test(sentence),
  );
  // Every percentage in a sentence naming it counts, so "60% in 2023, then
  // 35%" reads as two values, and two values read as blank.
  const values = new Set(
    sentences
      .filter((sentence) => EJECTION_FRACTION.test(sentence))
      .flatMap((sentence) => [...sentence.matchAll(/\b(\d{2})\s*%/g)].map((match) => Number(match[1]))),
  );
  return { hiv, ejectionFraction: values.size === 1 ? [...values][0] ?? null : null };
}

type CountryName = (typeof COUNTRIES)[number][0];

/**
 * Other ways of writing a supported country, beyond its display name. Keyed
 * by the display name itself, so an alias can only ever point at a country
 * the search form can actually be set to.
 *
 * "US" is deliberately absent: "us" is an ordinary word, and United States
 * is already the form's default. "UK" is not a word, but it does start the
 * names of studies and schemes ("UK Biobank", and "UK NEQAS" on lab reports)
 * that say nothing about where the patient lives, so it counts only in
 * capitals and not when a capitalized word follows it. In Kentucky "UK" is
 * also the University of Kentucky ("UK HealthCare", "treated at UK"); the
 * country takes "the", so a bare "at UK" is left alone too. Missed on Connor's
 * Profile #2 input, "... untreated, UK", 2026-10-03.
 */
const COUNTRY_ALIASES: Partial<Record<CountryName, RegExp[]>> = {
  'United Kingdom': [
    /(?<!\b[Aa]t )\bUK\b(?!\s+[A-Z])/,
    /\bU\.K\b/,
    /\bgreat britain\b/i,
    /\b(?<!new )england\b/i,
    /\bscotland\b/i,
    /\bnorthern ireland\b/i,
  ],
};

/**
 * A supported country named in the text: its full display name, or one of
 * the aliases above. Only ever a name already in the app's own country list,
 * so a match can never suggest a country the search form cannot actually be
 * set to.
 */
export function extractCountry(text: string): string | null {
  for (const [name] of COUNTRIES) {
    // "Northern Ireland" is the United Kingdom, not the Republic of
    // Ireland -- a bare "Ireland" match would get exactly the wrong
    // country for it, so it is excluded here and matched as an alias of
    // the United Kingdom instead.
    const pattern =
      name === 'Ireland' ? `\\b(?<!northern )ireland\\b` : `\\b${name}\\b`;
    if (new RegExp(pattern, 'i').test(text)) return name;
    if (COUNTRY_ALIASES[name]?.some((alias) => alias.test(text))) return name;
  }
  return null;
}

/**
 * Where the patient lives, from a short typed description (Muse, 2026-11-06:
 * "A 62-year-old woman in Chicago with stage IV lung cancer" left Location
 * empty). This step only reads the wording; a place counts only once
 * placeFromText.ts has found it in the bundled tables, so "in remission" and
 * "in Hospice" never get that far. scrubReport keeps it for descriptions
 * only: a report's addresses belong to the hospital and the lab.
 *
 * A city in the text is not enough: it has to be stated as where the patient
 * lives. "Treated in Houston", "diagnosed in Boston" and "I used to live in
 * Dallas" are not, and neither is "I live in Boston. My dad has cancer", where
 * the writer is not the patient (the same who-is-the-patient test as age and
 * sex). Capitalized names only, so "in hospice" and a "mobile home" stay out;
 * "i live in chicago" stays blank. Two different places stay blank too.
 */
const PLACE_ADVERB = String.raw`(?:\s+(?:currently|now|still))?`;
const PERSON_NOUN = 'woman|man|female|male|lady|gentleman|guy|patient|person';
const AGE_WORDS = String.raw`\d{1,3}[\s-]*(?:years?[\s-]*old|yrs?[\s-]*old|yo|y\/o|y\.o\.?)`;
const IS = String.raw`(?:'s|’s|'m|’m|'re|’re|\s+is|\s+am|\s+are)`;
const LIVES_IN = String.raw`${PLACE_ADVERB}\s+(?:lives?|resides?)\s+in\s+`;
const BASED_IN = String.raw`${IS}${PLACE_ADVERB}\s+(?:living|residing|based|located)\s+in\s+`;
/** Later in the same sentence, with no one else in between: "I am 67 and
 *  live in Tucson", "my mom has lung cancer and lives in Tampa". */
const AND_LIVES_IN = String.raw`(?:(?!\b(?:my|who|her|his|their)\b)[^.!?\n]){0,80}?\band${LIVES_IN}`;
const RESIDES = String.raw`(?:${LIVES_IN}|${BASED_IN}|${IS}\s+from\s+|${AND_LIVES_IN})`;

type PlaceSpeaker = 'self' | 'we' | 'pronoun' | 'relative' | 'third-person';

const PLACE_PHRASES: [PlaceSpeaker, RegExp][] = [
  ['self', new RegExp(String.raw`\bI${RESIDES}`, 'gi')],
  ['self', new RegExp(String.raw`\bI${IS}\s+an?\s+[^.!?\n]{0,40}?\b(?:${PERSON_NOUN})\s+(?:living\s+)?(?:in|from)\s+`, 'gi')],
  ['we', new RegExp(String.raw`\bwe(?:\s+both|\s+all)?${RESIDES}`, 'gi')],
  ['pronoun', new RegExp(String.raw`\b(she|he)${RESIDES}`, 'gi')],
  ['relative', new RegExp(
    String.raw`\bmy\s+(?:${AGE_WORDS}\s+)?(${RELATIVE_WORD}|patient)\b(?:\s*[,(]\s*\d{1,3}\s*[,)]?)?(?:,?\s+who)?(?:${RESIDES}|\s+living\s+in\s+|\s+(?:in|from)\s+)`,
    'gi',
  )],
  ['third-person', new RegExp(
    String.raw`\b(?:${PERSON_NOUN})\b(?:\s*,?\s*\d{1,3}\s*,?)?(?:\s+living|\s+residing|\s+based)?\s+(?:in|from)\s+|\b${AGE_WORDS}\s+(?:in|from)\s+|\b\d{1,3}\s?[FfMm]\s+(?:in|from)\s+|\b(?:who\s+lives|and\s+lives|living|residing)\s+in\s+`,
    'gi',
  )],
];

/** "Saint"-style short forms keep their dot; "Chicago." does not. */
const PLACE_WORD = String.raw`(?:(?:St|Ste|Ft|Mt)\.|\p{Lu}[\p{L}'’-]*)`;
const PLACE_NAME = String.raw`${PLACE_WORD}(?:[ ]+(?:(?:upon|am|de|del|di|du|la|le|sur)[ ]+)?${PLACE_WORD}){0,5}`;
const STATED_PLACE = new RegExp(String.raw`^(${PLACE_NAME})(?:,[ ]*(D\.C\.?|U\.S\.A?\.?|${PLACE_NAME}))?`, 'u');
/** Being somewhere is not living there: "a woman in Chicago for treatment". */
const NOT_WHERE_THEY_LIVE = /^\s+(?:for\b|hospitals?\b|clinics?\b|medical\b|health\b|cancer\s+(?:cent|net|inst)|university\b|hospice\b|oncolog)/i;

const OTHER_PEOPLE = new RegExp(String.raw`\bmy\s+(${RELATIVE_WORD}|patient|client|cousin|neighbou?r|co-?worker|colleague|boss|roommate)\b`, 'gi');
const FIRST_PERSON = /(?<!\b(?:stage|grade|type|phase)\s)\bI\b|\b(?:my|we|our)\b/i;
const WRITER_HAS_CANCER = /\bI\s+(?:have|had|was\s+(?:just\s+)?diagnosed|just\s+(?:got|found\s+out))\b|\bI['’]ve\s+(?:been|got)\b|\bmy\s+(?:cancer|tumou?r|diagnosis|oncologist|chemo)\b/i;
/** After the place: "my mom in Chicago has...", "...who lives in Tampa, was diagnosed". */
const HAS_IT_NEXT = /^[\s,]*(?:(?:who|and|but)\s+)?(?:has|had|was\s+(?:just\s+)?diagnosed|is\s+(?:being\s+treated|fighting|battling)|got|just\s+(?:got|found\s+out)|with\b)/i;
const LIVES_WITH_WRITER = new Set(['wife', 'husband', 'partner', 'spouse', 'girlfriend', 'boyfriend', 'son', 'daughter', 'child']);

function isSpokenForPatient(speaker: PlaceSpeaker, text: string, match: RegExpMatchArray, after: string): boolean {
  const patients = patientRelatives(text);
  const others = [...text.matchAll(OTHER_PEOPLE)].map((m) => (m[1] ?? '').toLowerCase());
  switch (speaker) {
    case 'self':
      return patients.size === 0 && (others.length === 0 || WRITER_HAS_CANCER.test(text));
    case 'we':
      return [...patients].every((r) => LIVES_WITH_WRITER.has(r));
    case 'third-person':
      return !FIRST_PERSON.test(text);
    case 'relative': {
      const who = (match[1] ?? '').toLowerCase();
      if (who === 'patient' || patients.has(who)) return true;
      return patients.size === 0 && HAS_IT_NEXT.test(after) && !WRITER_HAS_CANCER.test(text);
    }
    case 'pronoun': {
      if (!FIRST_PERSON.test(text)) return true;
      // "My mom has cancer. She lives in Tampa": only one person can be "she".
      const otherSex = (match[1] ?? '').toLowerCase() === 'she' ? MALE_RELATIVES : FEMALE_RELATIVES;
      const candidates = new Set(others.filter((r) => !otherSex.includes(r)));
      return candidates.size === 1 && patients.has([...candidates][0] ?? '');
    }
  }
}

export function extractLocationMention(text: string): string | null {
  const found = new Set<string>();
  for (const [speaker, pattern] of PLACE_PHRASES) {
    for (const match of text.matchAll(pattern)) {
      const rest = text.slice((match.index ?? 0) + match[0].length);
      const place = STATED_PLACE.exec(rest);
      if (!place) continue;
      const after = rest.slice(place[0].length);
      if (NOT_WHERE_THEY_LIVE.test(after) || !isSpokenForPatient(speaker, text, match, after)) continue;
      found.add(place[2] ? `${place[1]}, ${place[2]}` : place[1]!);
    }
  }
  // "Chicago" and "Chicago, IL" in one text are the same place.
  const [longest, ...rest] = [...found].sort((a, b) => b.length - a.length);
  return longest && rest.every((other) => longest.startsWith(other)) ? longest : null;
}

export function extractDemographics(text: string): ExtractedDemographics {
  return {
    age: extractAge(text),
    biologicalSex: extractBiologicalSex(text),
    cancerType: extractCancerType(text),
    cancerStage: extractStage(text),
    biomarkers: extractBiomarkers(text),
    priorTherapyLines: extractPriorTherapyLines(text),
    priorTreatments: extractPriorTreatments(text),
    progressedOnTreatment: extractProgressedOnTreatment(text),
    healthFindings: extractHealthFindings(text),
    country: extractCountry(text),
    relationship: extractRelationship(text),
    locationMention: extractLocationMention(text),
  };
}
