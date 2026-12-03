/**
 * The "after osimertinib" case (2026-10-14), end to end.
 *
 * A beta profile, "osimertinib for 18 months, then the cancer grew again",
 * got NCT04181060 ("Osimertinib With or Without Bevacizumab as Initial
 * Treatment"; "Prior treatment with an EGFR TKI is not allowed") as the AI's
 * pick, and missed two trials built for exactly that patient. Three causes:
 * the line-of-therapy check switched off whenever the report named drugs
 * without counting lines; the AI saw only the first 1,200 characters of
 * criteria, before the TKI rule; and the registry search used the report's
 * spelling, "EGFR exon 19 deletion", which most trials do not.
 *
 * Extraction: redaction/progressedOnTreatment.test.ts. Search:
 * retrieval/geneSearch.test.ts.
 *
 * The real-trial wordings below come from a scan of 102 flagged trials over
 * 25 beta profiles, every one read; the "not withheld" cases were each a
 * false catch on the way.
 */

import { describe, expect, it } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import { assessLineOfTherapy, assessLineOfTherapyFor } from '@/lib/retrieval/lineOfTherapy';
import { buildMatchRequestBody } from './proxyProvider';

const inclusion = (text: string) => `Inclusion Criteria:\n* ${text}\n\nExclusion Criteria:\n* Pregnancy`;

const EGFR_PATIENT: PatientProfile = {
  relationship: 'self', age: 58, biologicalSex: 'female', cancerType: 'Non-Small Cell Lung Cancer',
  cancerStage: 'Stage IV', biomarkers: ['EGFR exon 19 deletion'], priorTherapyLines: null,
  priorTreatments: 'osimertinib', progressedOnTreatment: true,
  country: 'United States', countryCode: 'US', locationText: 'Houston, TX', travelWillingness: 'willing_with_grant', language: 'en',
};

function candidate(overrides: Partial<TrialCandidate>): TrialCandidate {
  return {
    candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null, source: 'clinicaltrials_gov',
    tiers: ['tierA_national'], title: 'Sample Study', phase: 'Phase 2', studyType: 'Interventional',
    primaryPurpose: 'TREATMENT', minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
    conditions: ['Non-Small Cell Lung Cancer'], biomarkers: ['EGFR'], recruitingStatus: 'recruiting', briefSummary: '',
    sites: [], studyUrl: 'https://clinicaltrials.gov/study/NCT00000001', lastSyncedUtc: null, synthetic: true,
    ...overrides,
  };
}

describe('the line-of-therapy check with "treated before" and no count', () => {
  const nct04181060 = inclusion(
    'Patient must not have received any prior treatment with an anti-VEGF agent\n* NOTE: Prior treatment with an EGFR TKI is not allowed\n* Patient must not have had any prior systemic treatment for metastatic disease',
  );

  it('flags the trial the AI picked', () => {
    expect(assessLineOfTherapy(nct04181060, null, true).fit).toBe('requires_untreated');
    expect(assessLineOfTherapy(nct04181060, null, false).fit).toBe('unknown');
  });

  it('never stands in for zero', () => {
    expect(assessLineOfTherapy(inclusion('Previously treated metastatic disease.'), null, true).fit).not.toBe(
      'requires_prior_therapy',
    );
  });

  it('reads a first-line title', () => {
    const fit = assessLineOfTherapyFor(
      { eligibilityCriteria: inclusion('Stage IV NSCLC.'), title: 'Osimertinib and Tegavivint as First-Line Therapy' },
      EGFR_PATIENT,
    ).fit;
    expect(fit).toBe('requires_untreated');
  });

  it.each([
    ['a drug-specific rule', 'Participants must not have received prior therapy with docetaxel for this disease'],
    ['"naive to" one drug class', 'BRAF V600 mutant melanoma patients who are treatment naive to BRAF/MEK inhibitors'],
    ['a permission', 'A patient may be treatment naïve. However, prior systemic treatments for metastatic uveal melanoma are allowed.'],
    ['"no prior treatment is required"', 'Cohort B and C: no prior treatment is required. There is no limit on the number of prior lines.'],
    ['one site', 'No prior treatment for leptomeningeal metastasis'],
    ['one cohort', 'For Cohort 3 and Cohort 4, participants who have previously untreated advanced NSCLC'],
    ['"progression with first line"', 'Documented disease progression with first line FOLFIRINOX or NALIRIFOX therapy'],
    ['"progression while on ... first-line"', 'Radiological progression while on a previous continuous treatment with first-line Osimertinib'],
    ['"at least 1 but not more than 3"', 'Must have had at least 1 but not more than 3 prior lines of systemic therapy. Patients who decline the standard of care first-line therapy are eligible.'],
    ['a long "received ... in the first line setting"', 'Patients must have received treatment with enfortumab vedotin plus pembrolizumab in the first line setting'],
    ['gene-approval wording', 'Patients may not have a molecular alteration in ALK, ROS1 or EGFR for which first-line FDA approved targeted therapy exists.'],
  ])('does not withhold for %s', (_label, text) => {
    expect(assessLineOfTherapy(inclusion(text), null, true).fit).not.toBe('requires_untreated');
  });

  it('reads "no prior chemotherapy" as a conflict only after chemotherapy', () => {
    const text = inclusion('No prior chemotherapy for prostate cancer');
    expect(assessLineOfTherapy(text, null, true, { priorTreatments: 'leuprolide, enzalutamide' }).fit).not.toBe(
      'requires_untreated',
    );
    expect(assessLineOfTherapy(text, null, true, { priorTreatments: 'docetaxel' }).fit).toBe('requires_untreated');
  });

  it('does not read "finished the first line" in a title as untreated-only', () => {
    const title = 'Phase 2 Study for the Patient Who Has Diagnosed With NSCLC and Finished the First Line Stand Treatment';
    expect(assessLineOfTherapy(inclusion('Stage IV.'), null, true, { title }).fit).not.toBe('requires_untreated');
  });
});

describe('the other direction, for an untreated patient', () => {
  it.each([
    ['"prior to" a start date', 'At least one intact brain metastasis at baseline prior to TKI therapy initiation'],
    ['a wash-out', 'At least 3 weeks wash-out period from treatment since prior chemotherapy or radiation therapy is required'],
    ['"up to 5 prior"', 'Patients may have received up to 5 prior lines of systemic therapy'],
    ['a cohort-only rule', 'Cohorts A and B only: the fresh tumor specimen must be obtained after progression on the prior therapy.'],
    ['"without prior systemic therapy"', 'Prior systemic therapy is allowed. Patients with locoregional relapses are allowed to enroll without prior systemic therapy'],
  ])('does not require prior therapy for %s', (_label, text) => {
    expect(assessLineOfTherapy(inclusion(text), 0).fit).not.toBe('requires_prior_therapy');
  });

  it('does not read an either-way title as treated-only', () => {
    const title = 'Conditioning in Older Patients With Refractory and Relapsed AML and High-risk Myelodysplastic Syndrome';
    expect(assessLineOfTherapy(inclusion('Adults 60 or older.'), 0, false, { title }).fit).not.toBe(
      'requires_prior_therapy',
    );
  });
});

describe('what the AI is sent', () => {
  it('leaves out a clear line-of-therapy conflict before the 40-trial cut', () => {
    const firstLine = candidate({
      candidateId: 'NCT04181060', nctId: 'NCT04181060',
      title: 'Osimertinib With or Without Bevacizumab as Initial Treatment for Patients With EGFR-Mutant Lung Cancer',
      eligibilityCriteria: inclusion('Patient must not have had any prior systemic treatment for metastatic disease'),
    });
    const afterOsimertinib = candidate({
      candidateId: 'NCT07315113', nctId: 'NCT07315113',
      title: 'Study of NXP900 With Osimertinib in Subjects With Advanced, EGFR-Mutated NSCLC',
      eligibilityCriteria: inclusion('Prior treatment with osimertinib as first or second line'),
    });
    const sent = buildMatchRequestBody(EGFR_PATIENT, [firstLine, afterOsimertinib], 'en').candidates.map((c) => c.nctId);
    expect(sent).toEqual(['NCT07315113']);
  });
});
