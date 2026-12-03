/**
 * Label-anchored identifier patterns. Design doc §4.
 *
 * §4 rec 1 notes the original set was tuned to one US report format. Synonyms
 * here cover US, UK/NHS, Irish, and Australian conventions for each field.
 * Adding a region means adding synonyms to an existing field, not a new pass.
 */

export interface LabelSpec {
  /** Canonical field name, shown in the Scrub Receipt. */
  field: string;
  synonyms: string[];
}

export const IDENTIFIER_LABELS: LabelSpec[] = [
  {
    field: 'Patient Name',
    synonyms: [
      'PATIENT NAME',
      "PATIENT'S NAME",
      'PATIENT FULL NAME',
      'PT NAME',
      'PATIENT',
      'NAME OF PATIENT',
    ],
  },
  {
    field: 'Date of Birth',
    synonyms: ['DOB', 'D.O.B.', 'DATE OF BIRTH', 'BIRTH DATE', 'DATE OF BIRTH (DOB)'],
  },
  {
    field: 'Medical Record Number',
    synonyms: [
      'MRN',
      'MEDICAL RECORD NUMBER',
      'MEDICAL RECORD NO',
      'HOSPITAL NUMBER',
      'HOSPITAL NO',
      'CHART NUMBER',
      'CHART NO',
      'UNIT NUMBER',
      'UR NUMBER',
      'PATIENT ID',
      'HEALTH RECORD NUMBER',
    ],
  },
  {
    field: 'National Health Identifier',
    synonyms: [
      'NHS NUMBER',
      'CHI NUMBER',
      'IHI NUMBER',
      'PPS NUMBER',
      'PPSN',
      'MEDICARE NUMBER',
      'SSN',
      'SOCIAL SECURITY NUMBER',
      'NATIONAL INSURANCE NUMBER',
    ],
  },
  {
    field: 'Physician',
    synonyms: [
      'ATTENDING PHYSICIAN',
      'ATTENDING',
      'CONSULTANT',
      'ORDERING PHYSICIAN',
      'ORDERING PROVIDER',
      'REFERRING PHYSICIAN',
      'REFERRING CLINICIAN',
      'REFERRING DOCTOR',
      'REQUESTING CLINICIAN',
      'REQUESTING PHYSICIAN',
      'TREATING PHYSICIAN',
      'TREATING CLINICIAN',
      'CLINICIAN',
    ],
  },
  {
    field: 'Pathologist',
    synonyms: [
      'PATHOLOGIST',
      'REPORTING PATHOLOGIST',
      'CONSULTANT PATHOLOGIST',
      'REPORTED BY',
      'VERIFIED BY',
      'SIGNED OUT BY',
      'AUTHORISED BY',
      'AUTHORIZED BY',
      'SIGNED',
    ],
  },
  {
    field: 'Specimen Identifier',
    synonyms: [
      'SPECIMEN ID',
      'SPECIMEN NO',
      'SPECIMEN NUMBER',
      'ACCESSION',
      'ACCESSION NUMBER',
      'ACCESSION NO',
      'CASE NUMBER',
      'CASE NO',
      'CASE',
      'LAB NUMBER',
      'LABORATORY REFERENCE',
      'LAB REFERENCE',
      'SURGICAL PATHOLOGY NUMBER',
    ],
  },
  {
    field: 'Contact Details',
    synonyms: ['PATIENT ADDRESS', 'ADDRESS', 'TELEPHONE', 'PHONE', 'CONTACT NUMBER', 'CONTACT', 'ENQUIRIES', 'EMAIL'],
  },
];

/**
 * Non-identifying labels. These are never redacted — they exist so the value
 * scanner knows where one field ends and the next begins on a shared line, and
 * so format recognition can tell a pathology report from arbitrary text.
 */
export const STRUCTURAL_LABELS: string[] = [
  'FACILITY',
  'HOSPITAL',
  'DEPARTMENT',
  'DATE OF COLLECTION',
  'COLLECTION DATE',
  'DATE OF RECEIPT',
  'DATE RECEIVED',
  'SPECIMEN RECEIVED',
  'CLINICAL HISTORY',
  'CLINICAL DETAILS',
  'CLINICAL NOTES',
  'CLINICAL HISTORY & INDICATION',
  'INDICATION',
  'SPECIMEN',
  'SPECIMEN(S) RECEIVED',
  'GROSS DESCRIPTION',
  'MACROSCOPIC DESCRIPTION',
  'MICROSCOPIC EXAMINATION',
  'MICROSCOPIC DESCRIPTION',
  'DIAGNOSIS',
  'FINAL DIAGNOSIS',
  'IMMUNOHISTOCHEMISTRY',
  'IMMUNOHISTOCHEMISTRY (IHC) PANEL',
  'MOLECULAR',
  'MOLECULAR DIAGNOSTICS',
  'MOLECULAR / GERMLINE TESTING',
  'NEXT-GENERATION SEQUENCING',
  'LABORATORY VALUES',
  'COMMENT',
  'COMMENTS',
  'SYNOPTIC REPORT',
  'STAGE',
  'STAGING',
  'HISTOLOGY',
];

/** Section headers that mark a diagnosis block, used to scope cancer-type extraction. */
export const DIAGNOSIS_HEADERS = ['FINAL DIAGNOSIS', 'DIAGNOSIS', 'PATHOLOGIC DIAGNOSIS', 'HISTOLOGIC DIAGNOSIS'];

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Every known label, longest first. Longest-first matters: `ACCESSION NUMBER`
 * must be tried before `ACCESSION`, or the boundary lookahead stops in the
 * middle of the longer label.
 */
export function allKnownLabels(): string[] {
  const labels = [...IDENTIFIER_LABELS.flatMap((spec) => spec.synonyms), ...STRUCTURAL_LABELS];
  return [...new Set(labels)].sort((a, b) => b.length - a.length);
}
