/**
 * Does the model's sampling temperature change what a user would see?
 *
 * For each hand-verified real trial (scripts/realWorldCases.ts) plus Profile
 * #2 exactly as the live site extracts it, the candidate pool is retrieved
 * once and the same production request (buildMatchRequestBody + the
 * server's buildPrompt) is sent to real Vertex AI several times at each
 * temperature. Only the temperature varies. Each answer then goes through
 * the real safety net and safety gates, in runPipeline's order, so "kept"
 * means what a user would actually see.
 *
 * Per temperature it reports: how often the verified trial is kept, how
 * often it is #1 of what's kept, how many distinct result lists came back
 * (consistency), and how often the model's answer couldn't be parsed or
 * the call failed (Google warns Gemini 3 below temperature 1.0 can loop or
 * degrade; a failed answer drops a real user to the non-AI ranker).
 *
 * Limitation: no NCI results (that registry needs the server's secret key),
 * so pools are ClinicalTrials.gov only. For Profile #2 this was checked on
 * 2026-10-03 and didn't change the ranking.
 *
 * *** THIS COSTS REAL MONEY AND IS NOT BOUNDED BY MAX_DAILY_MODEL_CALLS. ***
 * Calls = cases x temperatures x runs, printed before anything is sent.
 *
 * Usage:
 *   npx tsx scripts/compareTemperature.ts --temps 0,0.2,1 --runs 3
 *   npx tsx scripts/compareTemperature.ts --models gemini-3.7-flash,gemini-3.8-flash --temps 0 --runs 3
 *
 * --models compares model versions the same way (default: the configured
 * model). Calls = cases x models x temperatures x runs.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleAuth } from 'google-auth-library';
import { applySafetyGates } from '../src/lib/gates';
import { assembleCandidatePool, createLiveTransport } from '../src/lib/retrieval';
import { ensureTopBiomarkerMatchIncluded } from '../src/lib/matching/biomarkerSafetyNet';
import { buildMatchRequestBody } from '../src/lib/matching/proxyProvider';
import type { PatientProfile } from '../src/types';
import { SYSTEM_INSTRUCTION, buildPrompt, parseMatchResponse } from '../functions/src/prompt';
import { GEMINI_MODEL } from '../functions/src/config';
import { CASES } from './realWorldCases';

const ROOT = join(import.meta.dirname, '..');

function envValue(name: string): string | undefined {
  const raw = readFileSync(join(ROOT, 'functions/.env'), 'utf8');
  const line = raw.split('\n').find((l) => l.trim().startsWith(`${name}=`));
  return line?.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '') || undefined;
}

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

// Profile #2 exactly as the live site extracts Connor's text, "Colon cancer,
// Stage III, MSI-High, untreated, UK" with City: London. Differs from the
// realWorldCases version (cancer type, biomarker spelling, no age or sex).
const PROFILE_2_LIVE: PatientProfile = {
  relationship: 'self', age: null, biologicalSex: 'unspecified',
  cancerType: 'Colorectal Cancer', cancerStage: 'Stage III', biomarkers: ['MSI-H'],
  country: 'United Kingdom', countryCode: 'GB', locationText: 'London',
  priorTherapyLines: null, priorTreatments: '', travelWillingness: 'willing_with_grant', language: 'en',
};

const cases = [
  { label: 'Profile #2 as extracted live', targetNctId: 'NCT05855200', profile: PROFILE_2_LIVE },
  ...CASES.map((c) => ({ label: c.label, targetNctId: c.targetNctId, profile: c.profile })),
];

interface Outcome {
  error: string | null;
  kept: string[]; // NCT ids a user would see, in order
  contraindicatedDrops: number;
  promptTokens: number;
  outputTokens: number;
}

async function callModel(
  auth: GoogleAuth,
  prompt: string,
  temperature: number,
  model: string,
): Promise<{ text: string; promptTokens: number; outputTokens: number }> {
  const project = envValue('GOOGLE_CLOUD_PROJECT') ?? 'trialgrant-navigator';
  const location = envValue('VERTEX_LOCATION') ?? 'global';
  const host = location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  const client = await auth.getClient();
  const response = await client.request<{
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  }>({
    url: `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:generateContent`,
    method: 'POST',
    data: {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature },
    },
  });
  return {
    text: response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
    promptTokens: response.data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.data.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

async function main(): Promise<void> {
  const temps = (flag('--temps') ?? '0,0.2,1').split(',').map(Number);
  const runs = Math.max(1, Number(flag('--runs') ?? 3));
  const models = (flag('--models') ?? envValue('GEMINI_MODEL') ?? GEMINI_MODEL).split(',');
  const only = flag('--cases'); // optional: comma-separated case indexes, 0-based
  const selected = only
    ? only.split(',').map(Number).flatMap((i) => (cases[i] ? [cases[i]] : []))
    : cases;

  const total = selected.length * models.length * temps.length * runs;
  console.log(`Model calls: ${selected.length} cases x ${models.length} models x ${temps.length} temperatures x ${runs} runs = ${total}`);
  console.log('Real Vertex AI, direct, outside MAX_DAILY_MODEL_CALLS.\n');

  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
  let promptTokens = 0;
  let outputTokens = 0;

  for (const c of selected) {
    const pool = await assembleCandidatePool(c.profile, { transport: createLiveTransport(), supplementalTrials: [] });
    const body = buildMatchRequestBody(c.profile, pool.candidates, 'en');
    const prompt = buildPrompt(body as never);
    console.log(`== ${c.label} (target ${c.targetNctId}, pool ${pool.candidates.length})`);

    for (const model of models) for (const temperature of temps) {
      const outcomes: Outcome[] = [];
      for (let r = 0; r < runs; r++) {
        try {
          const res = await callModel(auth, prompt, temperature, model);
          promptTokens += res.promptTokens;
          outputTokens += res.outputTokens;
          const parsed = parseMatchResponse(res.text);
          const patched = ensureTopBiomarkerMatchIncluded(parsed.matchedTrials, pool.candidates, c.profile);
          const report = applySafetyGates(patched, pool.candidates, c.profile);
          outcomes.push({
            error: null,
            kept: report.kept.map((k) => k.trial.nctId ?? k.candidate.nctId ?? ''),
            contraindicatedDrops: report.dropped.filter((d) => d.reason === 'contraindicated').length,
            promptTokens: res.promptTokens,
            outputTokens: res.outputTokens,
          });
        } catch (error) {
          outcomes.push({
            error: error instanceof Error ? error.message.slice(0, 100) : String(error),
            kept: [], contraindicatedDrops: 0, promptTokens: 0, outputTokens: 0,
          });
        }
      }
      const ok = outcomes.filter((o) => !o.error);
      const kept = ok.filter((o) => o.kept.includes(c.targetNctId)).length;
      const first = ok.filter((o) => o.kept[0] === c.targetNctId).length;
      const distinct = new Set(ok.map((o) => o.kept.join(','))).size;
      const drops = ok.reduce((s, o) => s + o.contraindicatedDrops, 0);
      console.log(
        `  ${model} temp ${String(temperature).padEnd(4)} kept ${kept}/${runs}  #1 ${first}/${runs}  distinct lists ${distinct}  failed ${outcomes.length - ok.length}  wording-drops ${drops}`,
      );
      for (const o of outcomes) console.log(`      ${o.error ? `FAILED: ${o.error}` : o.kept.join(' ') || '(nothing kept)'}`);
    }
    console.log('');
  }

  console.log(`Tokens: ${promptTokens.toLocaleString()} in, ${outputTokens.toLocaleString()} out, over ${total} calls.`);
  console.log('Check Cloud Billing (Vertex AI SKU) for the real cost.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
