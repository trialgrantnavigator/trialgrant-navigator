/**
 * Multi-profile real-AI batch — the AI-ranking-layer counterpart to
 * scripts/profileBatch.ts (which deliberately stays on the local ranker).
 *
 * Calls Vertex AI (Gemini) DIRECTLY, the same way scripts/verifyPipeline.ts
 * does for one profile — bypassing the Cloud Function proxy entirely, so no
 * App Check token or debug token is needed. Auth is your own Google Cloud
 * Application Default Credentials, not the app's.
 *
 * *** THIS COSTS REAL MONEY AND IS NOT BOUNDED BY THE APP'S OWN COST CAP. ***
 * MAX_DAILY_MODEL_CALLS (functions/.env) only limits calls that go through
 * the proxy. This script's calls do not, so that safety net does not apply
 * here — the only limit is whatever --count you pass. Defaults to a small
 * number on purpose; raise it deliberately, not by habit.
 *
 * What it actually checks, per profile — two different questions, reported
 * separately so neither hides the other:
 *  - RAW (pre-safety-net): does the model's own, unaided selection include
 *    the single strongest biomarker-matched candidate the deterministic
 *    local ranker would pick as #1? This is a diagnostic for the model
 *    itself — e.g. whether a prompt change actually improved its judgment —
 *    and intentionally does NOT reflect what a real user sees, since the
 *    real app never shows the model's raw, unpatched output.
 *  - FINAL (matches production exactly): runs the real
 *    ensureTopBiomarkerMatchIncluded() safety-net patch, THEN the real
 *    safety gates, in the same order runPipeline() does. This is the
 *    number that answers "how accurate is the app a user actually sees,"
 *    since it is the same code path, patch included, not a stripped-down
 *    version of it.
 *  A row where RAW is MISSING but FINAL is fine means the safety net did
 *  its job. A row where FINAL is still wrong is a real, live gap — nothing
 *  downstream of this script corrects it.
 *
 * Usage:
 *   gcloud auth application-default login   (once, if not already done)
 *   npm run verify:ai-batch                 (defaults to 10 profiles)
 *   npm run verify:ai-batch -- --count 25
 *
 * Token usage is logged per call and totaled at the end. A dollar estimate
 * is only printed when GEMINI_INPUT_COST_PER_1K and GEMINI_OUTPUT_COST_PER_1K
 * are set (as env vars, or in functions/.env) -- this script does not know
 * your actual negotiated/current Gemini pricing and will not guess at one.
 * Get the real, authoritative number from Cloud Billing (filter to the
 * Vertex AI SKU for today) rather than trusting any estimate, this script's
 * included, for anything that matters.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleAuth } from 'google-auth-library';
import { applySafetyGates } from '../src/lib/gates';
import { assembleCandidatePool, createLiveTransport } from '../src/lib/retrieval';
import { createLocalRanker } from '../src/lib/matching/localRanker';
import { ensureTopBiomarkerMatchIncluded } from '../src/lib/matching/biomarkerSafetyNet';
import { buildSyntheticProfiles } from './syntheticProfiles';
import type { LlmMatchedTrial, PatientProfile } from '../src/types';
import { SYSTEM_INSTRUCTION, buildPrompt, parseMatchResponse } from '../functions/src/prompt';
import { MATCH_TEMPERATURE } from '../functions/src/config';
import { buildMatchRequestBody } from '../src/lib/matching/proxyProvider';

const ROOT = join(import.meta.dirname, '..');
const DEFAULT_COUNT = 10;

function loadFunctionsEnv(): Record<string, string> {
  const raw = readFileSync(join(ROOT, 'functions/.env'), 'utf8');
  const env: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    env[trimmed.slice(0, index).trim()] = trimmed
      .slice(index + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
  }
  return env;
}

function parseCount(): number {
  const flagIndex = process.argv.indexOf('--count');
  if (flagIndex === -1) return DEFAULT_COUNT;
  const value = Number(process.argv[flagIndex + 1]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : DEFAULT_COUNT;
}

interface TokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

interface BatchRow {
  organ: string;
  country: string;
  biomarkers: string;
  poolSize: number;
  modelReturned: number;
  localTop: string | null;
  rawIncludedLocalTop: boolean | null; // null = no local top candidate to check against
  safetyNetFired: boolean; // true if the patch had to add the top pick back
  finalKept: number; // after safety net + real safety gates — what a user would see
  finalDropped: number;
  finalIncludesLocalTop: boolean | null; // the real, production-equivalent answer
  latencyMs: number;
  usage: TokenUsage | null;
  error: string | null;
}

/**
 * Optional, explicit, never guessed. Both env vars must be set (in the shell
 * or functions/.env) for a dollar figure to print at all -- see the file
 * header on why this script refuses to assume a price.
 */
function readPricing(env: Record<string, string>): { inputPer1k: number; outputPer1k: number } | null {
  const inputPer1k = Number(env.GEMINI_INPUT_COST_PER_1K ?? process.env.GEMINI_INPUT_COST_PER_1K);
  const outputPer1k = Number(env.GEMINI_OUTPUT_COST_PER_1K ?? process.env.GEMINI_OUTPUT_COST_PER_1K);
  if (!Number.isFinite(inputPer1k) || !Number.isFinite(outputPer1k)) return null;
  return { inputPer1k, outputPer1k };
}

function estimateCost(
  usage: TokenUsage,
  pricing: { inputPer1k: number; outputPer1k: number } | null,
): number | null {
  if (!pricing) return null;
  return (usage.promptTokens / 1000) * pricing.inputPer1k + (usage.outputTokens / 1000) * pricing.outputPer1k;
}

async function runOne(
  profile: PatientProfile,
  auth: GoogleAuth,
  model: string,
  project: string,
  location: string,
): Promise<BatchRow> {
  const started = Date.now();
  const base: Omit<BatchRow, 'latencyMs'> = {
    organ: profile.cancerType,
    country: profile.country,
    biomarkers: profile.biomarkers.join(', ') || '(none)',
    poolSize: 0,
    modelReturned: 0,
    localTop: null,
    rawIncludedLocalTop: null,
    safetyNetFired: false,
    finalKept: 0,
    finalDropped: 0,
    finalIncludesLocalTop: null,
    usage: null,
    error: null,
  };

  try {
    const transport = createLiveTransport();
    const pool = await assembleCandidatePool(profile, { transport, supplementalTrials: [] });
    base.poolSize = pool.candidates.length;
    if (pool.candidates.length === 0) {
      return { ...base, latencyMs: Date.now() - started };
    }

    // What the deterministic local ranker would have picked as its #1 —
    // the thing to check the real model's answer against.
    const localRanker = createLocalRanker();
    const localSelected = await localRanker.match(profile, pool.candidates, profile.language);
    const localTop = localSelected[0] ?? null;
    base.localTop = localTop ? `${localTop.nctId} ${localTop.title.slice(0, 50)}` : null;

    // The exact request the live site sends. This script used to build its
    // own (25 unranked candidates, no eligibility text, no line-of-therapy
    // fit, no prior treatment), so its numbers described a different request.
    const prompt = buildPrompt(buildMatchRequestBody(profile, pool.candidates, 'en') as never);

    const client = await auth.getClient();
    const host = location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
    const response = await client.request<{
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    }>({
      url: `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:generateContent`,
      method: 'POST',
      data: {
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: MATCH_TEMPERATURE },
      },
    });

    const rawUsage = response.data.usageMetadata;
    if (rawUsage) {
      base.usage = {
        promptTokens: rawUsage.promptTokenCount ?? 0,
        outputTokens: rawUsage.candidatesTokenCount ?? 0,
        totalTokens: rawUsage.totalTokenCount ?? 0,
      };
    }

    const parsed = parseMatchResponse(response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
    base.modelReturned = parsed.matchedTrials.length;

    // RAW: the model's own, unaided selection — before any patch touches it.
    if (localTop) {
      base.rawIncludedLocalTop = parsed.matchedTrials.some((t: LlmMatchedTrial) => t.nctId === localTop.nctId);
    }

    // FINAL: the exact same two steps runPipeline() applies, in the same
    // order — safety net first, then the real safety gates. This is what a
    // real user actually sees for this search, not a stripped-down proxy
    // for it.
    const patched = ensureTopBiomarkerMatchIncluded(parsed.matchedTrials, pool.candidates, profile);
    base.safetyNetFired = patched.length !== parsed.matchedTrials.length
      || !patched.every((t) => parsed.matchedTrials.some((orig: LlmMatchedTrial) => orig.nctId === t.nctId));
    if (localTop) {
      base.finalIncludesLocalTop = patched.some((t) => t.nctId === localTop.nctId);
    }

    const report = applySafetyGates(patched, pool.candidates, profile);
    base.finalKept = report.kept.length;
    base.finalDropped = report.dropped.length;

    return { ...base, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ...base,
      error: error instanceof Error ? error.message.slice(0, 160) : String(error),
      latencyMs: Date.now() - started,
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  const count = parseCount();
  const env = loadFunctionsEnv();
  const model = env.GEMINI_MODEL ?? 'gemini-3.8-flash';
  const project = env.GOOGLE_CLOUD_PROJECT ?? 'trialgrant-navigator';
  const location = env.VERTEX_LOCATION ?? 'global';
  const pricing = readPricing(env);

  console.log(`Running ${count} profile(s) against REAL Vertex AI (${model}, direct, no App Check).`);
  console.log('This spends real budget outside MAX_DAILY_MODEL_CALLS. Ctrl-C now to abort.');
  console.log(
    pricing
      ? `Cost estimate enabled: $${pricing.inputPer1k}/1k input tokens, $${pricing.outputPer1k}/1k output tokens (from GEMINI_*_COST_PER_1K).`
      : 'No cost estimate: set GEMINI_INPUT_COST_PER_1K and GEMINI_OUTPUT_COST_PER_1K to enable one. Token counts still print either way.',
  );
  console.log('');

  const profiles = buildSyntheticProfiles(count);
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

  const rows: BatchRow[] = [];
  for (const [i, profile] of profiles.entries()) {
    const row = await runOne(profile, auth, model, project, location);
    rows.push(row);
    const rawFlag = row.error ? 'ERROR' : row.localTop === null ? 'n/a' : row.rawIncludedLocalTop ? 'ok' : 'MISSING';
    const finalFlag = row.error ? 'ERROR' : row.localTop === null ? 'n/a' : row.finalIncludesLocalTop ? 'ok' : 'STILL MISSING';
    const usageStr = row.usage
      ? `tok=${row.usage.promptTokens}in/${row.usage.outputTokens}out`
      : 'tok=n/a';
    const cost = row.usage ? estimateCost(row.usage, pricing) : null;
    const costStr = cost !== null ? ` ~$${cost.toFixed(4)}` : '';
    console.log(
      `[${String(i + 1).padStart(2, ' ')}/${profiles.length}] ${row.organ.padEnd(36)} ${row.country.padEnd(16)} pool=${row.poolSize} model=${row.modelReturned} raw=${rawFlag.padEnd(7)} final=${finalFlag.padEnd(13)} kept=${row.finalKept} ${usageStr}${costStr} (${row.latencyMs}ms)`,
    );
    if (row.error) console.log(`      -> ${row.error}`);
    await sleep(500); // real API, real cost — no reason to hammer it
  }

  const checkable = rows.filter((r) => !r.error && r.localTop !== null);
  const rawMissing = checkable.filter((r) => r.rawIncludedLocalTop === false);
  // Specifically: of the cases the model itself missed, how many did the
  // patch fix for THIS tracked candidate? Not the same as base.safetyNetFired,
  // which just means the patch added *some* candidate — the safety net's own
  // "strongest biomarker match" can differ from the local ranker's overall
  // #1 (different pools, different ranking), so it can fire without touching
  // the one this script is checking, or touch it without rawMissing being
  // true at all (nothing to report there, since raw already had it).
  const rawMissingFixedByNet = rawMissing.filter((r) => r.finalIncludesLocalTop === true);
  const anyPatchActivity = checkable.filter((r) => r.safetyNetFired).length;
  const stillMissingAfterFinal = checkable.filter((r) => r.finalIncludesLocalTop === false);
  const usageRows = rows.filter((r): r is BatchRow & { usage: TokenUsage } => r.usage !== null);
  const totalPromptTokens = usageRows.reduce((s, r) => s + r.usage.promptTokens, 0);
  const totalOutputTokens = usageRows.reduce((s, r) => s + r.usage.outputTokens, 0);
  const totalCost = pricing
    ? usageRows.reduce((s, r) => s + (estimateCost(r.usage, pricing) ?? 0), 0)
    : null;

  console.log('\n' + '='.repeat(100));
  console.log('SUMMARY — the Profile #2 question, at scale (raw AI vs. what a user actually sees)');
  console.log('='.repeat(100));
  console.log(`profiles run                              : ${rows.length}`);
  console.log(`errors                                    : ${rows.filter((r) => r.error).length}`);
  console.log(`profiles with a checkable local-top       : ${checkable.length}`);
  console.log(`RAW  — model itself missed the top pick   : ${rawMissing.length} (${checkable.length > 0 ? ((rawMissing.length / checkable.length) * 100).toFixed(0) : 0}%)`);
  console.log(`      — of those, the real patch fixed it : ${rawMissingFixedByNet.length} / ${rawMissing.length}`);
  console.log(`      — patch changed SOME pick, any case : ${anyPatchActivity} (not necessarily the tracked one — see script header)`);
  console.log(`FINAL — still missing after the real patch: ${stillMissingAfterFinal.length} (${checkable.length > 0 ? ((stillMissingAfterFinal.length / checkable.length) * 100).toFixed(0) : 0}%)  <- the true user-facing accuracy number`);
  if (stillMissingAfterFinal.length > 0) {
    console.log('\nprofiles where a real user would still not see the deterministic top pick:');
    for (const r of stillMissingAfterFinal) {
      console.log(`  ${r.organ} | ${r.country} | ${r.biomarkers} -> local top: ${r.localTop}`);
    }
  }

  console.log('\n' + '-'.repeat(100));
  console.log('TOKEN USAGE / COST');
  console.log('-'.repeat(100));
  console.log(`calls with usage data   : ${usageRows.length} / ${rows.length}`);
  console.log(`total prompt tokens     : ${totalPromptTokens.toLocaleString()}`);
  console.log(`total output tokens     : ${totalOutputTokens.toLocaleString()}`);
  console.log(
    totalCost !== null
      ? `estimated total cost    : $${totalCost.toFixed(4)}  (from the pricing you set — NOT authoritative; check Cloud Billing for the real number)`
      : 'estimated total cost    : unknown — set GEMINI_INPUT_COST_PER_1K / GEMINI_OUTPUT_COST_PER_1K for an estimate, or check Cloud Billing directly',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
