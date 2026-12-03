/**
 * Deterministic local ranker — a stand-in for the Gemini layer.
 *
 * The proxy (§5) is not deployed, and it fails closed without App Check, so the
 * model layer is unavailable in this build. Rather than show an error where the
 * results should be, the pipeline ranks candidates deterministically here and
 * labels the output plainly as not-AI-generated.
 *
 * This is NOT a replacement for the model and does not pretend to be one. It
 * produces an ordering and a factual, templated rationale — no clinical
 * judgment, no eligibility claim, no natural-language reasoning. The UI says so
 * wherever it appears.
 *
 * It implements the same `MatchProvider` shape the proxy call will, so switching
 * to the real model is a provider swap with no change to the pipeline or gates.
 */

import type { LlmMatchedTrial, OutputLanguage, PatientProfile, TrialCandidate } from '@/types';
import { primarySite } from '@/lib/retrieval';
import { assessLineOfTherapyFor, conflictsOnLineOfTherapy } from '@/lib/retrieval/lineOfTherapy';
import { biomarkerHits, scoreCandidate } from './score';

/**
 * How many the offline ranker surfaces.
 *
 * It previously returned every candidate it was given. The model path
 * genuinely *selects* — it is told to choose from the list and returns a
 * handful — but this path only re-ordered, so the whole pool became
 * "results": before paging that was ~150, after paging 228. A patient asking
 * which trials to raise with their oncologist is not served by a list that
 * long, and the tail is the part the ranking already judged weakest.
 */
const MAX_LOCAL_RESULTS = 25;
import { isPanTumorCondition, organsIn } from '@/lib/gates/organProfiles';

export interface MatchProvider {
  readonly kind: 'model' | 'local';
  match(
    profile: PatientProfile,
    candidates: TrialCandidate[],
    language: OutputLanguage,
  ): Promise<LlmMatchedTrial[]>;
}

const COPY = {
  en: {
    strong: 'BIOMARKER MATCH',
    moderate: 'CONDITION MATCH',
    review: 'WORTH REVIEWING',
    /** Named so a basket trial reads as what it is, not as a mismatched organ. */
    panTumorCondition: 'solid tumors, regardless of primary site',
    withMarkers: (markers: string, condition: string) =>
      `This trial is registered for ${condition} and lists ${markers} among its biomarkers. Matched on registry data, not clinical judgment — eligibility is determined by the trial team.`,
    withoutMarkers: (condition: string) =>
      `This trial is registered for ${condition}. Matched on registry data, not clinical judgment — eligibility is determined by the trial team.`,
    localSite: (facility: string, city: string) => ` A recruiting site is listed at ${facility} in ${city}.`,
  },
  es: {
    strong: 'COINCIDENCIA DE BIOMARCADOR',
    moderate: 'COINCIDENCIA DE AFECCIÓN',
    review: 'VALE LA PENA REVISAR',
    panTumorCondition: 'tumores sólidos, independientemente del sitio primario',
    withMarkers: (markers: string, condition: string) =>
      `Este ensayo está registrado para ${condition} e incluye ${markers} entre sus biomarcadores. Coincidencia basada en datos del registro, no en criterio clínico — la elegibilidad la determina el equipo del ensayo.`,
    withoutMarkers: (condition: string) =>
      `Este ensayo está registrado para ${condition}. Coincidencia basada en datos del registro, no en criterio clínico — la elegibilidad la determina el equipo del ensayo.`,
    localSite: (facility: string, city: string) => ` Hay un centro reclutando en ${facility}, ${city}.`,
  },
} as const;

/**
 * Which condition the rationale should name.
 *
 * `candidate.conditions[0]` is whatever order the registry happened to list —
 * for a KRAS pan-tumor basket that can be "Non-Small Cell Lung Cancer" even
 * when shown to a pancreatic patient, because lung was simply listed first.
 * The organ lock (gates/organLock.ts) already solved this exact problem for
 * *admission* by reading the same structured conditions; this reuses the same
 * `organsIn`/`isPanTumorCondition` helpers rather than re-deriving the rule; a
 * second, drifted copy of organ matching is how this bug happened in the
 * first place.
 */
function describeCondition(
  profile: PatientProfile,
  candidate: TrialCandidate,
  copy: { panTumorCondition: string },
): string {
  if (candidate.conditions.some(isPanTumorCondition)) return copy.panTumorCondition;

  const patientOrgans = organsIn(profile.cancerType);
  const named = candidate.conditions.find((condition) => {
    const trialOrgans = organsIn(condition);
    return [...trialOrgans].some((organ) => patientOrgans.has(organ));
  });

  return named ?? candidate.conditions[0] ?? profile.cancerType;
}

export function createLocalRanker(): MatchProvider {
  return {
    kind: 'local',
    async match(profile, candidates, language) {
      const copy = COPY[language];

      // lineOfTherapy.ts is deliberately advisory for the model path: a
      // regex misread is not grounds to hide a trial from someone, and the
      // model reads the same evidence and can reconsider it. This path has
      // no model downstream to reconsider anything -- its own ranking is the
      // final list -- so a clear mismatch here is filtered out rather than
      // left to be out-scored. Verified against a real profile: a trial
      // requiring no prior systemic treatment was a top-3 result for a
      // patient with a documented prior line, because nothing in this path
      // had ever read eligibility text at all. Only the two unambiguous
      // verdicts are filtered; 'compatible' and 'unknown' are left alone.
      const eligible = candidates.filter(
        (candidate) => !conflictsOnLineOfTherapy(assessLineOfTherapyFor(candidate, profile).fit),
      );

      return eligible
        .map((candidate) => {
          const hits = biomarkerHits(profile, candidate);
          return { candidate, hits, value: scoreCandidate(profile, candidate, hits) };
        })
        // Ties break on candidateId, as rankCandidates() does for the AI
        // path, so the same search twice gives the same list: without it,
        // tied trials kept the registry's order and which made the cut
        // depended on it.
        .sort((a, b) =>
          b.value - a.value || a.candidate.candidateId.localeCompare(b.candidate.candidateId),
        )
        .slice(0, MAX_LOCAL_RESULTS)
        .map(({ candidate, hits }): LlmMatchedTrial => {
          const site = primarySite(candidate);
          const condition = describeCondition(profile, candidate, copy);

          let rationale =
            hits.length > 0
              ? copy.withMarkers(hits.join(', '), condition)
              : copy.withoutMarkers(condition);
          if (site?.isLocalRecruiting && site.status === 'recruiting') rationale += copy.localSite(site.facility, site.city);

          return {
            candidateId: candidate.candidateId,
            nctId: candidate.nctId,
            title: candidate.title,
            phase: candidate.phase,
            // A single actionable biomarker hit already earns the strong tier.
            // `biomarkerHits` filters to actionable overlaps only (wild-type,
            // negative, TMB-low, MSS, pMMR are excluded upstream), and most
            // trials are written around one specific mutation — requiring two
            // co-occurring hits meant a trial named for the patient's exact
            // driver mutation almost never qualified. "Moderate" is not
            // reachable from this deterministic ranker: without clinical
            // judgment there is no honest signal between "an actionable
            // biomarker overlaps" and "none does."
            rating: hits.length > 0 ? copy.strong : copy.review,
            rationale,
            hospital: site?.facility ?? '',
            studyUrl: candidate.studyUrl,
          };
        });
    },
  };
}
