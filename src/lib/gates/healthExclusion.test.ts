/**
 * Trials that exclude what a report says about the patient's health (Muse
 * test, 2026-11-06): NCT07094113 reached a patient living with HIV, NCT06324357
 * and NCT06251544 a patient with an ejection fraction of 40%. Run over 4,667
 * recruiting trials and read; the lines below are real unless noted.
 */

import { describe, expect, it } from 'vitest';
import { extractHealthFindings } from '@/lib/redaction/extract';
import { buildMatchRequestBody } from '@/lib/matching/proxyProvider';
import { BETA_PROFILES } from '@/data/betaProfiles';
import type { PatientProfile, TrialCandidate } from '@/types';
import { evaluateCandidateGates, recordableDrops, type DroppedTrial } from '.';
import { evaluateHealthExclusion } from './healthExclusion';

const trial = (exclusion: string, inclusion = 'Age 18 or older') =>
  ({
    eligibilityCriteria: `Inclusion Criteria:\n\n* ${inclusion}\n\nExclusion Criteria:\n\n* ${exclusion}\n* Pregnancy`,
  }) as TrialCandidate;

const HIV = { hiv: true, ejectionFraction: null };
const EF40 = { hiv: false, ejectionFraction: 40 };

describe('extractHealthFindings', () => {
  it.each([
    'Other health: HIV, well controlled on medication for 15 years.',
    'Patient is living with HIV.',
    'History of HIV infection, on antiretroviral therapy.',
    'He is HIV-positive.',
    'HIV test: positive',
  ])('reads HIV from: %s', (text) => {
    expect(extractHealthFindings(text).hiv).toBe(true);
  });

  it.each([
    'HIV negative.',
    'HIV: negative',
    'HIV antibody non-reactive.',
    'Negative for HIV.',
    'No history of HIV.',
    'Denies HIV.',
    'HIV test pending.',
    'Her husband is living with HIV.',
    'Recommend HIV testing before treatment.',
    'Infectious disease panel ordered: HIV, HBV, HCV.',
  ])('leaves blank: %s', (text) => {
    expect(extractHealthFindings(text).hiv).toBe(false);
  });

  it.each([
    ['Other health: heart failure, heart pumping at 40% (ejection fraction 40%).', 40],
    ['LVEF of 35% on echo.', 35],
    ['Echo: EF 55%.', 55],
  ])('reads the ejection fraction from: %s', (text, value) => {
    expect(extractHealthFindings(text).ejectionFraction).toBe(value);
  });

  it.each(['EF 55-60%.', 'Ejection fraction 60% in 2023, then 35% in 2025.', 'Heart pumping at 40%.', 'ER 40% positive.'])(
    'leaves blank when a range, two values, or no named measure: %s',
    (text) => {
      expect(extractHealthFindings(text).ejectionFraction).toBeNull();
    },
  );

  it('reads the two sample profiles and no others', () => {
    const found = BETA_PROFILES.filter((p) => {
      const h = extractHealthFindings(p.text);
      return h.hiv || h.ejectionFraction !== null;
    }).map((p) => p.id);
    expect(found).toEqual(['crc-hiv', 'breast-heart']);
  });
});

describe('a trial that excludes HIV', () => {
  it.each([
    'Presence or history of any of the following viral infections: HIV, Hepatitis C, Hepatitis B, and active severe acute respiratory syndrome coronavirus 2 (SARS-CoV-2).', // NCT07094113: "active" is about SARS-CoV-2
    'History of HIV infection', // NCT04897321
    'Known history of human immunodeficiency virus infection.', // NCT07709767
    'Positive for human immunodeficiency virus (HIV) antibodies;',
    'Living with HIV.', // NCT04429438
    'Subjects with congenital or acquired immune dysfunction, such as HIV infected individuals;', // NCT07078305
  ])('hides it: %s', (line) => {
    expect(evaluateHealthExclusion(trial(line), HIV)?.condition).toBe('hiv');
  });

  it.each([
    'HIV-infected participants with a history of Kaposi\'s sarcoma and/or Multicentric Castleman\'s Disease', // NCT06393374
    'History of diabetic neuropathy, neuropathy related to HIV, or other medical causes of chronic neuropathy', // NCT06731894
    'Has a history of HIV-associated non-Hodgkin lymphoma within 5 years prior to screening; OR', // NCT07694427
    'Has received treatment with an HIV-1 immunotherapeutic vaccine within 90 days of screening.', // NCT07694427
    'CYP3A4 inhibitors: itraconazole; ketoconazole; clarithromycin; HIV protease inhibitors', // NCT05586360
    'HBV: Hepatitis B Virus HCV: Hepatitis C Virus HIV: Human Immunodeficiency Virus', // NCT07252661
    'HIV considerations:', // NCT07720843
    'Activation of hepatitis B, hepatitis C, or human immunodeficiency virus.', // NCT07101497
    'Laboratory or clinical abnormalities that are assessed as more likely to be from the underlying tumors, HIV disease', // NCT04902443
    'No prior exposure to HIV or viral hepatitis or suffering from tuberculosis', // NCT05502913
    'Uncontrolled HIV infection',
    'HIV with detectable viral load',
    'Known HIV unless on stable antiretroviral therapy with undetectable viral load',
    'Cohort B: known HIV infection',
  ])('leaves it: %s', (line) => {
    expect(evaluateHealthExclusion(trial(line), HIV)).toBeNull();
  });

  // NCT06412198: the exception is the next bullet, and it describes exactly a
  // patient whose HIV is well controlled.
  it('leaves a trial with a carve-out on any other line', () => {
    const t = trial('Known human immunodeficiency virus (HIV) infection\n* Participants treated for HIV with no detectable viral load on current regimen');
    expect(evaluateHealthExclusion(t, HIV)).toBeNull();
    const inclusion = trial('History of HIV infection', 'HIV patients with CD4 count above 350 may enroll');
    expect(evaluateHealthExclusion(inclusion, HIV)).toBeNull();
  });

  it('leaves a trial with donors: the line may be about the donor', () => {
    const t = { eligibilityCriteria: 'Inclusion Criteria:\n\n* HLA-matched donor available\n\nExclusion Criteria:\n\n* HIV positive' } as TrialCandidate;
    expect(evaluateHealthExclusion(t, HIV)).toBeNull();
  });

  it('does nothing for a patient without a stated finding', () => {
    expect(evaluateHealthExclusion(trial('History of HIV infection'), { hiv: false, ejectionFraction: null })).toBeNull();
  });
});

describe('a trial with an ejection fraction limit', () => {
  it.each([
    'Ejection fraction \\<50% or the lower limit of normal of the institutional standard within 28 days prior to randomization', // NCT06324357
    'Patients with abnormal left ventricular function (LVEF \\<55%)', // NCT06251544
    'Left ventricular ejection fraction (LVEF) ≤ 50%.', // NCT06530810
    'Ejection fraction \\<45% on screening echocardiogram', // NCT07416188
  ])('hides it when the patient is below the limit: %s', (line) => {
    expect(evaluateHealthExclusion(trial(line), EF40)?.condition).toBe('ejection_fraction');
  });

  it('reads a floor in the inclusion criteria', () => {
    const t = trial('Pregnancy', 'Left ventricular ejection fraction (LVEF) ≥50% as assessed by echocardiography.');
    expect(evaluateHealthExclusion(t, EF40)?.condition).toBe('ejection_fraction');
    expect(evaluateHealthExclusion(t, { hiv: false, ejectionFraction: 55 })).toBeNull();
  });

  it('leaves a limit the patient meets', () => {
    expect(evaluateHealthExclusion(trial('LVEF \\<30%'), EF40)).toBeNull();
  });

  it.each([
    'For participants receiving PLD only: Has baseline Left ventricular ejection fraction (LVEF) \\<50% or lower than institutional lower limits of normal', // NCT07286266
    'Cohort A: LVEF \\<50%',
    'LVEF below the lower limit of normal',
    'Before using anthracycline drugs, the left ventricular ejection fraction (LVEF) should be ≥ 50%', // NCT06214195
    'Anthracycline eligible: LVEF ≥ 45% by echocardiogram or MUGA scan.', // NCT06765317
    'PATIENTS AFTER DAY +30 FOLLOWING CELLULAR THERAPY: Left ventricular ejection fraction (LVEF) ≥ 50%', // NCT07040982
    'Patients 60 years of age or older are required to have LVEF evaluation; LVEF must be \\>= 50%', // NCT05098210
    'Shortening fraction of \\>= 27% by echocardiogram, or ejection fraction of \\>= 50% by radionuclide angiogram', // NCT04322318
    'the absolute value of LVEF decreased by ≥10% and absolute value \\< 50%', // NCT05427383
    'an arrhythmia requiring treatment with a left ventricular ejection fraction (LVEF) of \\<50%', // NCT06478472
  ])('leaves a limit that is narrower or has no number: %s', (line) => {
    expect(evaluateHealthExclusion(trial(line), EF40)).toBeNull();
  });
});

describe('privacy', () => {
  const profile = {
    age: 58, biologicalSex: 'male', cancerType: 'Colon Cancer', cancerStage: 'Stage IV', biomarkers: [],
    country: 'United States', countryCode: 'US', locationText: 'Atlanta, GA', priorTherapyLines: null, priorTreatments: '',
    healthFindings: { hiv: true, ejectionFraction: 40 },
  } as unknown as PatientProfile;

  // Nothing sent anywhere names a health finding: the AI request is the one
  // place patient fields leave the browser.
  it('never puts a finding in the AI request', () => {
    const body = JSON.stringify(buildMatchRequestBody(profile, [], 'en'));
    expect(body).not.toMatch(/hiv|healthFindings|ejection/i);
  });

  it('leaves a health drop out of the beta record', () => {
    const drop = (reason: DroppedTrial['reason']) => ({ reason }) as DroppedTrial;
    expect(recordableDrops([drop('health_excluded'), drop('stage_mismatch')]).map((d) => d.reason)).toEqual(['stage_mismatch']);
  });

  it('runs with the other trial checks', () => {
    const t = { ...trial('History of HIV infection'), title: 'A Colon Cancer Trial', conditions: ['Colon Cancer'], biomarkers: [] } as unknown as TrialCandidate;
    expect(evaluateCandidateGates(t, profile).drop?.reason).toBe('health_excluded');
  });
});
