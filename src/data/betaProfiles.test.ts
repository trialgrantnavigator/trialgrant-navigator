import { describe, expect, it } from 'vitest';
import { extractDemographics } from '@/lib/redaction/extract';
import { BETA_PROFILES } from './betaProfiles';

// A tester picks a profile and searches: every one must fill the form the
// way it was written to, or the tester starts from a half-filled form.
describe('beta sample profiles', () => {
  it('has at least 20, with unique ids', () => {
    expect(BETA_PROFILES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BETA_PROFILES.map((p) => p.id)).size).toBe(BETA_PROFILES.length);
  });

  it.each(BETA_PROFILES.map((p) => [p.id, p] as const))('%s extracts as written', (_id, profile) => {
    const x = extractDemographics(profile.text);
    expect(x.age).toBe(profile.expect.age);
    expect(x.biologicalSex).toBe(profile.expect.sex);
    expect(x.cancerType).toBe(profile.expect.cancerType);
    expect(x.cancerStage).toBe(profile.expect.stage);
    expect([...x.biomarkers].sort()).toEqual([...profile.expect.biomarkers].sort());
    expect(x.country).toBe(profile.country);
  });

  it('says it is fictional in every text', () => {
    for (const p of BETA_PROFILES) expect(p.text).toMatch(/fictional/i);
  });
});
