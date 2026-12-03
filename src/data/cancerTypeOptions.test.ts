import { describe, expect, it } from 'vitest';
import { organsIn, type OrganKey } from '@/lib/gates/organProfiles';
import { CANCER_TYPE_OPTIONS } from './cancerTypeOptions';

/** Same order as OrganKey in organProfiles.ts -- a mismatch here is the check. */
const EXPECTED_ORGANS: OrganKey[] = [
  'lung', 'breast', 'pancreatic', 'colorectal', 'gastric', 'prostate', 'ovarian',
  'melanoma', 'renal', 'bladder', 'leukemia', 'cns', 'lymphoma', 'myeloma', 'mds',
  'liver', 'biliary', 'head_neck', 'thyroid', 'uterine', 'cervical', 'esophageal', 'anal',
  'sarcoma', 'mesothelioma', 'neuroendocrine', 'testicular', 'skin',
];

describe('CANCER_TYPE_OPTIONS', () => {
  it('has exactly one canonical name per OrganKey', () => {
    expect(CANCER_TYPE_OPTIONS.length).toBe(EXPECTED_ORGANS.length);
  });

  // A suggestion the app cannot correctly gate on would be worse than no
  // suggestion. Found by this exact check: "Skin Cancer (Non-Melanoma)"
  // contained the literal word "melanoma", so the melanoma regex matched
  // despite the "Non-" prefix and the option resolved to both organs.
  it('resolves each name to exactly its intended organ, nothing else', () => {
    CANCER_TYPE_OPTIONS.forEach((name, i) => {
      const organs = [...organsIn(name)];
      expect(organs).toEqual([EXPECTED_ORGANS[i]]);
    });
  });

  it('has no duplicate names', () => {
    expect(new Set(CANCER_TYPE_OPTIONS).size).toBe(CANCER_TYPE_OPTIONS.length);
  });
});
