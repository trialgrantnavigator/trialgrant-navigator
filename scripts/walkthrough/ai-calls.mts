// PAID: real Vertex calls for the walkthrough, through the same code the live
// /api/match and /api/draft run. Ask Connor first and say how many.
//
//   npx tsx scripts/walkthrough/ai-calls.mts match       ~21k tokens
//   npx tsx scripts/walkthrough/ai-calls.mts clinician   ~1.6k tokens (doctor note)
//   npx tsx scripts/walkthrough/ai-calls.mts grant       ~1.3k tokens (program inquiry)
//
// Each reads the request record.mjs saved in work/ (run it once first; it
// stops at the missing answer) and writes data/<name>-response.json. It
// refuses to replace a saved answer: delete the file first if a new one is
// really wanted. Uses Connor's Google Cloud login (gcloud auth
// application-default login).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const kind = process.argv[2];
if (!['match', 'clinician', 'grant'].includes(kind ?? '')) {
  console.error('usage: ai-calls.mts match | clinician | grant');
  process.exit(1);
}
const out = path.join(HERE, 'data', kind === 'match' ? 'match-response.json' : `draft-${kind}-response.json`);
if (existsSync(out)) {
  console.log(`${path.relative(ROOT, out)} already exists; not calling. Delete it to make a new one.`);
  process.exit(0);
}
const bodyFile = path.join(HERE, 'work', kind === 'match' ? 'match-body.json' : `draft-${kind}-body.json`);
const body = JSON.parse(readFileSync(bodyFile, 'utf8'));

for (const line of readFileSync(path.join(ROOT, 'functions/.env'), 'utf8').split('\n')) {
  const m = line.match(/^(GEMINI_MODEL|VERTEX_LOCATION)=(.*)$/);
  if (m?.[1] && m[2] !== undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
process.env.GOOGLE_CLOUD_PROJECT ??= 'trialgrant-navigator';
const { generateMatch } = await import(path.join(ROOT, 'functions/src/vertex.ts'));

let result: unknown;
let usage: unknown;
if (kind === 'match') {
  const P = await import(path.join(ROOT, 'functions/src/prompt.ts'));
  const g = await generateMatch(P.SYSTEM_INSTRUCTION, P.buildPrompt(body));
  result = P.parseMatchResponse(g.text);
  usage = g.usage;
} else {
  const D = await import(path.join(ROOT, 'functions/src/draftPrompt.ts'));
  // Same field mapping as handleDraft in functions/src/index.ts.
  const context = {
    kind: body.kind, language: body.language === 'es' ? 'es' : 'en',
    cancerType: String(body.cancerType ?? ''), cancerStage: String(body.cancerStage ?? ''),
    biomarkers: Array.isArray(body.biomarkers) ? body.biomarkers.map(String).slice(0, 12) : [],
    priorTherapyLines: typeof body.priorTherapyLines === 'number' ? body.priorTherapyLines : null,
    trialTitle: body.trialTitle ? String(body.trialTitle) : undefined,
    trialId: body.trialId ? String(body.trialId) : undefined,
    trialUrl: body.trialUrl ? String(body.trialUrl) : undefined,
    trialSite: body.trialSite ? String(body.trialSite) : undefined,
    exclusionQuestions: Array.isArray(body.exclusionQuestions) ? body.exclusionQuestions.map(String).slice(0, 25) : undefined,
    programName: body.programName ? String(body.programName) : undefined,
    organization: body.organization ? String(body.organization) : undefined,
  };
  const g = await generateMatch(D.DRAFT_SYSTEM_INSTRUCTION, D.buildDraftPrompt(context));
  result = D.parseDraftResponse(g.text);
  usage = g.usage;
}
writeFileSync(out, JSON.stringify(result, null, 2));
console.log('saved', path.relative(ROOT, out), 'usage', JSON.stringify(usage));
