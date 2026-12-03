/**
 * Deterministic candidate scoring, shared by both match providers.
 *
 * Extracted from `localRanker` so the offline ranker and the proxy's
 * pre-ranking cannot drift apart. Two copies of a relevance rule is how the
 * organ-lock bug happened in this project: the relevance filter grew its own
 * near-copy of the organ check, the two disagreed, and the difference was only
 * visible in the output.
 *
 * This decides which candidates are worth the model's limited attention. It is
 * not a clinical judgement and never excludes anything on its own — the safety
 * gates do that, afterwards, in code.
 */

import type { PatientProfile, TrialCandidate } from '@/types';
import { isPanTumorCondition, organsIn } from '@/lib/gates/organProfiles';
import { matchedBiomarkers } from '@/lib/retrieval';
import { stageSettingFit } from './stageSetting';

export function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function candidateHaystack(candidate: TrialCandidate): string {
  return normalize([...candidate.biomarkers, ...candidate.conditions, candidate.title].join(' | '));
}

/**
 * Overlap between the patient's biomarkers and the trial's keywords/
 * conditions. Delegates to the retrieval-side implementation so this and the
 * retrieval relevance filter can't drift apart the way this file's own
 * header warns about — they already had, in fact: this file required a
 * plain keyword match for a bare gene name, retrieval's copy did too, and
 * neither checked whether that keyword mention was an inclusion criterion or
 * an exclusion one. See `matchedBiomarkers` for the fix and the real case
 * (NCT05727904) that found it.
 */
export function biomarkerHits(profile: PatientProfile, candidate: TrialCandidate): string[] {
  return matchedBiomarkers(profile.biomarkers, candidate);
}

/**
 * Points for one biomarker hit. A trial that names the patient's exact variant
 * ("KRAS G12D") is a stronger signal than one that only names the gene
 * ("KRAS", which also covers variants the patient does not have) — the gene
 * still earns full credit, since it genuinely is a hit, but the exact variant
 * earns more. Never scores a gene-only hit below the unqualified value it had
 * before this distinction existed, so nothing that used to outrank it can flip.
 */
function biomarkerPoints(candidate: TrialCandidate, hits: string[]): number {
  const haystack = candidateHaystack(candidate);
  return hits.reduce((sum, marker) => {
    const needle = normalize(marker);
    return sum + (haystack.includes(needle) ? 14 : 10);
  }, 0);
}

/**
 * Points for the trial's condition matching the patient's cancer type, by
 * organ rather than by a shared leading word. Replaces a check that gave
 * "Pancreatic Cancer" credit for sharing the token "pancreatic" with
 * "Pancreatic Neuroendocrine Tumor" — true here, but the same substring logic
 * degrades badly for cancers whose type and organ words diverge.
 *
 * This is a scoring weight, not the safety check: `gates/organLock.ts` already
 * removed genuine organ mismatches from the pool before this ever runs. Here,
 * among candidates the gate already allowed, an exact organ match outranks a
 * pan-tumor / basket trial, which in turn outranks a trial whose organ overlap
 * could not be determined from structured data (never penalised for that —
 * the gate, not the scorer, is where unresolved cases get judged).
 */
function organMatchPoints(profile: PatientProfile, candidate: TrialCandidate): number {
  if (candidate.conditions.some(isPanTumorCondition)) return 6;
  const patientOrgans = organsIn(profile.cancerType);
  if (patientOrgans.size === 0) return 0;
  const trialOrgans = organsIn(candidate.conditions.join(' | '));
  const overlaps = [...trialOrgans].some((organ) => patientOrgans.has(organ));
  return overlaps ? 12 : 0;
}

/**
 * Points for trial phase. A weak signal by design — later-phase trials carry
 * more established safety data, which is a reasonable general-population
 * default, but it is not the whole story: a heavily pretreated patient often
 * has nothing left to try *except* an early-phase trial, precisely because
 * it's the newest option. Deliberately kept small enough that it can only ever
 * be a tiebreaker against biomarker or organ match, never override either.
 */
function phasePoints(phase: string): number {
  const text = phase.toLowerCase();
  if (/early\s*phase/.test(text)) return 0;
  const numbers = [...text.matchAll(/phase\s*(\d)/g)].map((m) => Number(m[1]));
  return numbers.length > 0 ? Math.max(...numbers) : 0;
}

export function scoreCandidate(
  profile: PatientProfile,
  candidate: TrialCandidate,
  hits: string[] = biomarkerHits(profile, candidate),
): number {
  let total = biomarkerPoints(candidate, hits);
  if (candidate.sites.some((site) => site.isLocalRecruiting)) total += 8;
  if (candidate.tiers.includes('tier0_local')) total += 5;
  if (candidate.tiers.includes('tierA_national')) total += 2;
  total += organMatchPoints(profile, candidate);
  total += phasePoints(candidate.phase);
  if (candidate.recruitingStatus === 'recruiting') total += 2;
  // A trial built for a different stage of the disease (stageSetting.ts):
  // enough to sit below a same-organ trial for the patient's own stage,
  // nearby or not (organ 12 + local 8), never removed.
  if (stageSettingFit(profile, candidate) === 'mismatch') total -= STAGE_MISMATCH_POINTS;
  return total;
}

const STAGE_MISMATCH_POINTS = 20;

/**
 * Best-first ordering for the pool.
 *
 * Load-bearing once retrieval pages: the pool can now hold several hundred
 * candidates while only a few dozen fit in the prompt, so whatever this puts
 * first is what the patient can possibly be shown. Ties break on candidateId
 * purely so the same search twice produces the same list.
 */
export function rankCandidates(
  profile: PatientProfile,
  candidates: TrialCandidate[],
): TrialCandidate[] {
  return [...candidates]
    .map((candidate) => ({ candidate, value: scoreCandidate(profile, candidate) }))
    .sort((a, b) =>
      b.value - a.value || a.candidate.candidateId.localeCompare(b.candidate.candidateId),
    )
    .map(({ candidate }) => candidate);
}
