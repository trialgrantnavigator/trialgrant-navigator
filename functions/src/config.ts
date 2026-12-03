/**
 * Server-side configuration. Reads `functions/.env`, never the root `.env`.
 *
 * Secrets are read through accessors rather than exported as constants so that
 * a missing key surfaces as a clear error at request time instead of an
 * undefined value silently reaching an upstream API as an empty credential.
 */

export class MissingSecretError extends Error {}

function readSecret(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new MissingSecretError(
      `${name} is not configured. Set it in functions/.env for local development, or with \`firebase functions:secrets:set ${name}\` for deployment.`,
    );
  }
  return value.trim();
}

export function nciApiKey(): string {
  return readSecret('NCI_API_KEY');
}

export function hasNciKey(): boolean {
  return Boolean(process.env.NCI_API_KEY?.trim());
}

export function allowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * App Check enforcement. Defaults to ON: an unset or malformed value must not
 * silently disable the only thing standing between a billable key and anyone
 * who reads the client bundle (§5.1).
 */
export function enforceAppCheck(): boolean {
  return process.env.ENFORCE_APP_CHECK !== 'false';
}

export function rateLimitMaxRequests(): number {
  const parsed = Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
}

export function rateLimitWindowSeconds(): number {
  const parsed = Number.parseInt(process.env.RATE_LIMIT_WINDOW_SECONDS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

/**
 * gemini-3.8-flash since 2026-12-02. gemini-3.7-flash, which the site ran on
 * until then, retires 2027-01-28; 3.8 is listed to 2027-09-02 or later at the
 * same price (Google's model lifecycle page). Tested on 10 profiles first:
 * same #1 trial as 3.7 in 9 of 10 at MEDIUM thinking, but slow on some
 * patients, hence the time limit in hedgedMatch.ts. gemini-4-hydrogen
 * refused 13 of 20 calls that day. Overridable from functions/.env via
 * GEMINI_MODEL.
 */
export const GEMINI_MODEL = 'gemini-3.8-flash';

/**
 * Sampling temperature for every model call (matching and drafts). One
 * constant so the server and the real-AI test scripts can't disagree; the
 * scripts each had their own hard-coded copy. Google recommends the
 * default 1.0 for all Gemini 3 models and warns lower values can cause
 * looping or degraded reasoning. Set to 0 on 2026-10-03 after scripts/compareTemperature.ts (42 real
 * calls, 6 cases at 0 / 0.2 / 1.0): 0 gave identical results across runs
 * most often, no failed answers at any setting, top pick never changed.
 * For a health tool, the same patient should get the same results, and a
 * bug that only appears on some runs is how the "mismatch repair" drop hid.
 * Watch the logs for "Model response parse failure" (how looping would
 * show up).
 */
export const MATCH_TEMPERATURE = 0;
export const CTGOV_BASE_URL = 'https://clinicaltrials.gov/api/v2/studies';
export const NCI_BASE_URL = 'https://clinicaltrialsapi.cancer.gov/api/v2/trials';

/** Set automatically in the Cloud Functions runtime. */
export function gcpProject(): string {
  const project =
    process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCP_PROJECT;
  if (!project) {
    throw new MissingSecretError(
      'No GCP project id in the environment. Set GOOGLE_CLOUD_PROJECT for local runs.',
    );
  }
  return project;
}

/**
 * Defaults to `global`, not a region. Gemini 3.x models are served from the
 * global Vertex endpoint; `us-central1` returns 404 for them even though the
 * region's model-list endpoint reports them as present. That listing enumerates
 * models the publisher knows about, not what the region can actually serve —
 * confirmed by probing both (gemini-2.5-flash works in us-central1,
 * gemini-3.7-flash only from global).
 */
export function vertexLocation(): string {
  return process.env.VERTEX_LOCATION ?? 'global';
}

/**
 * Global ceiling on model calls per UTC day — the only control that bounds total
 * spend. Defaults low on purpose: an unset value must not mean "unlimited" on a
 * billable endpoint.
 */
export function maxDailyModelCalls(): number {
  const parsed = Number.parseInt(process.env.MAX_DAILY_MODEL_CALLS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 500;
}
