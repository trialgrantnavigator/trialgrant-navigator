/**
 * Anonymous aggregate usage counters. Design doc §11.
 *
 * What leaves the browser is three integers, a broad organ category, and a
 * country code. No session id, no timestamp, no diagnosis string, nothing that
 * could be joined back into a record of what any individual searched for. The
 * data model only ever holds running totals, so there is no log to reconstruct
 * an individual's activity from even in principle.
 *
 * No third-party analytics SDK is used, deliberately (§11): those are built for
 * per-user tracking, would require a cookie-consent banner under GDPR even when
 * configured conservatively, and would add a vendor whose data practices need
 * separate vetting and disclosure.
 */

import { PROXY_ROUTES, type MetricCounter } from '@/types';
import { organsIn, type OrganKey } from '@/lib/gates/organProfiles';
import type { FeedbackAnswers } from '../../functions/src/feedback';

/**
 * Broad organ categories only — never the free-text diagnosis.
 *
 * "Pancreatic Ductal Adenocarcinoma, moderately differentiated" becomes
 * `pancreatic`. §4 rec 4 notes that a rare diagnosis combined with age and
 * location can function as a quasi-identifier; coarsening to one of twelve
 * organ groups is what keeps that from being reassembled here.
 */
export type MetricsGroup =
  | 'lung' | 'breast' | 'pancreatic' | 'colorectal' | 'gastric' | 'prostate'
  | 'ovarian' | 'melanoma' | 'renal' | 'bladder' | 'leukemia' | 'cns' | 'other';

/**
 * Metrics keep the original twelve groups even though matching now recognizes
 * more organs. The server accepts only this closed set, and finer groups for
 * rarer cancers (mesothelioma, testicular) would sharpen exactly the
 * quasi-identifier risk this coarsening exists to blunt. Blood cancers fold
 * into the existing "leukemia" group, which the Impact page already labels
 * "Blood cancers"; the rest count as "other".
 */
const METRICS_GROUP: Record<OrganKey, MetricsGroup> = {
  lung: 'lung', breast: 'breast', pancreatic: 'pancreatic', colorectal: 'colorectal',
  gastric: 'gastric', prostate: 'prostate', ovarian: 'ovarian', melanoma: 'melanoma',
  renal: 'renal', bladder: 'bladder', leukemia: 'leukemia', cns: 'cns',
  lymphoma: 'leukemia', myeloma: 'leukemia', mds: 'leukemia',
  liver: 'other', biliary: 'other', head_neck: 'other', thyroid: 'other', uterine: 'other',
  cervical: 'other', esophageal: 'other', sarcoma: 'other', mesothelioma: 'other',
  neuroendocrine: 'other', testicular: 'other', skin: 'other', anal: 'other',
};

export function cancerGroupOf(cancerType: string): MetricsGroup {
  const organ = [...organsIn(cancerType)][0];
  return organ ? METRICS_GROUP[organ] : 'other';
}

export interface ReportMetricsInput {
  cancerType: string;
  countryCode: string;
  trialsSurfaced: number;
  grantsSurfaced: number;
  baseUrl?: string;
  getAppCheckToken?: () => Promise<string | null>;
}

/**
 * Fires once per completed search. Failures are swallowed: a counter that did
 * not increment is not worth surfacing to someone who came here looking for
 * treatment options, and must never block or delay their results.
 */
export async function reportMetrics(input: ReportMetricsInput): Promise<void> {
  const counters: Partial<Record<MetricCounter, number>> = {
    sessions_completed: 1,
  };
  if (input.trialsSurfaced > 0) counters.trials_surfaced = input.trialsSurfaced;
  if (input.grantsSurfaced > 0) counters.grants_surfaced = input.grantsSurfaced;

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await input.getAppCheckToken?.();
    if (token) headers['X-Firebase-AppCheck'] = token;

    await fetch(`${input.baseUrl ?? ''}${PROXY_ROUTES.metrics}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        counters,
        cancerGroup: cancerGroupOf(input.cancerType),
        countryCode: input.countryCode || null,
      }),
      // Survives the page being closed straight after results render.
      keepalive: true,
    });
  } catch {
    // Intentionally silent.
  }
}

/**
 * Fires once per page load: one more on a single running total, nothing
 * else. No cookie, no stored id, no cancer group or country, so it counts
 * visits, not unique people (Connor's choice over a cookie banner,
 * 2026-10-06). Requests without a valid App Check token are rejected by the
 * server, which keeps most bots out of the count. Failures are swallowed.
 */
let visitReported = false;
export async function reportVisit(input: {
  baseUrl?: string;
  getAppCheckToken?: () => Promise<string | null>;
}): Promise<void> {
  // React runs mount effects twice in development; count a page load once.
  if (visitReported) return;
  visitReported = true;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await input.getAppCheckToken?.();
    if (token) headers['X-Firebase-AppCheck'] = token;
    const counters: Partial<Record<MetricCounter, number>> = { site_visits: 1 };
    await fetch(`${input.baseUrl ?? ''}${PROXY_ROUTES.metrics}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ counters, cancerGroup: null, countryCode: null }),
      keepalive: true,
    });
  } catch {
    // Intentionally silent.
  }
}

/**
 * Results-page feedback (FeedbackCard.tsx). Closed answers only; the server
 * re-checks them against the same list (functions/src/feedback.ts) and keeps
 * running totals. Sent once per card, failures swallowed.
 */
export async function reportFeedback(input: {
  answers: FeedbackAnswers;
  baseUrl?: string;
  getAppCheckToken?: () => Promise<string | null>;
}): Promise<void> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await input.getAppCheckToken?.();
    if (token) headers['X-Firebase-AppCheck'] = token;
    await fetch(`${input.baseUrl ?? ''}${PROXY_ROUTES.metrics}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ counters: {}, cancerGroup: null, countryCode: null, feedback: input.answers }),
      keepalive: true,
    });
  } catch {
    // Intentionally silent.
  }
}

/** Below this, a broken-out count is shown as a range rather than a number. */
export const SUPPRESSION_THRESHOLD = 5;

/**
 * Small-number suppression (§11). A specific cancer type in a specific country
 * at a count of one or two can identify a person even with no name attached, so
 * narrow breakdowns below the threshold are never displayed as exact figures.
 */
export function suppressSmall(count: number): string {
  if (count <= 0) return '0';
  return count < SUPPRESSION_THRESHOLD ? `fewer than ${SUPPRESSION_THRESHOLD}` : String(count);
}
