import { describe, expect, it } from 'vitest';
import type { PatientProfile } from '@/types';
import { buildTierQueries } from './query';

const breast = (biomarkers: string[]): PatientProfile => ({
  relationship: 'self', age: 52, biologicalSex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)',
  cancerStage: 'Stage IV', biomarkers, priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Atlanta, GA', travelWillingness: 'willing_with_grant', language: 'en',
});
const term = (b: string[], tier: string) => buildTierQueries(breast(b)).find((q) => q.tier === tier)?.params['query.term'];

describe('receptor status in registry searches (2026-10-12)', () => {
  it('narrows the breast search with targetable status', () => {
    expect(term(['ER-positive', 'PR-negative', 'HER2-negative'], 'tierA_national')).toBe('ER-positive OR HER2-negative');
  });

  it('never runs a pan-tumor search on receptor status alone', () => {
    expect(buildTierQueries(breast(['ER-positive', 'HER2-negative'])).map((q) => q.tier)).not.toContain('tierC_pantumor');
  });

  it('keeps genes in the pan-tumor search, without receptor status', () => {
    expect(term(['ER-positive', 'HER2-negative', 'PIK3CA'], 'tierC_pantumor')).toBe('PIK3CA');
    expect(term(['ER-positive', 'HER2-negative', 'PIK3CA'], 'tierA_national')).toBe('PIK3CA OR ER-positive OR HER2-negative');
  });

  it('leaves receptor status out of the search for other cancers', () => {
    // The US sample (pancreatic) report lists "HER2/neu: NEGATIVE".
    const pancreatic = { ...breast(['HER2-negative']), cancerType: 'Pancreatic Ductal Adenocarcinoma' };
    expect(buildTierQueries(pancreatic).find((q) => q.tier === 'tierA_national')?.params['query.term']).toBeUndefined();
  });

  it('searches a triple-negative patient as "triple negative"', () => {
    expect(term(['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative', 'BRCA1'], 'tierA_national')).toBe('BRCA1 OR triple negative');
  });
});
