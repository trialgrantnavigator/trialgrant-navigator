/**
 * A safety net for model *omission*, symmetric to the deterministic safety
 * gates that catch a bad *inclusion*.
 *
 * Found via a deliberate recheck (Profile #2, 2026-09-25): a trial with a
 * confirmed structural biomarker match — ranked #1 by the deterministic
 * scorer, ahead of every other candidate, having already passed every safety
 * gate — was not selected by the model, with no error and no visible reason.
 * Two other "missing trial" cases investigated the same day turned out to be
 * real, fixable retrieval/relevance bugs, not AI behavior at all (see
 * `relevance.ts`'s `isMistaggedNonTreatment`); this is the one case that
 * genuinely was about the model's own choice. A prompt change might help,
 * but this session cannot test one against the real AI (App Check blocks
 * automated browsers by design). This can be tested, deterministically,
 * without it — the same way every other gate in this app is.
 *
 * Deliberately narrow: only the single strongest biomarker-matched candidate
 * is checked, mirroring the exact failure this was built from — one top-
 * ranked match dropped, not a broad audit of every model decision. Widening
 * this to "make sure the model picked everything a human might want" would
 * turn a targeted safety net into a second, competing ranker second-guessing
 * the model's actual job.
 */

import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import { primarySite } from '@/lib/retrieval';
import { assessLineOfTherapyFor, conflictsOnLineOfTherapy } from '@/lib/retrieval/lineOfTherapy';
import { biomarkerHits, rankCandidates } from './score';

/**
 * Same filter the local ranker already applies before scoring (§ the
 * line-of-therapy fix from the original testing round). This gate is not
 * part of `applySafetyGates` — it is advisory, read by the model itself on
 * the AI path — so injecting a candidate here without it could reintroduce
 * exactly the class of bug that fix closed: a treatment-naive-only trial
 * shown to a previously-treated patient, or the reverse.
 */
function compatibleLineOfTherapy(candidate: TrialCandidate, profile: PatientProfile): boolean {
  return !conflictsOnLineOfTherapy(assessLineOfTherapyFor(candidate, profile).fit);
}

export function ensureTopBiomarkerMatchIncluded(
  matched: LlmMatchedTrial[],
  pool: TrialCandidate[],
  profile: PatientProfile,
): LlmMatchedTrial[] {
  const candidates = pool.filter(
    (candidate) => biomarkerHits(profile, candidate).length > 0 && compatibleLineOfTherapy(candidate, profile),
  );
  if (candidates.length === 0) return matched;

  const strongest = rankCandidates(profile, candidates)[0];
  if (!strongest) return matched;
  if (matched.some((trial) => trial.candidateId === strongest.candidateId)) return matched;

  const hits = biomarkerHits(profile, strongest);
  const site = primarySite(strongest);
  const addition: LlmMatchedTrial = {
    candidateId: strongest.candidateId,
    nctId: strongest.nctId,
    title: strongest.title,
    phase: strongest.phase,
    rating: 'Biomarker match',
    // Visible to the reader as "Why this appeared" — the provenance is
    // stated honestly rather than left to imply the model reasoned about
    // this trial the way it did for its own selections. Still runs through
    // the exact same safety gates as any AI-selected trial immediately
    // after this, so it is dropped just as readily if it is not actually
    // safe for this patient.
    rationale: `This trial's own registry data lists ${hits.join(', ')} among its biomarkers — the strongest biomarker match found in this search. Added automatically by TrialGrant Navigator's own matching check to make sure a confirmed biomarker match is never missed, independent of which trials the AI itself selected.`,
    hospital: site?.facility ?? '',
    studyUrl: strongest.studyUrl,
  };

  return [...matched, addition];
}
