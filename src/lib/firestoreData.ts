/**
 * Firestore reads and the grants proxy call. Design doc §5 — reference data
 * flows one direction only.
 *
 * `supplemental_trials` stays a direct, public Firestore read — it's public
 * registry data, no different from what ClinicalTrials.gov itself serves.
 * `grants` is different: it's this project's own curated research (real
 * organizations, contact info, hand-verified claims), so it goes through the
 * proxy instead of a direct client read. Firestore's rule for that collection
 * is `allow read: if false` — the proxy route is the only path to it, and it
 * gets the same App Check + rate-limit gate every other proxy call does.
 *
 * A consequence of that: grants can no longer be prefetched on mount the way
 * supplemental trials are, because the query needs the patient's country,
 * which isn't known until the intake form is submitted. So this is called at
 * submit time, not app-load time — one extra round trip per search, on a
 * collection small enough that this costs nothing noticeable.
 *
 * Nothing in this file writes. The client has no write path at all (the rules
 * deny it), so no patient-entered data can reach the database even by mistake.
 */

import type { GrantDoc, SupplementalTrialDoc } from '@/types';
import { PROXY_ROUTES } from '@/types';
import { getDb } from './firebase';
import { settleWithin } from './settleWithin';

export interface ReferenceData {
  supplementalTrials: SupplementalTrialDoc[];
  /** True when the read failed; the pipeline degrades to registry-only results. */
  degraded: boolean;
}

/** Limits on the two waits a search does before it starts. See settleWithin.ts. */
const REFERENCE_READ_TIMEOUT_MS = 8_000;
const GRANTS_TIMEOUT_MS = 10_000;

export async function loadReferenceData(): Promise<ReferenceData> {
  // International trials are supplementary; losing them degrades results
  // rather than breaking the search, so the user still gets the live
  // registry matches rather than an error page. A read that never settles is
  // treated the same as one that fails: search() awaits this when the read
  // started on page load hasn't finished yet.
  const degraded: ReferenceData = { supplementalTrials: [], degraded: true };
  const read = (async (): Promise<ReferenceData> => {
    const { collection, getDocs } = await import('firebase/firestore');
    const db = await getDb();
    const trialsSnap = await getDocs(collection(db, 'supplemental_trials'));
    return {
      supplementalTrials: trialsSnap.docs.map((doc) => doc.data() as SupplementalTrialDoc),
      degraded: false,
    };
  })();
  return settleWithin(read, REFERENCE_READ_TIMEOUT_MS, degraded, 'Reference data read');
}

export interface SearchGrantsOptions {
  getAppCheckToken?: () => Promise<string | null>;
  proxyBaseUrl?: string;
}

export interface GrantsResult {
  grants: GrantDoc[];
  /** True when the proxy call failed; distinct from a genuine zero-match result. */
  degraded: boolean;
}

/**
 * Country is a plain string match on the server (see handleGrantsSearch),
 * not the organ-aware cancer-type matching or child-specific age gate —
 * those still run client-side via filterGrants() on this smaller result,
 * same as before this route existed.
 */
export async function searchGrants(country: string, options: SearchGrantsOptions = {}): Promise<GrantsResult> {
  if (!country.trim()) return { grants: [], degraded: false };

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await options.getAppCheckToken?.();
    if (token) headers['X-Firebase-AppCheck'] = token;

    // Typically 2-3 seconds including a cold start. Past the limit the search
    // goes ahead with "travel help unavailable" rather than waiting on it.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GRANTS_TIMEOUT_MS);
    try {
      const response = await fetch(`${options.proxyBaseUrl ?? ''}${PROXY_ROUTES.grantsSearch}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ country }),
        signal: controller.signal,
      });

      if (!response.ok) return { grants: [], degraded: true };

      const payload = (await response.json()) as { grants?: GrantDoc[] };
      return { grants: payload.grants ?? [], degraded: false };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { grants: [], degraded: true };
  }
}

export interface ImpactMetrics {
  sessionsCompleted: number;
  trialsSurfaced: number;
  grantsSurfaced: number;
  cancerGroups: Record<string, number>;
  countries: Record<string, number>;
  monthKey: string;
  monthSessions: number;
  /** Page loads, not unique people (see reportVisit). */
  siteVisits: number;
  /** Results-page feedback totals: "helpful_more" -> n, plus "responses". */
  feedback: Record<string, number>;
  /** Same answers split by who is searching: "family__helpful_more" -> n. */
  feedbackByRole: Record<string, number>;
  available: boolean;
}

function readCounters(data: Record<string, unknown> | undefined) {
  return {
    sessions: Number(data?.sessions_completed ?? 0),
    trials: Number(data?.trials_surfaced ?? 0),
    grants: Number(data?.grants_surfaced ?? 0),
    visits: Number(data?.site_visits ?? 0),
    feedback: (data?.feedback ?? {}) as Record<string, number>,
    feedbackByRole: (data?.feedbackByRole ?? {}) as Record<string, number>,
    cancerGroups: (data?.cancerGroups ?? {}) as Record<string, number>,
    countries: (data?.countries ?? {}) as Record<string, number>,
  };
}

/**
 * Reads the aggregate counters (§11). Public read by design — these are totals
 * with no per-user record behind them, and the transparency page needs no
 * backend of its own as a result.
 */
export async function loadImpactMetrics(): Promise<ImpactMetrics> {
  const month = `monthly_${new Date().toISOString().slice(0, 7)}`;
  const empty: ImpactMetrics = {
    sessionsCompleted: 0,
    trialsSurfaced: 0,
    grantsSurfaced: 0,
    cancerGroups: {},
    countries: {},
    monthKey: month,
    monthSessions: 0,
    siteVisits: 0,
    feedback: {},
    feedbackByRole: {},
    available: false,
  };

  try {
    const { doc, getDoc } = await import('firebase/firestore');
    const db = await getDb();
    const [totalsSnap, monthSnap] = await Promise.all([
      getDoc(doc(db, 'metrics', 'totals')),
      getDoc(doc(db, 'metrics', month)),
    ]);

    // Absent documents are the normal state before the first search completes,
    // not an error.
    const totals = readCounters(totalsSnap.data() as Record<string, unknown> | undefined);
    const monthly = readCounters(monthSnap.data() as Record<string, unknown> | undefined);

    return {
      sessionsCompleted: totals.sessions,
      trialsSurfaced: totals.trials,
      grantsSurfaced: totals.grants,
      cancerGroups: totals.cancerGroups,
      countries: totals.countries,
      monthKey: month,
      monthSessions: monthly.sessions,
      siteVisits: totals.visits,
      feedback: totals.feedback,
      feedbackByRole: totals.feedbackByRole,
      available: true,
    };
  } catch {
    return empty;
  }
}
