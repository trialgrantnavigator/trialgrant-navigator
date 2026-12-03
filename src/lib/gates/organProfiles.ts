/**
 * The anatomical organ profiles the organ lock checks. Design doc §6 Layer 4.
 *
 * Originally twelve. That left roughly half of common cancer types —
 * lymphoma, myeloma, liver, biliary, head and neck, thyroid, uterine,
 * cervical, esophageal, sarcoma and more — unrecognizable, and the relevance
 * filter then discarded every trial for those patients unless a biomarker
 * happened to overlap: a leiomyosarcoma search returned nothing while the
 * registry listed two dozen open US trials. The organ lock also silently
 * could not run for them. Anything still unlisted falls back to the
 * registry's own condition search (see `isRelevant`), so a missing profile
 * degrades to "less filtered", never to "nothing found".
 *
 * Terms are matched on word boundaries against *structured* condition lists, not
 * free text, so a term like `renal` cannot collide with "normal renal function"
 * in a lab-values block. Spanish terms are included for the case where a source
 * registry reports conditions in Spanish; the gate's language-independence comes
 * from reading structured data rather than from this list, but a registry that
 * reports in Spanish should still be understood.
 */

export type OrganKey =
  | 'lung'
  | 'breast'
  | 'pancreatic'
  | 'colorectal'
  | 'gastric'
  | 'prostate'
  | 'ovarian'
  | 'melanoma'
  | 'renal'
  | 'bladder'
  | 'leukemia'
  | 'cns'
  | 'lymphoma'
  | 'myeloma'
  | 'mds'
  | 'liver'
  | 'biliary'
  | 'head_neck'
  | 'thyroid'
  | 'uterine'
  | 'cervical'
  | 'esophageal'
  | 'anal'
  | 'sarcoma'
  | 'mesothelioma'
  | 'neuroendocrine'
  | 'testicular'
  | 'skin';

/**
 * One patient-facing, registry-friendly name per organ.
 *
 * The single source both the cancer-type field's autocomplete and the
 * ClinicalTrials.gov query builder read from, so the two cannot drift the
 * way a name and a separate parallel array only checked by a test could.
 *
 * Registry-friendly matters on its own, beyond being patient-recognisable:
 * ClinicalTrials.gov's query.cond field does not do a broad keyword-OR match
 * the way the app's own organ gate does. Measured directly against the live
 * API: "Invasive Ductal Carcinoma" -- an extracted diagnosis's own histology
 * language, specific and medically correct -- returned 38 trials worldwide.
 * "Breast Cancer" returned 3,379. Most trials are tagged with the broad
 * condition, not the histological subtype, so a narrow extracted phrase
 * undercounts everywhere, and a small registry the size of Ireland's can
 * undercount all the way to a false, silent zero. The specific extracted
 * text is not lost -- it still drives extraction display, the organ gate,
 * and relevance matching -- only the term sent to the registry changes.
 */
export const CANONICAL_ORGAN_LABEL: Record<OrganKey, string> = {
  lung: 'Lung Cancer',
  breast: 'Breast Cancer',
  pancreatic: 'Pancreatic Cancer',
  colorectal: 'Colorectal Cancer',
  gastric: 'Gastric (Stomach) Cancer',
  prostate: 'Prostate Cancer',
  ovarian: 'Ovarian Cancer',
  melanoma: 'Melanoma',
  renal: 'Kidney (Renal) Cancer',
  bladder: 'Bladder Cancer',
  leukemia: 'Leukemia',
  cns: 'Brain Cancer',
  lymphoma: 'Lymphoma',
  myeloma: 'Multiple Myeloma',
  mds: 'Myelodysplastic Syndrome (MDS)',
  liver: 'Liver Cancer',
  biliary: 'Bile Duct (Biliary) Cancer',
  head_neck: 'Head and Neck Cancer',
  thyroid: 'Thyroid Cancer',
  uterine: 'Uterine (Endometrial) Cancer',
  cervical: 'Cervical Cancer',
  esophageal: 'Esophageal Cancer',
  anal: 'Anal Cancer',
  sarcoma: 'Sarcoma',
  mesothelioma: 'Mesothelioma',
  neuroendocrine: 'Neuroendocrine Tumor',
  testicular: 'Testicular Cancer',
  skin: 'Skin Cancer',
};

/**
 * `ductal` is deliberately absent from the breast profile: "invasive ductal
 * carcinoma" is breast but "pancreatic ductal adenocarcinoma" is not, and a
 * shared term across two organ profiles defeats the lock for both.
 *
 * Terms are regular expressions matched on word boundaries, and several are
 * deliberately phrases rather than single words:
 *  - never bare `liver` — "colorectal liver metastases" is a colorectal trial,
 *    not a liver-cancer one;
 *  - never bare `cervical` — "cervical lymph nodes" and "cervical spine" are
 *    anatomy, not cervical cancer;
 *  - `uterine` does not count when followed by "cervix/cervical", so the
 *    registry's "Uterine Cervical Neoplasms" reads as cervical, not uterine;
 *  - `gastroesophageal` / `esophagogastric` belong to both gastric and
 *    esophageal on purpose: junction trials enroll both, and it is the one
 *    shared term, not a general overlap.
 */
export const ORGAN_TERMS: Record<OrganKey, string[]> = {
  lung: ['lung', 'pulmonary', 'nsclc', 'sclc', 'bronchogenic', 'pulmon', 'pulmonar'],
  breast: ['breast', 'mammary', 'mama', 'mamario'],
  pancreatic: ['pancreas', 'pancreatic', 'pancreatico', 'pancreatica'],
  colorectal: ['colorectal', 'colon', 'colonic', 'rectal', 'rectum', 'colorrectal', 'recto'],
  gastric: ['gastric', 'stomach', 'gastroesophageal', 'esophagogastric', 'gastrico', 'estomago'],
  prostate: ['prostate', 'prostatic', 'prostata'],
  ovarian: ['ovarian', 'ovary', 'fallopian', 'ovario', 'ovarico'],
  melanoma: ['melanoma', 'uveal'],
  renal: ['renal', 'kidney', 'rinon'],
  // Not the second word of "gall bladder" / "gall-bladder", spellings
  // ClinicalTrials.gov uses for gallbladder cancer (NCT06214572, condition
  // "Gall Bladder Cancer"): read as bladder until 2026-10-17.
  bladder: ['(?<!gall[\\s-])bladder', 'urothelial', 'vejiga', 'urotelial'],
  leukemia: ['leukemia', 'leukaemia', 'lymphoblastic', 'myeloid', 'lymphocytic', 'leucemia'],
  // 'brain' and 'cns' bare were the CNS profile's own version of the bug
  // 'liver cancer' (not bare 'liver') already exists to avoid: a trial whose
  // only condition was Traumatic Brain Injury -- not cancer at all --
  // matched on the word "brain" alone, with nothing requiring an oncology
  // word anywhere nearby, and was a search's literal top result. Real
  // condition text orders the two words either way ("Brain Tumor",
  // "Tumors of the Brain and Spinal Cord"), so both orders are covered
  // rather than picking one and quietly losing the other.
  cns: [
    'glioma', 'glioblastoma', 'astrocytoma', 'meningioma',
    'brain (tumou?rs?|cancers?|neoplasms?|malignan\\w*|metasta\\w*)',
    '(tumou?rs?|cancers?|neoplasms?|malignan\\w*|metasta\\w*)\\s+(of\\s+(the\\s+)?)?brain',
    'cns (tumou?rs?|cancers?|neoplasms?|malignan\\w*|metasta\\w*|lymphomas?)',
    '(tumou?rs?|cancers?|neoplasms?|malignan\\w*|metasta\\w*)\\s+(of\\s+(the\\s+)?)?cns',
    'cerebro (tumores?|cancer(es)?|neoplasias?|malign\\w*|metastas\\w*)',
    '(tumores?|cancer(es)?|neoplasias?|malign\\w*|metastas\\w*)\\s+(del?\\s+(el\\s+)?)?cerebro',
  ],
  lymphoma: ['\\w*lymphomas?', 'hodgkin', 'mycosis fungoides', 'sezary', 'linfomas?'],
  myeloma: ['myeloma', 'plasma cell', 'mieloma'],
  mds: ['myelodysplastic', 'mds', 'myeloproliferative', 'myelofibrosis', 'polycythemia vera', 'essential thrombocythemia', 'mielodisplasico'],
  liver: ['hepatocellular', 'hcc', 'hepatoma', 'hepatoblastoma', 'fibrolamellar', 'liver cancer', 'liver carcinoma', 'primary liver', 'hepatocelular', 'cancer de higado'],
  biliary: ['cholangiocarcinoma', 'biliary', 'bile duct', 'gall[\\s-]?bladder', 'ampullary', 'colangiocarcinoma', 'vesicula biliar'],
  head_neck: ['head and neck', 'hnscc', '\\w*pharyngeal', '\\w*pharynx', 'laryngeal', 'larynx', 'oral cavity', 'oral cancer', 'tongue', 'tonsil', 'salivary', 'sinonasal', 'paranasal', 'cabeza y cuello'],
  thyroid: ['thyroid', 'tiroides'],
  uterine: ['endometrial', 'endometrium', 'uterine(?!\\s+cervi)', 'uterus', 'endometrio', 'uterino'],
  cervical: ['cervical cancer', 'cervical carcinoma', 'cervical neoplasms?', 'cervical squamous', 'cervical adenocarcinoma', 'cervix', 'cuello uterino', 'cervicouterino'],
  esophageal: ['esophageal', 'esophagus', 'oesophageal', 'oesophagus', 'gastroesophageal', 'esophagogastric', 'esofago', 'esofagico', 'esofagica'],
  // Never bare 'anal' or 'anus': of 253 recruiting trials whose conditions
  // mention either (ClinicalTrials.gov, 2026-10-12), most are not cancer --
  // Anal Fistula, Chronic Anal Fissure, Anal Incontinence, Obstetric Anal
  // Sphincter Injury -- the same overmatch 'brain' had. A cancer word must
  // sit right beside it, either order. Precancer (Anal HSIL, Anal
  // Intraepithelial Neoplasia, Anal Dysplasia) stays out on purpose: those
  // are screening trials for people without cancer.
  anal: [
    'anal (?:canal |margin )?(?:cancers?|carcinomas?|adenocarcinomas?|neoplasms?|tumou?rs?|malignan\\w*)',
    'anal (?:canal |margin )?squamous cell (?:carcinomas?|cancers?)',
    '(?:cancers?|carcinomas?|neoplasms?|tumou?rs?)[\\s-]+(?:of\\s+)?(?:the\\s+)?(?:anus|anal canal|anal margin)',
    'anus (?:cancers?|carcinomas?|neoplasms?)',
    'anorectal (?:cancers?|carcinomas?)',
    // "de"/"del" required: stripping accents turns "año" (year) into "ano".
    '(?:cancer|carcinoma|neoplasia|tumor)\\s+del?\\s+(?:ano|canal anal)',
    '(?:cancer|carcinoma) anal',
  ],
  sarcoma: ['\\w*sarcomas?', 'gastrointestinal stromal', 'gist', 'ewing'],
  mesothelioma: ['mesothelioma', 'mesotelioma'],
  neuroendocrine: ['neuroendocrine', 'carcinoid', 'pheochromocytoma', 'paraganglioma', 'neuroendocrino', 'neuroendocrina'],
  testicular: ['testicular', 'testis', 'testes', '\\w*seminomas?', 'germ cell'],
  skin: ['merkel', 'basal cell carcinoma', 'cutaneous squamous', 'cscc', 'skin cancer', 'non-melanoma skin', 'skin squamous'],
};

/**
 * Generic tumor vocabulary — present in basket-protocol condition strings.
 *
 * Matching this alone is not sufficient: "Pancreatic Neoplasms" contains
 * "Neoplasms" but is emphatically not a basket protocol. See
 * `isPanTumorCondition` for the second half of the test.
 */
const GENERIC_TUMOR_PATTERN =
  /\b(?:solid\s+tumou?rs?|neoplasms?|pan[-\s]?tumou?rs?|basket|tumou?r[-\s]agnostic|malignant\s+neoplasms?|tumores?\s+solidos?)\b/i;

export function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function organsIn(text: string): Set<OrganKey> {
  const haystack = stripDiacritics(text).toLowerCase();
  const found = new Set<OrganKey>();

  for (const [organ, terms] of Object.entries(ORGAN_TERMS) as Array<[OrganKey, string[]]>) {
    if (terms.some((term) => new RegExp(`\\b${term}\\b`, 'i').test(haystack))) {
      found.add(organ);
    }
  }
  return found;
}

/**
 * A condition marks a pan-tumor protocol when it uses generic tumor vocabulary
 * *and* names no specific organ.
 *
 * Both halves are load-bearing, and an earlier version anchored to whole-string
 * matches instead — which passed every fabricated fixture and then failed on the
 * first real payload. ClinicalTrials.gov writes basket conditions as
 * "Solid Tumor, Adult" and "Unspecified Adult Solid Tumor, Protocol Specific",
 * neither of which an exact-match pattern catches. The consequence was not
 * cosmetic: a genuine basket trial would have been purged by the organ lock for
 * every patient whose organ it did not separately list.
 *
 * Requiring the absence of an organ term is what keeps "Pancreatic Neoplasms"
 * out while letting "Solid Tumor, Adult" through, without either a whole-string
 * anchor or an open-ended substring match.
 */
export function isPanTumorCondition(condition: string): boolean {
  const normalized = stripDiacritics(condition).trim();
  return GENERIC_TUMOR_PATTERN.test(normalized) && organsIn(normalized).size === 0;
}
