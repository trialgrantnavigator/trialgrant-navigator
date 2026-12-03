/**
 * Exclusion lines that bar earlier treatment (Muse test, 2026-11-06). This
 * check read only the inclusion criteria, so these reached treated patients:
 * NCT07218380 (bladder, after enfortumab and pembrolizumab), NCT07409272
 * (pancreatic, after FOLFIRINOX), NCT05639972 (anal, after chemoradiation).
 * Run over 4,667 recruiting trials and every catch read.
 */

import { describe, expect, it } from 'vitest';
import { assessLineOfTherapy } from './lineOfTherapy';

const criteria = (exclusion: string, inclusion = 'Age 18 or older') =>
  `Inclusion Criteria:\n\n* ${inclusion}\n\nExclusion Criteria:\n\n* ${exclusion}\n* Pregnancy`;

const progressed = (text: string) => assessLineOfTherapy(text, null, true).fit;
const namedOnly = (text: string) => assessLineOfTherapy(text, null, false, { priorTreatments: 'carboplatin, paclitaxel' }).fit;

describe('an exclusion barring prior systemic treatment', () => {
  it.each([
    'Have received prior systemic therapy for locally advanced or metastatic urothelial cancer (mUC).', // NCT07218380
    'Participant has received any prior systemic therapy for their metastatic PDAC (except with up to 2 doses of mFOLFOX6).', // NCT07409272
    'Has received prior systemic anticancer therapy for their metastatic NSCLC', // NCT07221474
    'Prior systemic therapy for locally advanced or metastatic HCC', // NCT06526104
    'Previous systemic treatment for breast cancer;', // NCT06868017
  ])('rules out a patient whose cancer grew on treatment: %s', (line) => {
    expect(progressed(criteria(line))).toBe('requires_untreated');
  });

  it('rules out a patient with any named treatment when it covers this cancer at any point', () => {
    const line = 'Have received prior systemic therapy or definitive chemoradiation for the cancer that is being treated on this protocol.'; // NCT05639972
    expect(namedOnly(criteria(line))).toBe('requires_untreated');
    expect(namedOnly(criteria('Prior systemic treatment for ovarian cancer.'))).toBe('requires_untreated'); // NCT05009082
  });

  it('needs more than a named treatment when it covers only metastatic disease', () => {
    // Tamoxifen after surgery says nothing of treatment for metastatic disease.
    expect(namedOnly(criteria('Prior systemic therapy for metastatic disease'))).toBe('unknown');
  });

  it('counts a stated number of prior lines', () => {
    expect(assessLineOfTherapy(criteria('Prior systemic therapy for metastatic disease'), 2).fit).toBe('requires_untreated');
    expect(assessLineOfTherapy(criteria('Prior systemic therapy for metastatic disease'), 0).fit).not.toBe('requires_untreated');
  });

  it.each([
    'Previous systemic therapy for other forms of cancer within the last six months.', // NCT06687876
    'Prior systemic treatment for breast cancer or other malignancies within 5 years of treatment enrollment', // NCT06831955
    'Prior systemic therapy for gastric cancer (neoadjuvant cohort).', // NCT07685704
    'Prior systemic therapy for metastatic prostate cancer. Prior ADT is allowed.', // NCT05560659
    'Prior systemic therapy for prostate cancer other than protocol-allowed neoadjuvant androgen deprivation therapy.', // NCT07426094
    'Cohort B: prior systemic therapy for metastatic disease',
    'Prior systemic therapy for renal cell carcinoma, unless the investigator can provide evidence of benefit', // NCT07630363
  ])('leaves a line that is narrower than that: %s', (line) => {
    expect(progressed(criteria(line))).not.toBe('requires_untreated');
  });

  it('leaves a trial whose inclusion criteria ask for prior treatment', () => {
    const text = criteria('Prior systemic therapy for metastatic disease', 'Progressed after at least one prior line of therapy');
    expect(progressed(text)).not.toBe('requires_untreated');
  });

  it('says nothing about a patient with no treatment on record', () => {
    expect(assessLineOfTherapy(criteria('Prior systemic therapy for breast cancer'), null, false).fit).toBe('unknown');
  });
});
