/**
 * Fabricated pathology reports, bundled in-repo per §9.1.
 *
 * They are the fixture corpus the redaction engine is tested against. (They
 * were also offered on the search form until 2026-10-15; removed because the
 * country-labeled buttons read like a country picker to a real patient.) Format
 * spread is the point — §4 notes the original pattern set was tuned to a single
 * US report layout, so each report here uses its own region's label conventions
 * (`Date of Birth` vs `DOB`, `NHS Number`, `Consultant` vs `Attending
 * Physician`, `Accession #` vs `Specimen ID`).
 *
 * Every report is invented. Patient names, identifiers, clinicians, and
 * facilities are fictional; identifier values use obviously-placeholder digits.
 */

export interface SampleReport {
  id: string;
  label: string;
  country: string;
  /** Which label conventions this report exercises. */
  formatNotes: string;
  text: string;
}

const US_REPORT = `================================================================
NORTHWOLD MEDICAL CENTER — DEPARTMENT OF PATHOLOGY
SURGICAL PATHOLOGY & MOLECULAR DIAGNOSTICS REPORT
================================================================
PATIENT NAME:   Sample, Alex (Synthetic Patient)   FACILITY: Northwold Main Hospital
MRN:            0000-00000                         DATE OF COLLECTION: 01/14/2026
DOB:            05/14/1965 (Age: 60)               SPECIMEN ID: SP-00-00000
ATTENDING PHYSICIAN: Dr. Marla Quinton, MD         PATHOLOGIST: Dr. H. Ferreira, MD
================================================================

CLINICAL HISTORY & INDICATION:
60-year-old female presenting with progressive abdominal pain, early satiety,
and a 14-lb weight loss over 6 weeks. Imaging demonstrates a hypoattenuating
mass in the body/tail of the pancreas with multiple bilobar hepatic lesions
concerning for metastasis.

SPECIMEN(S) RECEIVED:
Part 1: Core biopsy, liver lesion (Lesion A)
Part 2: Core biopsy, pancreatic body mass (Lesion B)

FINAL DIAGNOSIS:
Pancreatic ductal adenocarcinoma, moderately to poorly differentiated,
with metastatic involvement of the liver. Stage IV.

IMMUNOHISTOCHEMISTRY (IHC) PANEL:
- Cytokeratin 7 (CK7):        POSITIVE (Strong, diffuse)
- Cytokeratin 20 (CK20):      NEGATIVE
- CDX2:                       WEAK POSITIVE (Focal)
- HER2 / neu (IHC):           NEGATIVE (Score 0)
- PD-L1 (TPS):                <1% (Negative)

MOLECULAR DIAGNOSTICS / NEXT-GENERATION SEQUENCING (NGS - 520 Gene Panel):
- KRAS Mutation:              POSITIVE (p.Gly12Asp / G12D) — Variant Allele Frequency: 38.4%
- TP53 Mutation:              POSITIVE (p.R273H) — Variant Allele Frequency: 41.2%
- CDKN2A Loss:                POSITIVE (Homozygous deletion)
- BRCA1 / BRCA2:              WILD-TYPE (Negative for pathogenic mutations)
- PALB2:                      WILD-TYPE (Negative)
- NTRK1 / NTRK2 / NTRK3:      NO FUSION DETECTED
- Microsatellite Status:      MSS (Microsatellite Stable — 100% of loci stable)
- Tumor Mutational Burden:    TMB-Low (3.8 mutations/Mb)

LABORATORY VALUES (BASELINE):
- eGFR: 68 mL/min/1.73m² (Normal renal function)
- Total Bilirubin: 1.1 mg/dL

Electronically signed by Dr. H. Ferreira, MD
Contact: pathology@example.org | (555) 010-0100
`;

const UK_REPORT = `NORTH PENNINE NHS FOUNDATION TRUST
Department of Cellular Pathology
HISTOPATHOLOGY REPORT

Patient Name: SAMPLE, Jordan
Date of Birth: 22/09/1958
NHS Number: 000 000 0000
Hospital Number: NP0000000
Consultant: Dr Imogen Castellan
Requesting Clinician: Dr Peter Oyelaran
Accession #: HX-00-00000
Date of Receipt: 03/02/2026

CLINICAL DETAILS:
67 year old male. Haemoptysis and weight loss. CT demonstrates a right upper
lobe mass with mediastinal lymphadenopathy.

SPECIMEN:
Right upper lobe, EBUS-guided transbronchial needle aspiration.

MACROSCOPIC DESCRIPTION:
Three cores of pale tissue, largest measuring 12 mm.

DIAGNOSIS:
Non-small cell lung carcinoma, adenocarcinoma subtype. Stage IIIB.

IMMUNOHISTOCHEMISTRY:
- TTF-1:        POSITIVE
- p40:          NEGATIVE
- PD-L1 (TPS):  65% (High expression)

MOLECULAR:
- EGFR:         Exon 19 deletion DETECTED
- ALK:          NO REARRANGEMENT DETECTED
- ROS1:         NO REARRANGEMENT DETECTED
- KRAS:         WILD-TYPE

Reported by: Dr Imogen Castellan, Consultant Histopathologist
Enquiries: 020 0000 0000 | cellularpathology@example.org
`;

const IRELAND_REPORT = `ST. BRENDAN'S UNIVERSITY HOSPITAL
Histopathology & Molecular Diagnostics

Patient's Name: Sample, Niamh
D.O.B.: 11/03/1972
IHI Number: 000 000 0000
Chart Number: SB-000000
Treating Physician: Dr. Cormac Ballinderry
Reporting Pathologist: Dr. Aoife Tremayne
Case #: SBH-00-0000
Specimen Received: 18/01/2026

CLINICAL HISTORY:
A 53-year-old female with a palpable left breast mass and axillary
lymphadenopathy. Family history of breast cancer.

SPECIMEN:
Left breast, ultrasound-guided core biopsy. Left axillary node biopsy.

FINAL DIAGNOSIS:
Invasive ductal carcinoma of the breast, grade 3, with axillary nodal
involvement. Stage III.

IMMUNOHISTOCHEMISTRY:
- Oestrogen Receptor (ER):    NEGATIVE (0%)
- Progesterone Receptor (PR): NEGATIVE (0%)
- HER2 (IHC):                 NEGATIVE (Score 1+)
- Ki-67:                      68%

MOLECULAR / GERMLINE TESTING:
- BRCA1:                      PATHOGENIC VARIANT DETECTED (c.5266dupC)
- BRCA2:                      NO PATHOGENIC VARIANT DETECTED
- PIK3CA:                     WILD-TYPE
- HRD Status:                 HRD-positive

Signed: Dr. Aoife Tremayne, Consultant Pathologist
Contact: histopathology@example.org | 01 000 0000
`;

const AUSTRALIA_REPORT = `TASMAN BAY PATHOLOGY SERVICES
Anatomical Pathology Report

Patient: SAMPLE, Riley
Date of Birth: 07/06/1966
Medicare Number: 0000 00000 0
UR Number: TB000000
Referring Doctor: Dr. Harriet Ngata
Pathologist: Dr. Declan Marchetti
Laboratory Reference: TBP-00-00000
Collection Date: 22/01/2026

CLINICAL NOTES:
Aged 59, male. Screening colonoscopy identified a sigmoid mass. Staging CT
shows hepatic metastases.

SPECIMEN:
Sigmoid colon, endoscopic biopsy.

DIAGNOSIS:
Adenocarcinoma of the colon, moderately differentiated, with hepatic
metastases. Stage IV.

IMMUNOHISTOCHEMISTRY:
- MLH1:         LOSS OF EXPRESSION
- PMS2:         LOSS OF EXPRESSION
- MSH2:         RETAINED
- MSH6:         RETAINED

MOLECULAR:
- Microsatellite Status:   MSI-H (Microsatellite Instability High)
- BRAF:                    POSITIVE (V600E)
- KRAS:                    WILD-TYPE
- NRAS:                    WILD-TYPE
- Tumour Mutational Burden: TMB-High (24.1 mutations/Mb)

Authorised by Dr. Declan Marchetti
Enquiries: (07) 0000 0000 | anatpath@example.org
`;

export const SAMPLE_REPORTS: SampleReport[] = [
  {
    id: 'us_northwold_pancreatic',
    label: 'United States — pancreatic adenocarcinoma, Stage IV',
    country: 'United States',
    formatNotes: 'US layout: PATIENT NAME / MRN / DOB / ATTENDING PHYSICIAN / SPECIMEN ID, two-column header.',
    text: US_REPORT,
  },
  {
    id: 'uk_pennine_nsclc',
    label: 'United Kingdom — non-small cell lung cancer, Stage IIIB',
    country: 'United Kingdom',
    formatNotes: 'NHS layout: Date of Birth / NHS Number / Hospital Number / Consultant / Accession #.',
    text: UK_REPORT,
  },
  {
    id: 'ie_brendans_breast',
    label: 'Ireland — invasive ductal breast carcinoma, Stage III',
    country: 'Ireland',
    formatNotes: "Irish layout: Patient's Name / D.O.B. / IHI Number / Chart Number / Treating Physician / Case #.",
    text: IRELAND_REPORT,
  },
  {
    id: 'au_tasman_colorectal',
    label: 'Australia — colorectal adenocarcinoma, Stage IV',
    country: 'Australia',
    formatNotes: 'Australian layout: Patient / Medicare Number / UR Number / Referring Doctor / Laboratory Reference.',
    text: AUSTRALIA_REPORT,
  },
];
