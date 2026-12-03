/**
 * Which health details a search checked (gates/healthExclusion.ts), for the
 * line above the results. Muse test, 2026-11-06, Problem 4: nothing warned
 * that HIV or heart function weren't checked. Optional form fields for them
 * were built and held (Connor, 2026-11-08): too few patients to justify the
 * extra questions for everyone, so this line tells everyone what to ask.
 */

import type { HealthFindings } from '@/types';

export function healthCoverage(findings: HealthFindings | undefined): 'none' | 'hiv' | 'heart' | 'both' {
  const heart = findings?.ejectionFraction != null;
  if (findings?.hiv) return heart ? 'both' : 'hiv';
  return heart ? 'heart' : 'none';
}
