/**
 * Proxy-backed match provider — the real model layer. Design doc §6 Layer 1.
 *
 * Posts the candidate pool to the Cloud Functions proxy, which calls Vertex AI
 * with the function's own service-account identity. No credential reaches the
 * browser.
 *
 * Falls back to the local ranker on any failure. That is deliberate: the proxy
 * refuses requests for several *expected* reasons — App Check not yet
 * configured, the daily spend ceiling reached (§5.1.2), an upstream outage — and
 * none of them should leave a patient staring at an error where their results
 * should be. Retrieval, gates, and grants all still work without the model, so
 * degrading to a labelled local ranking preserves the useful part of the answer.
 */

import { PROXY_ROUTES, type LlmMatchedTrial, type OutputLanguage, type PatientProfile, type TrialCandidate } from '@/types';
import { primarySite } from '@/lib/retrieval';
import { assessLineOfTherapyFor, conflictsOnLineOfTherapy } from '@/lib/retrieval/lineOfTherapy';
import { createLocalRanker, type MatchProvider } from './localRanker';
import { rankCandidates } from './score';

export type MatchDegradeReason =
  | 'app_check_failed'
  | 'rate_limited'
  /** Per-network burst limit; clears in minutes. */
  | 'too_many_requests'
  | 'upstream_failure'
  | 'network_error'
  | 'not_configured';

export interface ProxyProviderOptions {
  baseUrl?: string;
  getAppCheckToken?: () => Promise<string | null>;
  /** Called when the model call failed and the local ranking was used instead. */
  onDegrade?: (reason: MatchDegradeReason) => void;
  timeoutMs?: number;
  /** Whether the page is in the background. Defaults to `document`; injectable for tests. */
  visibility?: PageVisibility;
}

export interface PageVisibility {
  isHidden(): boolean;
  /** Calls back on every change; returns an unsubscribe function. */
  onChange(callback: () => void): () => void;
}

const documentVisibility: PageVisibility | undefined =
  typeof document === 'undefined'
    ? undefined
    : {
        isHidden: () => document.visibilityState === 'hidden',
        onChange: (callback) => {
          document.addEventListener('visibilitychange', callback);
          return () => document.removeEventListener('visibilitychange', callback);
        },
      };

function whenVisible(visibility: PageVisibility): Promise<void> {
  if (!visibility.isHidden()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = visibility.onChange(() => {
      if (visibility.isHidden()) return;
      stop();
      resolve();
    });
  });
}

const DEFAULT_TIMEOUT_MS = 60_000;
/** Tries of the AI request when the page keeps leaving the foreground. */
const MAX_ATTEMPTS = 3;
const MAX_CANDIDATES = 40;

function toPromptCandidate(candidate: TrialCandidate, profile: PatientProfile) {
  const site = primarySite(candidate);
  const lineFit = assessLineOfTherapyFor(candidate, profile);
  return {
    lineOfTherapyFit: lineFit.fit,
    lineOfTherapyEvidence: lineFit.evidence,
    // Truncated: full criteria run to thousands of words and prompt size drives
    // cost. The inclusion block carries the line-of-therapy language.
    eligibilityCriteria: candidate.eligibilityCriteria.slice(0, 1200),
    candidateId: candidate.candidateId,
    nctId: candidate.nctId,
    title: candidate.title,
    phase: candidate.phase,
    conditions: candidate.conditions,
    biomarkers: candidate.biomarkers,
    briefSummary: candidate.briefSummary,
    primaryFacility: site?.facility ?? '',
    isLocalRecruiting: candidate.sites.some((s) => s.isLocalRecruiting && s.status === 'recruiting'),
  };
}

/**
 * The exact body the live site posts to /match. Exported so the real-AI test
 * scripts send the model what production sends, not a hand-copied version
 * of it: scripts/verifyPipelineBatch.ts had drifted (25 unranked candidates,
 * no eligibility text or line-of-therapy fit, no prior treatment), which
 * made its results describe a different request than users get.
 */
export function buildMatchRequestBody(
  profile: PatientProfile,
  candidates: TrialCandidate[],
  language: OutputLanguage,
) {
  return {
    profile: {
      age: profile.age,
      biologicalSex: profile.biologicalSex,
      cancerType: profile.cancerType,
      cancerStage: profile.cancerStage,
      biomarkers: profile.biomarkers,
      country: profile.country,
      locationText: profile.locationText,
      priorTherapyLines: profile.priorTherapyLines,
      priorTreatments: profile.priorTreatments,
    },
    // Ranked before it is capped. The comment here used to claim "the
    // ranked head carries the candidates worth the model's attention",
    // but nothing ranked anything: candidates arrived in Map insertion
    // order — tier order, then whatever order the registry returned —
    // and the first 40 won by position. Now that retrieval pages, the
    // pool can hold several hundred, so an unranked cut would discard
    // the great majority of them arbitrarily.
    //
    // A clear line-of-therapy conflict is left out before the cut, as the
    // local ranker already does. The prompt told the model "do not select"
    // these, but they still took places in the 40, and the model sees only
    // the first 1,200 characters of criteria: a first-treatment-only trial
    // (NCT04181060, "Prior treatment with an EGFR TKI is not allowed",
    // past that cut) was ranked first for a patient who had taken
    // osimertinib, and the model chose it (2026-10-14).
    candidates: rankCandidates(
      profile,
      candidates.filter(
        (c) => !conflictsOnLineOfTherapy(assessLineOfTherapyFor(c, profile).fit),
      ),
    )
      .slice(0, MAX_CANDIDATES)
      .map((c) => toPromptCandidate(c, profile)),
    eligibleGrants: [],
    language,
  };
}

export function createProxyProvider(options: ProxyProviderOptions = {}): MatchProvider {
  const local = createLocalRanker();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    kind: 'model',

    async match(
      profile: PatientProfile,
      candidates: TrialCandidate[],
      language: OutputLanguage,
    ): Promise<LlmMatchedTrial[]> {
      const degrade = async (reason: MatchDegradeReason) => {
        options.onDegrade?.(reason);
        return local.match(profile, candidates, language);
      };

      if (candidates.length === 0) return [];

      // One request. Returns null when the connection itself failed (no
      // response at all), as distinct from the server answering with an error.
      const attempt = async (): Promise<LlmMatchedTrial[] | MatchDegradeReason | null> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          const token = await options.getAppCheckToken?.();
          if (token) headers['X-Firebase-AppCheck'] = token;

          const response = await fetch(`${options.baseUrl ?? ''}${PROXY_ROUTES.match}`, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify(buildMatchRequestBody(profile, candidates, language)),
          });

          if (!response.ok) {
            const payload = (await response.json().catch(() => ({}))) as { code?: MatchDegradeReason };
            return payload.code ?? 'upstream_failure';
          }

          const payload = (await response.json()) as { matchedTrials?: LlmMatchedTrial[] };
          const matched = payload.matchedTrials ?? [];
          // An empty model response is not an error, but it is also not a result
          // worth showing when we have a usable ordering to fall back on.
          return matched.length > 0 ? matched : 'upstream_failure';
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      // The AI takes 15-20 seconds. On a phone, switching apps or locking the
      // screen in that time lets iOS cut the connection, and the search then
      // finished "Sorted without AI" though nothing was wrong (Connor,
      // 2026-10-15). If the page was in the background at any point while a
      // request failed, wait until the person is back and ask once more.
      const visibility = options.visibility ?? documentVisibility;
      let wentHidden = visibility?.isHidden() ?? false;
      const stopWatching = visibility?.onChange(() => {
        if (visibility.isHidden()) wentHidden = true;
      });

      try {
        // Up to 3 tries, each only after the page was in the background
        // during the last one (2026-10-23 beta: the phone left the page in
        // both the first AI wait and the one retry, and the search fell
        // back though the server answered twice).
        let result = await attempt();
        for (let tries = 1; tries < MAX_ATTEMPTS; tries += 1) {
          if (result !== null || !visibility || !(wentHidden || visibility.isHidden())) break;
          await whenVisible(visibility);
          wentHidden = false;
          result = await attempt();
        }
        if (result === null) return degrade('network_error');
        if (typeof result === 'string') return degrade(result);
        return result;
      } finally {
        stopWatching?.();
      }
    },
  };
}
