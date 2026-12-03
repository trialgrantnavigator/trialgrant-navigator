/**
 * The shared proxy. Design doc §5.
 *
 * Exposes three endpoints to the browser. Every request passes the same guards
 * in the same order: CORS origin, App Check attestation, then per-IP rate limit
 * — cheapest rejection first. Match requests additionally reserve against a
 * global daily ceiling before any model call.
 *
 * There is no Gemini credential anywhere: Vertex AI authenticates with the
 * function's own service-account identity. Only the NCI developer key is held
 * here, and only when NCI retrieval is enabled.
 *
 * No patient data is written anywhere. The metrics endpoint increments fixed
 * counters and stores nothing per-request (§11); the rate limiter stores a
 * hashed key, a count, and a window boundary and nothing else (§5.1).
 */

import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import type { Response } from 'express';
import { onRequest, type Request } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { MissingSecretError, NCI_BASE_URL, hasNciKey, nciApiKey } from './config.js';
import { reserveModelCall } from './dailyBudget.js';
import { cleanFeedback } from './feedback.js';
import { cleanClientError } from './clientError.js';
import { cleanBetaFeedback, cleanBetaSearch } from './betaFeedback.js';
import { VertexError, generateMatch } from './vertex.js';
import { generateMatchHedged } from './hedgedMatch.js';
import { applyCors, sendError, verifyAppCheck } from './http.js';
import {
  SYSTEM_INSTRUCTION,
  buildPrompt,
  parseMatchResponse,
  MatchResponseParseError,
} from './prompt.js';
import {
  DRAFT_SYSTEM_INSTRUCTION,
  DraftParseError,
  buildDraftPrompt,
  parseDraftResponse,
  type DraftContext,
} from './draftPrompt.js';
import { checkRateLimit, clientIpFrom } from './rateLimit.js';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 10 });

async function handleMatch(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown> | undefined;
  const candidates = body?.candidates;
  if (!body || !Array.isArray(candidates)) {
    sendError(res, 'bad_request', 'Request must include a candidates array.');
    return;
  }

  // An empty pool means retrieval found nothing. Calling the model would only
  // invite it to invent trials, and the registry gate would drop them all.
  if (candidates.length === 0) {
    res.json({ patientSummary: '', matchedTrials: [], grantOrder: [] });
    return;
  }

  // The global daily ceiling is checked before the call, not after — it is the
  // only control that bounds total spend (§5.1).
  let budget;
  try {
    budget = await reserveModelCall();
  } catch (error) {
    logger.error('Budget counter unavailable; refusing model call', { error: String(error) });
    sendError(res, 'internal', 'The service is temporarily unavailable. Please try again shortly.');
    return;
  }

  if (!budget.allowed) {
    logger.warn('Daily model-call ceiling reached', { used: budget.used, limit: budget.limit });
    sendError(
      res,
      'rate_limited',
      'We have reached today’s matching capacity. Please try again tomorrow.',
    );
    return;
  }

  const prompt = buildPrompt(body as never);

  let generated;
  try {
    generated = await generateMatchHedged({
      generate: (options) => generateMatch(SYSTEM_INSTRUCTION, prompt, options),
      reserveExtraCall: async () => (await reserveModelCall()).allowed,
    });
  } catch (error) {
    const status = error instanceof VertexError ? error.status : 0;
    logger.error('Vertex request failed', { status });
    sendError(res, 'upstream_failure', 'The matching service is unavailable. Please try again.');
    return;
  }

  try {
    const parsed = parseMatchResponse(generated.text);
    // How many trials the model picked (2026-10-12): an empty list makes the
    // browser fall back to the local ranker, and without this count a
    // fallback after a 200 could not be told apart from a lost reply.
    // thinkingLevel and hedged (2026-12-02) show how often the time limit
    // fell back to LOW; watch them after a model change.
    logger.info('Match completed', {
      usage: generated.usage,
      budgetUsed: budget.used,
      matched: parsed.matchedTrials.length,
      thinkingLevel: generated.thinkingLevel,
      hedged: generated.hedged,
    });
    res.json(parsed);
  } catch (error) {
    if (error instanceof MatchResponseParseError) {
      logger.error('Model response parse failure', { error: error.message });
      sendError(res, 'upstream_failure', 'The matching service returned an unreadable response.');
      return;
    }
    throw error;
  }
}

async function handleDraft(req: Request, res: Response): Promise<void> {
  const body = req.body as Partial<DraftContext> | undefined;
  if (!body || (body.kind !== 'clinician' && body.kind !== 'grant')) {
    sendError(res, 'bad_request', 'Request must include kind: "clinician" or "grant".');
    return;
  }

  // Drafts are model calls, so they reserve against the same global ceiling as
  // matching (§5.1.2). Without this a second endpoint would quietly bypass the
  // only control that bounds total spend.
  let budget;
  try {
    budget = await reserveModelCall();
  } catch (error) {
    logger.error('Budget counter unavailable; refusing draft', { error: String(error) });
    sendError(res, 'internal', 'The service is temporarily unavailable. Please try again shortly.');
    return;
  }
  if (!budget.allowed) {
    sendError(res, 'rate_limited', 'We have reached today’s capacity. Please try again tomorrow.');
    return;
  }

  const context: DraftContext = {
    kind: body.kind,
    language: body.language === 'es' ? 'es' : 'en',
    cancerType: String(body.cancerType ?? ''),
    cancerStage: String(body.cancerStage ?? ''),
    biomarkers: Array.isArray(body.biomarkers) ? body.biomarkers.map(String).slice(0, 12) : [],
    priorTherapyLines:
      typeof body.priorTherapyLines === 'number' ? body.priorTherapyLines : null,
    trialTitle: body.trialTitle ? String(body.trialTitle) : undefined,
    trialId: body.trialId ? String(body.trialId) : undefined,
    trialUrl: body.trialUrl ? String(body.trialUrl) : undefined,
    trialSite: body.trialSite ? String(body.trialSite) : undefined,
    // Capped like `biomarkers` above: the count is bounded by the trial's own
    // criteria list, but the request is still untrusted input.
    exclusionQuestions: Array.isArray(body.exclusionQuestions)
      ? body.exclusionQuestions.map(String).slice(0, 25)
      : undefined,
    programName: body.programName ? String(body.programName) : undefined,
    organization: body.organization ? String(body.organization) : undefined,
  };

  let generated;
  try {
    // LOW: a short message, not a ranking, and the browser waits only 45 s for
    // it. gemini-3.8-flash's default thinking took over a minute on some
    // matches (2026-12-02).
    generated = await generateMatch(DRAFT_SYSTEM_INSTRUCTION, buildDraftPrompt(context), {
      thinkingLevel: 'LOW',
    });
  } catch (error) {
    const status = error instanceof VertexError ? error.status : 0;
    logger.error('Vertex draft request failed', { status });
    sendError(res, 'upstream_failure', 'The drafting service is unavailable. Please try again.');
    return;
  }

  try {
    res.json(parseDraftResponse(generated.text));
  } catch (error) {
    if (error instanceof DraftParseError) {
      logger.error('Draft parse failure', { error: error.message });
      sendError(res, 'upstream_failure', 'The drafting service returned an unreadable response.');
      return;
    }
    throw error;
  }
}

async function handleNciSearch(req: Request, res: Response): Promise<void> {
  // Logged at entry, before anything can return early. Without this, a route
  // that is never called and a key that is never readable produce exactly the
  // same silence, and the two need entirely different fixes.
  const keyPresent = hasNciKey();
  logger.info('NCI route reached', { keyPresent });

  if (!keyPresent) {
    // Configured-off is a normal state, not a failure: §3.2 retrieval degrades
    // to ClinicalTrials.gov coverage rather than erroring. The shape matches
    // the success path, which it did not before: the client reads `trials`.
    res.json({ trials: [] });
    return;
  }

  // Only cancerType is read, and now only cancerType is sent. Anything else
  // arriving here would be data reaching our server for no purpose.
  const body = req.body as { cancerType?: string } | undefined;
  if (!body?.cancerType) {
    sendError(res, 'bad_request', 'Request must include a cancerType.');
    return;
  }

  // `keyword`, not `maintype`. Checked against the live API: `maintype` and
  // `diseases` both match NCI Thesaurus vocabulary, so a free-text diagnosis
  // like "Pancreatic Ductal Adenocarcinoma" returns total = 0 from either.
  // `keyword` takes the patient's own words and returned 376 trials for
  // "pancreatic".
  const url = new URL(NCI_BASE_URL);
  url.searchParams.set('keyword', body.cancerType);
  url.searchParams.set('current_trial_status', 'Active');
  url.searchParams.set('size', '50');

  const upstream = await fetch(url, { headers: { 'x-api-key': nciApiKey() } });
  if (!upstream.ok) {
    logger.error('NCI request failed', { status: upstream.status });
    sendError(res, 'upstream_failure', 'The NCI registry is unavailable.');
    return;
  }

  // Trimmed here, normalized in the browser. A TrialCandidate is defined in the
  // app's src/, which this package cannot import (rootDir: src), and copying the
  // type across the boundary would let the two drift. So the proxy — which
  // exists only because the key must stay server-side — narrows the payload and
  // leaves the shape conversion beside the ClinicalTrials.gov one, where it is
  // testable against a real recorded response.
  //
  // The narrowing is not cosmetic: a single trial here carried 462 sites and a
  // full protocol description, and fifty of them would be megabytes over a
  // phone connection.
  const payload = (await upstream.json()) as { data?: unknown; total?: unknown };
  const raw = Array.isArray(payload.data) ? payload.data : [];
  const trials = raw.map(trimNciTrial).filter((trial) => trial !== null);
  // Counts only, no diagnosis text: without this, a silent zero and a working
  // query produced identical logs, and there was no way to answer whether the
  // second source was contributing anything at all.
  logger.info('NCI search', {
    matched: typeof payload.total === 'number' ? payload.total : null,
    returned: raw.length,
    usable: trials.length,
  });
  res.json({ trials });
}

interface NciSiteLike {
  org_name?: unknown; org_city?: unknown; org_state_or_province?: unknown;
  org_country?: unknown; org_postal_code?: unknown; recruitment_status?: unknown;
  org_coordinates?: { lat?: unknown; lon?: unknown } | null;
  contact_name?: unknown; contact_phone?: unknown; contact_email?: unknown;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Only the fields the client normalizer reads. Unknown shapes become null. */
function trimNciTrial(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== 'object') return null;
  const t = input as Record<string, any>;
  if (!str(t.nct_id) && !str(t.nci_id)) return null;

  const structured = t.eligibility?.structured ?? {};
  const unstructured = Array.isArray(t.eligibility?.unstructured) ? t.eligibility.unstructured : [];

  return {
    nci_id: str(t.nci_id),
    nct_id: str(t.nct_id),
    brief_title: str(t.brief_title),
    official_title: str(t.official_title),
    brief_summary: str(t.brief_summary),
    phase: str(t.phase),
    study_protocol_type: str(t.study_protocol_type),
    primary_purpose: str(t.primary_purpose),
    current_trial_status: str(t.current_trial_status),
    record_verification_date: str(t.record_verification_date),
    min_age_in_years: numOrNull(structured.min_age_in_years),
    max_age_in_years: numOrNull(structured.max_age_in_years),
    sex: str(structured.sex),
    // Ordered as the registry orders it, so the criteria read as written.
    eligibility_text: unstructured
      .slice()
      .sort((a: any, b: any) => (a?.display_order ?? 0) - (b?.display_order ?? 0))
      .map((item: any) =>
        `${item?.inclusion_indicator ? 'Inclusion' : 'Exclusion'}: ${str(item?.description)}`)
      .filter((line: string) => line.length > 12)
      .join('\n'),
    diseases: (Array.isArray(t.diseases) ? t.diseases : [])
      .map((d: any) => str(d?.name)).filter(Boolean).slice(0, 40),
    biomarkers: (Array.isArray(t.biomarkers) ? t.biomarkers : [])
      .map((b: any) => str(b?.name)).filter(Boolean).slice(0, 40),
    central_contact: t.central_contact
      ? {
          name: str(t.central_contact.name),
          phone: str(t.central_contact.phone),
          email: str(t.central_contact.email),
        }
      : null,
    // Capped: the sites list is the bulk of the payload, and the client only
    // ever shows the nearest few.
    sites: (Array.isArray(t.sites) ? t.sites : []).slice(0, 120).map((s: NciSiteLike) => ({
      org_name: str(s.org_name),
      org_city: str(s.org_city),
      org_state_or_province: str(s.org_state_or_province),
      org_country: str(s.org_country),
      org_postal_code: str(s.org_postal_code),
      recruitment_status: str(s.recruitment_status),
      lat: numOrNull(s.org_coordinates?.lat),
      lon: numOrNull(s.org_coordinates?.lon),
      contact_name: str(s.contact_name),
      contact_phone: str(s.contact_phone),
      contact_email: str(s.contact_email),
    })),
  };
}

/**
 * The curated grants collection is the one piece of this app's own research
 * (real programs, real contact info, real verification work) rather than
 * public registry data — so unlike supplemental_trials, its Firestore rule is
 * `allow read: if false` (see firestore.rules). This route is the only path
 * to it, gated behind the same App Check + rate limit every other proxy call
 * gets, which is the actual protection: it stops a scripted bulk read, which
 * a public Firestore rule could not.
 *
 * Filtering here is deliberately partial, not the full deterministic match in
 * src/lib/gates/grantFilter.ts. That logic depends on organProfiles.ts (organ
 * keyword matching for cancer type), which this package cannot import — see
 * the trimNciTrial comment above for the same rootDir constraint. Duplicating
 * organ matching here would create a second copy to keep in sync, which this
 * project has already been burned by once (matchedBiomarkers/biomarkerOverlap,
 * see progress.md). So this route does the one safe, un-duplicatable
 * narrowing — country, a plain string match — and the client runs the
 * existing, already-tested filterGrants() for cancer type, the child-specific
 * age gate, and distance advisories on the smaller result.
 */
async function handleGrantsSearch(req: Request, res: Response): Promise<void> {
  const body = req.body as { country?: unknown } | undefined;
  const country = typeof body?.country === 'string' ? body.country.trim() : '';
  if (!country) {
    sendError(res, 'bad_request', 'Request must include a country.');
    return;
  }

  const db = getFirestore();
  const snapshot = await db.collection('grants').where('eligible_countries', 'array-contains', country).get();
  const grants = snapshot.docs.map((doc) => doc.data());
  logger.info('Grants search', { country, returned: grants.length });
  res.json({ grants });
}

const ALLOWED_COUNTERS = new Set(['sessions_completed', 'trials_surfaced', 'grants_surfaced', 'site_visits']);

/**
 * The twelve organ groups plus a catch-all. A closed set, for the same reason
 * the counter names are closed: an arbitrary key would let a caller create
 * fields, which is how an aggregate store quietly becomes an event log (§11).
 */
const ALLOWED_CANCER_GROUPS = new Set([
  'lung', 'breast', 'pancreatic', 'colorectal', 'gastric', 'prostate',
  'ovarian', 'melanoma', 'renal', 'bladder', 'leukemia', 'cns', 'other',
]);

/** `metrics/monthly_YYYY-MM` — §11 asks for monthly rollups, not per-day. */
function monthKey(at: Date = new Date()): string {
  return `monthly_${at.toISOString().slice(0, 7)}`;
}

async function handleMetrics(req: Request, res: Response): Promise<void> {
  const body = req.body as
    | { counters?: Record<string, unknown>; cancerGroup?: unknown; countryCode?: unknown; feedback?: unknown }
    | undefined;

  const updates: Record<string, FieldValue | Record<string, FieldValue>> = {};
  for (const [name, value] of Object.entries(body?.counters ?? {})) {
    if (!ALLOWED_COUNTERS.has(name)) continue;
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000) continue;
    updates[name] = FieldValue.increment(amount);
  }

  // Breakdowns are stored as maps keyed by a closed vocabulary. Country stays
  // at two-letter level and the diagnosis is already coarsened to an organ
  // group client-side, so nothing finer than that ever reaches storage.
  const group = typeof body?.cancerGroup === 'string' ? body.cancerGroup : null;
  if (group && ALLOWED_CANCER_GROUPS.has(group)) {
    updates.cancerGroups = { [group]: FieldValue.increment(1) };
  }

  const country = typeof body?.countryCode === 'string' ? body.countryCode.toUpperCase() : null;
  if (country && /^[A-Z]{2}$/.test(country)) {
    updates.countries = { [country]: FieldValue.increment(1) };
  }

  // Results-page feedback (feedback.ts): closed answers only, stored as
  // running totals. "helpful_more" counts every "More helpful"; the byRole
  // map holds the same answers split by who is searching ("family__helpful_more").
  const feedback = cleanFeedback(body?.feedback);
  const answered = Object.entries(feedback);
  if (answered.length > 0) {
    const counts: Record<string, FieldValue> = { responses: FieldValue.increment(1) };
    const byRole: Record<string, FieldValue> = {};
    for (const [question, answer] of answered) {
      counts[`${question}_${answer}`] = FieldValue.increment(1);
      if (feedback.role && question !== 'role') {
        byRole[`${feedback.role}__${question}_${answer}`] = FieldValue.increment(1);
      }
    }
    updates.feedback = counts;
    if (Object.keys(byRole).length > 0) updates.feedbackByRole = byRole;
  }

  if (Object.keys(updates).length > 0) {
    const db = getFirestore();
    const collectionRef = db.collection('metrics');
    // Running totals and the current month get the same increments, so the
    // transparency page can show both lifetime and recent activity without
    // storing anything per-request.
    await Promise.all([
      collectionRef.doc('totals').set(updates, { merge: true }),
      collectionRef.doc(monthKey()).set(updates, { merge: true }),
    ]);
  }

  res.status(204).send('');
}

/* The NCI key is declared here, not just stored. A v2 function only receives a
   Secret Manager value that its own options name, so without this line
   `firebase functions:secrets:set NCI_API_KEY` succeeds, the deploy succeeds,
   and NCI retrieval stays silently off because process.env never holds it. */
export const api = onRequest({ secrets: ['NCI_API_KEY'] }, async (req, res) => {
  if (!applyCors(req, res)) {
    sendError(res, 'bad_request', 'Origin not allowed.');
    return;
  }
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    sendError(res, 'bad_request', 'Only POST is supported.');
    return;
  }

  const route = req.path.replace(/^\/api/, '').replace(/\/$/, '') || '/';

  // Two routes skip App Check on purpose, and still pass the origin check
  // above and the rate limit below:
  // - Browser error reports: App Check hanging is one of the failures they
  //   exist to reveal (clientError.ts). Capped, scrubbed, logs only.
  // - The assistance programs (Connor, 2026-10-09): a visitor whose browser
  //   blocks App Check (an ad blocker, strict tracking protection) lost the
  //   whole Travel & cost help tab, not just the AI. Reading the programs
  //   costs nothing, so they load without it; the AI, drafts and NCI stay
  //   behind it.
  // - Beta records and feedback: testers with blockers must still be able to
  //   report, and those are the reports most worth having. Allow-listed and
  //   capped (betaFeedback.ts), beta mode only.
  const skipsAppCheck =
    route === '/client-error' || route === '/grants/search' || route === '/beta-search' || route === '/beta-feedback';
  if (!skipsAppCheck && !(await verifyAppCheck(req))) {
    sendError(res, 'app_check_failed', 'App Check verification failed.');
    return;
  }

  try {
    let limit;
    try {
      limit = await checkRateLimit(clientIpFrom(req.headers));
    } catch (error) {
      // Fail CLOSED. This layer exists for the case where App Check attestation
      // was circumvented (§5.1), so serving traffic with it unavailable would
      // leave a billable endpoint with no working protection at all. The cost is
      // that a Firestore outage takes the app down rather than degrading it —
      // deliberate, and a one-line change here if that trade is ever revisited.
      logger.error('Rate limiter unavailable; refusing request', { error: String(error) });
      sendError(res, 'internal', 'The service is temporarily unavailable. Please try again shortly.');
      return;
    }

    if (!limit.allowed) {
      res.set('Retry-After', String(limit.retryAfterSeconds));
      // Distinct from the daily ceiling above: this one clears in minutes, and
      // a clinic behind one address can trip it without anything being wrong.
      sendError(res, 'too_many_requests', 'Too many requests from this network. Please wait a few minutes and try again.');
      return;
    }

    switch (route) {
      case '/match':
        await handleMatch(req, res);
        return;
      case '/nci/search':
        await handleNciSearch(req, res);
        return;
      case '/metrics':
        await handleMetrics(req, res);
        return;
      case '/draft':
        await handleDraft(req, res);
        return;
      case '/grants/search':
        await handleGrantsSearch(req, res);
        return;
      case '/beta-search': {
        // Every beta search's results (betaFeedback.ts, BetaSearch), keyed
        // by its random id so a resend overwrites rather than duplicates.
        const search = cleanBetaSearch(req.body);
        if (!search) {
          sendError(res, 'bad_request', 'Nothing to record.');
          return;
        }
        await getFirestore().collection('beta_searches').doc(search.searchId).set({ ...search, createdAt: FieldValue.serverTimestamp() });
        res.status(204).send('');
        return;
      }
      case '/beta-feedback': {
        // Private beta only (betaFeedback.ts): the one place a visitor's
        // typed text is stored, allow-listed and capped there. Written
        // with the Admin SDK; Firestore rules give browsers no access.
        const feedback = cleanBetaFeedback(req.body);
        if (!feedback) {
          sendError(res, 'bad_request', 'Nothing to send.');
          return;
        }
        await getFirestore().collection('beta_feedback').add({ ...feedback, createdAt: FieldValue.serverTimestamp() });
        res.status(204).send('');
        return;
      }
      case '/client-error': {
        const report = cleanClientError(req.body);
        // Logged as `error`, not `message`: the logger's own message field
        // ("Client error") would overwrite it (seen on the first live test).
        if (report) {
          const { message, ...rest } = report;
          logger.warn('Client error', { ...rest, error: message });
        }
        res.status(204).send('');
        return;
      }
      default:
        sendError(res, 'bad_request', `Unknown route: ${route}`);
        return;
    }
  } catch (error) {
    if (error instanceof MissingSecretError) {
      logger.error('Missing secret', { error: error.message });
      sendError(res, 'internal', 'The service is not fully configured.');
      return;
    }
    logger.error('Unhandled proxy error', { error: String(error) });
    sendError(res, 'internal', 'An unexpected error occurred.');
  }
});
