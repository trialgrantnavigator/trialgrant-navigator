/**
 * Fixed rating vocabulary.
 *
 * The badge previously rendered `trial.rating` — free text the model wrote — so
 * the same search could show "Top Match", "High", or "Relevant" across runs.
 * That is three separate problems: it cannot be styled semantically, it cannot
 * be translated (a Spanish session showed English badges), and an unbounded
 * label on a medical result is a confidence claim nobody specified.
 *
 * The model still supplies its own wording, but the "biomarker" tier is no
 * longer decided by that wording alone. A real case (NCT04109079, a surgical
 * axillary-management trial with no biomarker or receptor-status criteria at
 * all) was labelled "Biomarker match" because the model's rating text
 * happened to contain "High" — a generic confidence word this file used to
 * treat as a biomarker signal, unrelated to whether the trial actually named
 * one. The "biomarker" tier now requires the same structural overlap
 * `biomarkerHits` already computes for scoring, so the label makes a claim
 * this file can verify rather than one borrowed from the model's adjective
 * choice. Consistent with this file's own rule below: an unrecognised or
 * unverifiable label degrades to the weakest tier rather than being shown as
 * something stronger than it is.
 */

export type RatingTier = 'biomarker' | 'condition' | 'review';

const CONDITION_SIGNALS = [
  /condition/i,
  /diagnosis/i,
  /indication/i,
  /\bgood\b/i,
  /\bmoderate\b/i,
  /afecci[oó]n/i,
  /diagn[oó]stico/i,
  /\bmoderad/i,
];

export function toRatingTier(raw: string, hasBiomarkerHit: boolean): RatingTier {
  if (hasBiomarkerHit) return 'biomarker';
  const value = (raw ?? '').trim();
  if (value.length === 0) return 'review';
  if (CONDITION_SIGNALS.some((p) => p.test(value))) return 'condition';
  return 'review';
}

const LABELS: Record<'en' | 'es', Record<RatingTier, string>> = {
  en: {
    biomarker: 'Biomarker match',
    condition: 'Condition match',
    review: 'Worth reviewing',
  },
  es: {
    biomarker: 'Coincide el biomarcador',
    condition: 'Coincide la afección',
    review: 'Vale la pena revisar',
  },
};

export function ratingLabel(tier: RatingTier, language: 'en' | 'es'): string {
  return LABELS[language][tier];
}
