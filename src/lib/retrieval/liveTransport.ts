/**
 * Live transport. The Phase 5 counterpart to `fixtureTransport`.
 *
 * ClinicalTrials.gov is called directly from the browser — it needs no key and
 * is CORS-friendly (§3.1). NCI CTRP goes through the proxy, because its key must
 * stay server-side (§3.2).
 *
 * This is the only file in `src/` that performs network I/O. Everything else in
 * the pipeline receives data through the transport interface, which is what
 * keeps the rest of it testable without a network.
 */

import type { NciSearchRequest, RetrievalTier, TrialCandidate } from '@/types';
import { PROXY_ROUTES } from '@/types';
import type { CtgovQuery, CtgovSearchResponse } from './ctgovTypes';
import type { TrialSearchTransport } from './transport';
import { normalizeNciTrial, type NciTrialInput } from './nciNormalize';
import { normalizeIsrctnTrial } from './isrctnNormalize';
import type { IsrctnQuery } from './isrctnTypes';

const CTGOV_BASE_URL = 'https://clinicaltrials.gov/api/v2/studies';
const ISRCTN_BASE_URL = 'https://www.isrctn.com/api/query/format/default';

export interface LiveTransportOptions {
  /** Base URL for proxy routes. Empty string uses the Hosting rewrite at /api/**. */
  proxyBaseUrl?: string;
  /** Supplies the App Check header (§5.1). Omitted when App Check is not configured. */
  getAppCheckToken?: () => Promise<string | null>;
  requestTimeoutMs?: number;
  /** Delay before retrying a failed page fetch. Tests set this to 0. */
  pageRetryDelayMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Pages fetched per tier. Four tiers at 50 per page, plus the local
 * cancer-type tier at 100 (query.ts), gives a ceiling of ~1,500 candidates
 * before de-duplication, which covers every common cancer query
 * measured against the live registry, without turning one search into eighty
 * sequential requests.
 */
const MAX_PAGES = 5;

/** Retries for a single page that failed outright, before that tier gives up. */
const MAX_PAGE_RETRIES = 2;
const DEFAULT_PAGE_RETRY_DELAY_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

function toQueryString(params: CtgovQuery): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  return search.toString();
}

export function createLiveTransport(options: LiveTransportOptions = {}): TrialSearchTransport {
  const timeoutMs = options.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pageRetryDelayMs = options.pageRetryDelayMs ?? DEFAULT_PAGE_RETRY_DELAY_MS;
  const proxyBase = options.proxyBaseUrl ?? '';

  return {
    name: 'live',
    synthetic: false,

    async searchClinicalTrialsGov(
      _tier: RetrievalTier,
      params: CtgovQuery,
    ): Promise<CtgovSearchResponse> {
      // Pages until the registry runs out or MAX_PAGES is reached.
      //
      // Previously this fired once and returned whatever the first page held,
      // so a query matching 1,034 trials contributed 50 and the other 984 were
      // invisible — not filtered out, never seen. `nextPageToken` was defined
      // in the response type and read by nothing.
      //
      // Pages within a tier must be sequential because each token comes from
      // the previous response, but the tiers already run concurrently, so
      // the added wall-clock cost is roughly one request round per extra page,
      // not one per page per tier.
      const studies: CtgovSearchResponse['studies'] = [];
      let totalCount = 0;
      let pageToken: string | undefined;

      for (let page = 0; page < MAX_PAGES; page += 1) {
        const query = toQueryString(pageToken ? { ...params, pageToken } : params);

        // A transient registry hiccup on one page used to end this tier's
        // pagination right there, silently -- indistinguishable from the
        // registry genuinely having no more results. That is how the same
        // profile, searched minutes apart, could return a very different
        // trial count with no error shown anywhere: one run's tier(s) simply
        // got cut short partway through paging. A brief retry gives a
        // one-off blip a chance to clear before this tier gives up for real.
        let response: Response | null = null;
        for (let attempt = 0; attempt <= MAX_PAGE_RETRIES; attempt += 1) {
          try {
            response = await withTimeout(
              (signal) => fetch(`${CTGOV_BASE_URL}?${query}`, { signal, headers: { Accept: 'application/json' } }),
              timeoutMs,
            );
            if (response.ok) break;
          } catch {
            response = null;
          }
          if (attempt < MAX_PAGE_RETRIES) await sleep(pageRetryDelayMs * (attempt + 1));
        }

        // One tier failing even after retries must not fail the whole
        // fan-out — the remaining tiers still produce a usable candidate
        // pool, and a partial result is far more useful to a patient than an
        // error page. A page failing part-way keeps the pages already
        // gathered for the same reason.
        if (!response || !response.ok) break;

        const body = (await response.json()) as CtgovSearchResponse;
        if (page === 0) totalCount = body.totalCount ?? 0;
        studies.push(...(body.studies ?? []));

        pageToken = body.nextPageToken;
        if (!pageToken) break;
      }

      return { totalCount, studies };
    },

    async searchNci(request: NciSearchRequest): Promise<TrialCandidate[]> {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = await options.getAppCheckToken?.();
      if (token) headers['X-Firebase-AppCheck'] = token;

      const response = await withTimeout(
        (signal) =>
          fetch(`${proxyBase}${PROXY_ROUTES.nciSearch}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(request),
            signal,
          }),
        timeoutMs,
      );

      if (!response.ok) return [];
      // The proxy returns trimmed NCI records, not candidates: it cannot build a
      // TrialCandidate itself. See nciNormalize.
      const payload = (await response.json()) as { trials?: NciTrialInput[] };
      return (payload.trials ?? [])
        .map(normalizeNciTrial)
        .filter((candidate): candidate is TrialCandidate => candidate !== null);
    },

    async searchIsrctn(query: IsrctnQuery): Promise<TrialCandidate[]> {
      const search = new URLSearchParams({ q: query.q });
      if (query.limit) search.set('limit', String(query.limit));

      let response: Response;
      try {
        response = await withTimeout(
          (signal) => fetch(`${ISRCTN_BASE_URL}?${search.toString()}`, { signal, headers: { Accept: 'application/xml' } }),
          timeoutMs,
        );
      } catch {
        // Same rule as NCI in assembleCandidatePool: a second/third source
        // failing must never cost the primary ct.gov results.
        return [];
      }
      if (!response.ok) return [];

      const xml = await response.text();
      // Loaded only here: the XML reader is ~50 KB and ISRCTN is off in
      // production (enableIsrctn), so most visitors never need it.
      const { parseIsrctnXml } = await import('./isrctnXml');
      const trials = parseIsrctnXml(xml);
      return trials
        .map((trial) => normalizeIsrctnTrial(trial))
        .filter((candidate): candidate is TrialCandidate => candidate !== null);
    },
  };
}
