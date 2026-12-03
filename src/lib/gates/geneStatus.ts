/**
 * Gene-status gate (Connor, 2026-10-12): a trial whose title and conditions
 * name the patient's mutated gene only as normal ("FLT3 Wildtype", "KRAS
 * Wild-Type", "EGFR-negative") is not for them. Found on the AML beta
 * profile: NCT05886049 ("NPM1 Mutated/FLT3 Wildtype") reached a FLT3-ITD
 * patient. The same check HER2 already had (evaluateHer2Status), for every
 * gene extract.ts reads; HER2 stays with its own gate.
 *
 * Deliberately narrow, like the other gates: title and conditions only
 * (eligibility prose has per-cohort detail a regex cannot untangle), and
 * only when *every* mention of the gene there is negated. A trial that
 * also names the gene as mutated ("FLT3-Mutated or FLT3 Wild-Type"), or
 * names it with no status ("FLT3-ITD", "after an EGFR TKI"), stays:
 * excluding a trial that might fit is the wrong direction to guess in.
 */

import { GENES } from '@/lib/redaction/extract';
import { positivelyMentions } from '@/lib/retrieval/relevance';
import type { TrialCandidate } from '@/types';

const OWN_GATE = new Set(['HER2', 'ERBB2']);
const NOT_A_MUTATION = /(?:negative|wild[- ]?type|low|loss)$/i;

export function evaluateGeneStatus(
  candidate: TrialCandidate,
  patientBiomarkers: string[],
): { verdict: 'compatible' | 'mismatch'; gene?: string } {
  const text = [candidate.title, candidate.conditions.join(' | ')].join(' | ');
  for (const marker of patientBiomarkers) {
    const value = marker.trim();
    if (NOT_A_MUTATION.test(value)) continue;
    const gene = GENES.find((g) => new RegExp(`^${g}\\b`, 'i').test(value));
    if (!gene || OWN_GATE.has(gene)) continue;
    if (!new RegExp(`\\b${gene}\\b`, 'i').test(text)) continue;
    if (!positivelyMentions(text, gene)) return { verdict: 'mismatch', gene };
  }
  return { verdict: 'compatible' };
}
