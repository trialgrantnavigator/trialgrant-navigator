/**
 * Tests for the line-of-therapy pre-screen.
 *
 * A trial marked "requires untreated" is withheld from every previously
 * treated patient, so a false flag hides a trial from exactly the people it
 * may be written for. The real-registry phrasings below are the ones that
 * were misread.
 */

import { describe, expect, it } from 'vitest';
import { assessLineOfTherapy } from './lineOfTherapy';

const inclusion = (text: string) => `Inclusion Criteria:\n* ${text}\n\nExclusion Criteria:\n* Pregnancy`;

describe('assessLineOfTherapy', () => {
  describe('"first-line" describing treatment already given', () => {
    it.each([
      'Patients with ovarian cancer or prostate cancer must have had approved first-line chemotherapy.',
      'Neoadjuvant or adjuvant systemic therapy may count as the first line if the participant progressed within 6 months.',
      'Also patients who receive nal-Irinotecan/5-FU/Leucovorin as palliative first line are eligible.',
      'Radiographic progression after first-line FOLFIRINOX.',
      'Disease progression on or after first-line therapy for metastatic disease.',
    ])('does not withhold from a previously treated patient: %s', (text) => {
      expect(assessLineOfTherapy(inclusion(text), 1).fit).not.toBe('requires_untreated');
    });

    it('treats a strong "after first-line" phrasing as requiring prior therapy', () => {
      expect(assessLineOfTherapy(inclusion('Progressed after first-line gemcitabine.'), 0).fit).toBe('requires_prior_therapy');
    });
  });

  describe('genuinely untreated-only trials', () => {
    it.each([
      'Eligible for first-line treatment of metastatic pancreatic adenocarcinoma.',
      'Treatment-naive metastatic disease.',
      'No prior systemic therapy for metastatic disease.',
      // NCT04181060's actual wording. "received" was the only verb this
      // pattern recognized; a real trial used "had" instead and matched
      // nothing, so a previously treated patient never saw the flag at all.
      'Patient must not have had any prior systemic treatment for metastatic disease.',
    ])('still withholds from a previously treated patient: %s', (text) => {
      expect(assessLineOfTherapy(inclusion(text), 1).fit).toBe('requires_untreated');
    });

    it('is compatible for an untreated patient', () => {
      expect(assessLineOfTherapy(inclusion('Treatment-naive metastatic disease.'), 0).fit).toBe('compatible');
    });
  });

  describe('real registry wording for previously treated patients', () => {
    it.each([
      ['NCT05379985', 'Treatment naive or have received prior standard therapy appropriate for tumor type.'],
      ['NCT06026410', 'Arm 1: Patients who have progressed on, or are refractory to, standard of care treatment. Arm 2: previously untreated RCC.'],
      ['NCT07644559', 'VS-7375 + cetuximab (2L PDAC): Received only 1 prior Tx in the metastatic setting. VS-7375 + cetuximab (1L PDAC): Treatment-naive.'],
      ['generic', 'Received at least 1 prior systemic therapy for advanced disease. No prior systemic therapy in Cohort C.'],
    ])('%s is not withheld from a patient with one prior line', (_id, text) => {
      expect(assessLineOfTherapy(inclusion(text), 1).fit).not.toBe('requires_untreated');
    });

    it('keeps an either-or arm open to untreated patients too', () => {
      const text = inclusion('VS-7375 + cetuximab (2L PDAC): Received only 1 prior Tx. VS-7375 + cetuximab (1L PDAC): Treatment-naive or received ≤ 1 cycle of SoC.');
      expect(assessLineOfTherapy(text, 0).fit).toBe('compatible');
      expect(assessLineOfTherapy(inclusion('Treatment naive or have received prior standard therapy.'), 0).fit).toBe('compatible');
    });

    it('recognizes "at least 1 prior systemic therapy" as requiring prior treatment', () => {
      expect(assessLineOfTherapy(inclusion('Received at least 1 prior systemic therapy.'), 0).fit).toBe('requires_prior_therapy');
    });
  });

  it('leaves trials with both untreated and previously treated cohorts to the model', () => {
    const text = inclusion(
      'Cohort A: no prior systemic therapy for metastatic disease. Cohort B: previously treated with one line of therapy.',
    );
    expect(assessLineOfTherapy(text, 1).fit).toBe('compatible');
    expect(assessLineOfTherapy(text, 0).fit).toBe('compatible');
  });

  it('still flags a trial requiring prior therapy for an untreated patient', () => {
    expect(assessLineOfTherapy(inclusion('Previously treated metastatic disease.'), 0).fit).toBe('requires_prior_therapy');
  });

  it('only reads the inclusion criteria', () => {
    const text = 'Inclusion Criteria:\n* Metastatic disease\n\nExclusion Criteria:\n* Treatment-naive patients';
    expect(assessLineOfTherapy(text, 1).fit).toBe('unknown');
  });

  it('says nothing when prior therapy is not stated', () => {
    expect(assessLineOfTherapy(inclusion('Treatment-naive.'), null).fit).toBe('unknown');
  });
});
