import { describe, expect, it } from 'vitest';
import type { TrialCandidate } from '@/types';
import { evaluateStageCompatibility } from './stageCompatibility';

const trial = (eligibilityCriteria: string): TrialCandidate => ({
  candidateId: 'X', nctId: 'NCT00000000', localTrialId: null, source: 'clinicaltrials_gov', tiers: [],
  title: 'A trial', phase: 'PHASE3', studyType: 'INTERVENTIONAL', primaryPurpose: 'TREATMENT',
  minAgeYears: 18, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria,
  conditions: ['Breast Cancer'], biomarkers: [], recruitingStatus: 'RECRUITING', briefSummary: '',
  sites: [], studyUrl: '', lastSyncedUtc: null, synthetic: false,
});
const criteria = (exclusion: string) =>
  `Inclusion Criteria:\n\n* Age 18 or older\n* HER2 positive breast cancer\n\nExclusion Criteria:\n\n${exclusion}\n* Pregnancy`;

// NCT05232916 (GLSI-100), shown to the beta's Stage IV HER2+ breast profile
// on 2026-10-09, excludes metastatic disease in its exclusion criteria.
describe('stage gate reads exclusions that rule out metastatic disease', () => {
  it.each([
    '* Stage IV cancer or metastatic breast cancer at any time',
    '* Evidence of metastatic disease',
    '1. Metastatic breast cancer',
    '- Distant metastases',
    '* Prior diagnosis of stage IV disease',
  ])('excludes a Stage IV patient: %s', (line) => {
    expect(evaluateStageCompatibility(trial(criteria(line)), 'Stage IV')).toBe('mismatch');
  });

  it.each([
    '* Known untreated brain metastases',
    '* Metastatic disease to the central nervous system that is symptomatic',
    '* Active CNS metastases or leptomeningeal disease',
    '* Patients with metastatic disease must have measurable disease',
    '* History of another malignancy within 3 years',
    // Real trials for metastatic patients that exclude only a subset:
    '* Metastatic disease deemed R0 resectable upfront or after induction therapy', // NCT04689347
    '* Metastatic disease defined as greater than or equal 3 lesions based on CT and Bone Scan', // NCT05209243
  ])('leaves metastatic trials alone: %s', (line) => {
    expect(evaluateStageCompatibility(trial(criteria(line)), 'Stage IV')).toBe('compatible');
  });

  it('only applies to a patient stated as Stage IV', () => {
    const t = trial(criteria('* Stage IV cancer or metastatic breast cancer at any time'));
    expect(evaluateStageCompatibility(t, 'Stage III')).toBe('compatible');
    expect(evaluateStageCompatibility(t, '')).toBe('compatible');
  });

  it('ignores the same words in the inclusion section', () => {
    const t = trial('Inclusion Criteria:\n\n* Metastatic breast cancer\n\nExclusion Criteria:\n\n* Pregnancy');
    expect(evaluateStageCompatibility(t, 'Stage IV')).toBe('compatible');
  });
});

// Muse test, 2026-11-06: both reached Stage IV beta profiles. The rule read
// only "Distant metastases..." and "Evidence of...", not the same line opened
// with who it is about or how it is known. A scan of 4,667 recruiting trials
// added 48 catches, every one read: 45 right, 3 wrong (below).
describe('exclusion lines that open with who they are about', () => {
  const excluding = (line: string, title = 'A Breast Cancer Trial') =>
    ({
      title,
      conditions: ['Breast Cancer'],
      eligibilityCriteria: `Inclusion Criteria:\n\n* Breast cancer\n\nExclusion Criteria:\n\n* ${line}`,
    }) as TrialCandidate;

  it('hides a trial that excludes Stage IV however the line opens', () => {
    for (const line of [
      // NCT07214532
      'Patient with distant metastases of breast cancer beyond regional lymph nodes (stage IV according to AJCC 8th edition) and/or evidence of recurrence after curative surgery.',
      // NCT06953882
      'Definitive clinical or radiologic evidence of distant metastases of breast cancer beyond regional lymph nodes (stage IV according to AJCC 8th edition) and/or evidence of recurrence after curative surgery.',
      'Clinical or radiographic evidence of metastatic disease',
      'Participants with known metastatic disease.',
      'Patients who have stage IV Disease',
    ]) {
      expect(evaluateStageCompatibility(excluding(line), 'Stage IV')).toBe('mismatch');
    }
  });

  it('leaves a line that sets a condition on metastatic patients', () => {
    for (const line of [
      'Patients with metastatic disease must have measurable lesions',
      'Patients with stage IV disease may enroll if treated',
    ]) {
      expect(evaluateStageCompatibility(excluding(line), 'Stage IV')).toBe('compatible');
    }
  });

  it('leaves a trial whose own title is about metastases', () => {
    // NCT05797077 and NCT05815082 are for liver metastases: "distant" there
    // means other than the liver.
    const line = 'Patients with distant metastases to other sites, including the pelvis, ovaries, peritoneum, etc.';
    const trial = excluding(line, 'Postoperation Maintenance Therapy for Resectable Liver Metastases of Colorectal Cancer');
    expect(evaluateStageCompatibility(trial, 'Stage IV')).toBe('compatible');
  });

  it('leaves a line that excludes only some Stage IV patients', () => {
    // NCT07439484, exercise during treatment.
    const line = 'Patients with stage IV disease taking a palliative treatment approach without a clearly defined end of treatment';
    expect(evaluateStageCompatibility(excluding(line), 'Stage IV')).toBe('compatible');
  });
});
