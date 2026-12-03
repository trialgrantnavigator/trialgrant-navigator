/**
 * End-to-end pipeline verification against the real upstreams.
 *
 * Runs a synthetic patient profile through live ClinicalTrials.gov retrieval, a
 * real Vertex AI Gemini call, and the deterministic safety gates, then prints
 * what survived and what was dropped and why.
 *
 * It also runs two adversarial scenarios against the same real response, to show
 * what happens when the model returns something the gates reject.
 *
 * Usage: npm run verify
 *
 * Vertex uses Application Default Credentials — there is no API key.
 * Run `gcloud auth application-default login` first.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEED_TRIALS } from '../src/data/seedTrials';
import { applySafetyGates, filterGrants } from '../src/lib/gates';
import { assembleCandidatePool, createLiveTransport, primarySite } from '../src/lib/retrieval';
import { SEED_GRANTS } from '../src/data/seedGrants';
import type { LlmMatchedTrial, PatientProfile, TrialCandidate } from '../src/types';
import { GoogleAuth } from 'google-auth-library';
import { SYSTEM_INSTRUCTION, buildPrompt, parseMatchResponse } from '../functions/src/prompt';
import { MATCH_TEMPERATURE } from '../functions/src/config';
import { buildMatchRequestBody } from '../src/lib/matching/proxyProvider';

const ROOT = join(import.meta.dirname, '..');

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

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D', 'TP53 R273H', 'MSS', 'TMB-Low'],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Boston, MA 02115',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function heading(text: string): void {
  console.log(`\n${'='.repeat(74)}\n${text}\n${'='.repeat(74)}`);
}

function reportGates(label: string, matched: LlmMatchedTrial[], pool: TrialCandidate[]): void {
  const report = applySafetyGates(matched, pool, PATIENT);
  console.log(`\n--- ${label} ---`);
  console.log(`model returned : ${matched.length}`);
  console.log(`kept           : ${report.kept.length}`);
  console.log(`dropped        : ${report.dropped.length}`);
  console.log(`organ lock ran : ${report.organLockApplied}`);
  for (const item of report.kept) {
    console.log(`  KEPT  ${item.trial.candidateId}  [${item.organVerdict}]  ${item.trial.title.slice(0, 58)}`);
  }
  for (const item of report.dropped) {
    console.log(`  DROP  ${item.trial.candidateId}  [${item.reason}]`);
    console.log(`        ${item.detail}`);
  }
}

async function main(): Promise<void> {
  const env = loadFunctionsEnv();
  const model = env.GEMINI_MODEL ?? 'gemini-3.8-flash';
  const project = env.GOOGLE_CLOUD_PROJECT ?? 'trialgrant-navigator';
  const location = env.VERTEX_LOCATION ?? 'global';

  heading('STEP 1 — Live retrieval from ClinicalTrials.gov (no key required)');
  const transport = createLiveTransport();
  const pool = await assembleCandidatePool(PATIENT, {
    transport,
    supplementalTrials: SEED_TRIALS,
  });
  console.log('tier counts    :', JSON.stringify(pool.tierCounts));
  console.log('pool size      :', pool.candidates.length);
  console.log('local sites    :', pool.candidates.filter((c) => c.sites.some((s) => s.isLocalRecruiting)).length);
  console.log('\nfirst five candidates:');
  for (const candidate of pool.candidates.slice(0, 5)) {
    console.log(`  ${candidate.candidateId}  ${candidate.title.slice(0, 60)}`);
    console.log(`     conditions: ${candidate.conditions.slice(0, 3).join(' | ')}`);
  }

  heading('STEP 2 — Deterministic grant filter (runs BEFORE the model)');
  const hasLocalSite = pool.candidates.some((c) => c.sites.some((s) => s.isLocalRecruiting));
  const eligibleGrants = filterGrants(SEED_GRANTS, PATIENT, { hasLocalSite });
  for (const item of eligibleGrants) {
    console.log(`  ${item.grant.grantId}  [${item.distanceCheck}]  ${item.grant.organization}`);
  }

  heading('STEP 3 — Real Vertex AI Gemini call');
  // The exact request the live site sends (eligibleGrants is always empty
  // there: grants are filtered deterministically, never ranked by the model).
  const prompt = buildPrompt(buildMatchRequestBody(PATIENT, pool.candidates, 'en') as never);
  console.log(`model          : ${model}`);
  console.log(`prompt chars   : ${prompt.length}`);

  console.log(`project        : ${project}`);
  console.log(`location       : ${location}`);
  console.log('auth           : Application Default Credentials (no API key)');

  let parsed = { patientSummary: '', matchedTrials: [] as LlmMatchedTrial[], grantOrder: [] as string[] };
  let usedStandIn = false;

  const started = Date.now();
  try {
    const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
    const client = await auth.getClient();
    const host =
      location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
    const response = await client.request<{
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: Record<string, number>;
    }>({
      url: `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:generateContent`,
      method: 'POST',
      data: {
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: MATCH_TEMPERATURE },
      },
    });

    console.log(`HTTP           : ${response.status}`);
    console.log(`latency        : ${Date.now() - started} ms`);
    console.log('token usage    :', JSON.stringify(response.data.usageMetadata ?? {}));
    parsed = parseMatchResponse(response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  } catch (error) {
    console.log(`latency        : ${Date.now() - started} ms`);
    console.log(`error          : ${error instanceof Error ? error.message.slice(0, 200) : error}`);
    console.log('\n*** VERTEX CALL DID NOT SUCCEED ***');
    console.log('If this is a credentials error, run: gcloud auth application-default login');
    console.log('Continuing with a STAND-IN response so the gates can still be demonstrated.');
    console.log('The stand-in is NOT model output. It is assembled from real pool candidates');
    console.log('so the registry gate is still exercised against real identifiers.');
    usedStandIn = true;

    parsed = {
      patientSummary: '[STAND-IN] Stage IV pancreatic ductal adenocarcinoma with KRAS G12D.',
      matchedTrials: pool.candidates.slice(0, 3).map((candidate) => ({
        candidateId: candidate.candidateId,
        nctId: candidate.nctId,
        title: candidate.title,
        phase: candidate.phase,
        rating: 'STRONG CANDIDATE (BIOMARKER TARGETED)',
        rationale: '[STAND-IN] Targets the KRAS G12D driver mutation in advanced disease.',
        hospital: primarySite(candidate)?.facility ?? '',
        studyUrl: candidate.studyUrl,
      })),
      grantOrder: eligibleGrants.map((item) => item.grant.grantId),
    };
  }

  console.log(`\nsource         : ${usedStandIn ? 'STAND-IN (not a model response)' : 'REAL Gemini response'}`);
  console.log(`patient summary: ${parsed.patientSummary.slice(0, 200)}`);
  console.log(`trials returned: ${parsed.matchedTrials.length}`);
  console.log(`grant order    : ${parsed.grantOrder.join(', ') || '(none)'}`);

  heading(
    usedStandIn
      ? 'STEP 4 — Safety gates on the STAND-IN response (Gemini call failed)'
      : 'STEP 4 — Safety gates on the REAL model response',
  );
  reportGates('as returned', parsed.matchedTrials, pool.candidates);

  const sample = parsed.matchedTrials[0];
  if (sample) {
    console.log('\nsample card content the UI would render:');
    console.log(`  title    : ${sample.title}`);
    console.log(`  phase    : ${sample.phase}`);
    console.log(`  rating   : ${sample.rating}`);
    console.log(`  hospital : ${sample.hospital}`);
    console.log(`  rationale: ${sample.rationale}`);
  }

  heading('STEP 5 — Adversarial: what the gates do when the model misbehaves');

  reportGates(
    'A. hallucinated NCT id (registry gate)',
    [
      {
        candidateId: 'NCT04999999',
        nctId: 'NCT04999999',
        title: 'A Promising Study That Does Not Exist',
        phase: 'Phase 2',
        rating: 'STRONG CANDIDATE (BIOMARKER TARGETED)',
        rationale: 'Directly targets KRAS G12D in metastatic pancreatic cancer.',
        hospital: 'Massachusetts General Hospital',
        studyUrl: 'https://clinicaltrials.gov/study/NCT04999999',
      },
    ],
    pool.candidates,
  );

  const lungTrial: TrialCandidate = {
    candidateId: 'NCT-ADV-LUNG',
    nctId: 'NCT-ADV-LUNG',
    localTrialId: null,
    source: 'clinicaltrials_gov',
    tiers: ['tierA_national'],
    title: 'A Study of a KRAS Inhibitor in Non-Small Cell Lung Cancer',
    phase: 'Phase 2',
    studyType: 'INTERVENTIONAL',
    primaryPurpose: 'TREATMENT',
    eligibilityCriteria: '',
    minAgeYears: 18,
    maxAgeYears: null,
    eligibleSex: 'ALL',
    conditions: ['Non-Small Cell Lung Cancer', 'Carcinoma, Non-Small-Cell Lung'],
    biomarkers: ['KRAS G12D'],
    recruitingStatus: 'recruiting',
    briefSummary: 'Evaluates a KRAS inhibitor in advanced NSCLC.',
    sites: [],
    studyUrl: '',
    lastSyncedUtc: null,
    synthetic: true,
  };

  reportGates(
    'B. organ mismatch, persuasive English rationale (organ lock)',
    [
      {
        candidateId: 'NCT-ADV-LUNG',
        nctId: 'NCT-ADV-LUNG',
        title: lungTrial.title,
        phase: 'Phase 2',
        rating: 'STRONG CANDIDATE (BIOMARKER TARGETED)',
        rationale:
          'This trial is an outstanding fit — the KRAS G12D mutation matches the patient exactly and the mechanism is identical across tumor types.',
        hospital: 'Harborview Cancer Institute',
        studyUrl: '',
      },
    ],
    [...pool.candidates, lungTrial],
  );

  reportGates(
    'C. same mismatch, Spanish rationale (§6 rec 2)',
    [
      {
        candidateId: 'NCT-ADV-LUNG',
        nctId: 'NCT-ADV-LUNG',
        title: lungTrial.title,
        phase: 'Fase 2',
        rating: 'CANDIDATO FUERTE (BIOMARCADOR DIRIGIDO)',
        rationale:
          'Este ensayo es una excelente opcion: la mutacion KRAS G12D coincide exactamente con la paciente.',
        hospital: 'Harborview Cancer Institute',
        studyUrl: '',
      },
    ],
    [...pool.candidates, lungTrial],
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
