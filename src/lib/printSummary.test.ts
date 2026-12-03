import { describe, expect, it } from 'vitest';
import type { PatientProfile } from '@/types';
import { buildQuestions } from './printSummary';
import type { PipelineResult } from './pipeline';

const PROFILE: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D'],
  priorTherapyLines: null,
  priorTreatments: '',
  country: 'United States',
  countryCode: 'US',
  locationText: 'Chicago, IL',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function resultWith(overrides: Partial<PipelineResult> = {}): PipelineResult {
  return {
    pool: [],
    report: { kept: [], dropped: [], organLockApplied: true, poolSize: 0 },
    grants: [],
    providerKind: 'model',
    screened: 0,
    nearestSiteMiles: null,
    ...overrides,
  } as PipelineResult;
}

function allQuestions(groups: ReturnType<typeof buildQuestions>): string {
  return groups.flatMap((g) => g.questions).join(' | ');
}

describe('buildQuestions', () => {
  it('asks about prior treatment when the patient did not state it', () => {
    const text = allQuestions(buildQuestions({ profile: PROFILE, result: resultWith(), language: 'en' }));
    expect(text).toMatch(/only accept people who have not been treated/i);
  });

  it('asks a different question when prior therapy was stated', () => {
    const profile = { ...PROFILE, priorTherapyLines: 2 };
    const text = allQuestions(buildQuestions({ profile, result: resultWith(), language: 'en' }));
    expect(text).toMatch(/I have had 2 previous lines/i);
    expect(text).not.toMatch(/only accept people who have not been treated/i);
  });

  it('uses the singular for a single prior line', () => {
    const profile = { ...PROFILE, priorTherapyLines: 1 };
    const text = allQuestions(buildQuestions({ profile, result: resultWith(), language: 'en' }));
    expect(text).toMatch(/1 previous line\b/i);
  });

  it('names the measured distance when the nearest site is far', () => {
    const result = resultWith({ nearestSiteMiles: 412 });
    const text = allQuestions(buildQuestions({ profile: PROFILE, result, language: 'en' }));
    expect(text).toMatch(/roughly 412 miles away/i);
  });

  it('asks a distance-agnostic question when distance is unknown', () => {
    const text = allQuestions(buildQuestions({ profile: PROFILE, result: resultWith(), language: 'en' }));
    expect(text).toMatch(/how often would I need to travel/i);
    expect(text).not.toMatch(/miles away/i);
  });

  it('omits the travel question entirely when a site is close by', () => {
    const result = resultWith({ nearestSiteMiles: 8 });
    const text = allQuestions(buildQuestions({ profile: PROFILE, result, language: 'en' }));
    expect(text).not.toMatch(/miles away/i);
  });

  it('only mentions a financial navigator when grants were actually found', () => {
    const without = allQuestions(buildQuestions({ profile: PROFILE, result: resultWith(), language: 'en' }));
    expect(without).not.toMatch(/social worker/i);

    const withGrants = resultWith({ grants: [{}] as PipelineResult['grants'] });
    const text = allQuestions(buildQuestions({ profile: PROFILE, result: withGrants, language: 'en' }));
    expect(text).toMatch(/social worker/i);
  });

  it('always includes the questions that apply regardless of results', () => {
    const groups = buildQuestions({ profile: PROFILE, result: resultWith(), language: 'en' });
    const text = allQuestions(groups);
    expect(text).toMatch(/studies you know of that it would not have found/i);
    expect(text).toMatch(/second opinion/i);
  });

  it('phrases everything as a question, never as advice', () => {
    // A printed page carries more apparent authority than a screen. Nothing on
    // it should read as an instruction or an eligibility claim.
    const profile = { ...PROFILE, priorTherapyLines: 1 };
    const result = resultWith({ nearestSiteMiles: 300, grants: [{}] as PipelineResult['grants'] });
    for (const group of buildQuestions({ profile, result, language: 'en' })) {
      for (const q of group.questions) {
        expect(q.trim().endsWith('?')).toBe(true);
        expect(q).not.toMatch(/\byou should\b|\bwe recommend\b|\byou qualify\b/i);
      }
    }
  });

  it('produces Spanish questions in Spanish mode', () => {
    const groups = buildQuestions({ profile: PROFILE, result: resultWith(), language: 'es' });
    expect(allQuestions(groups)).toMatch(/tratamiento|estudios/i);
    expect(groups.some((g) => /Preguntas/i.test(g.heading))).toBe(true);
  });
});
