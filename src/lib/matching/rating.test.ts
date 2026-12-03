import { describe, expect, it } from 'vitest';
import { ratingLabel, toRatingTier } from './rating';

describe('toRatingTier', () => {
  it('grants the biomarker tier only when a real overlap was found, regardless of wording', () => {
    // Real case (NCT04109079): a surgical trial with no biomarker criteria at
    // all was labelled "Biomarker match" because its model-written rating
    // happened to contain "High" — a confidence word, not a biomarker signal.
    // With no genuine overlap, that wording must no longer earn the tier.
    expect(toRatingTier('High', false)).not.toBe('biomarker');
    expect(toRatingTier('Top Match', false)).not.toBe('biomarker');
    expect(toRatingTier('STRONG CANDIDATE (BIOMARKER TARGETED)', false)).not.toBe('biomarker');
  });

  it('grants the biomarker tier on a real overlap even with plain wording', () => {
    expect(toRatingTier('Relevant', true)).toBe('biomarker');
    expect(toRatingTier('', true)).toBe('biomarker');
  });

  it('falls back to condition wording when there is no biomarker overlap', () => {
    expect(toRatingTier('Condition match', false)).toBe('condition');
    expect(toRatingTier('Coincidencia de afección', false)).toBe('condition');
  });

  it('degrades an unrecognised label with no overlap to the weakest tier', () => {
    // An unknown label must never read as stronger than a known one.
    expect(toRatingTier('Extremely promising!!', false)).toBe('review');
    expect(toRatingTier('', false)).toBe('review');
  });
});

describe('ratingLabel', () => {
  it('returns a fixed label, never the model text', () => {
    expect(ratingLabel('biomarker', 'en')).toBe('Biomarker match');
    expect(ratingLabel('review', 'en')).toBe('Worth reviewing');
  });

  it('translates, which free-text ratings could not', () => {
    expect(ratingLabel('biomarker', 'es')).toBe('Coincide el biomarcador');
    expect(ratingLabel('condition', 'es')).toBe('Coincide la afección');
  });

  it('covers every tier in both languages', () => {
    for (const tier of ['biomarker', 'condition', 'review'] as const) {
      for (const lang of ['en', 'es'] as const) {
        expect(ratingLabel(tier, lang).length).toBeGreaterThan(0);
      }
    }
  });
});
