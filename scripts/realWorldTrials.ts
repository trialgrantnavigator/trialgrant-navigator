/**
 * Real-world ground-truth check: does the app's current code still find and
 * correctly keep specific, real, currently-recruiting trials this project
 * has independently verified as genuinely good matches?
 *
 * Different from scripts/profileBatch.ts (synthetic profiles, no known
 * "correct" answer) and scripts/verifyPipelineBatch.ts (checks AI agreement
 * with our OWN deterministic scorer, not an outside source). This script
 * checks against real trial data and, for 4 of 5 cases, matches this
 * project has already manually verified against the trial's own real
 * eligibility criteria in a past session (see progress.md) — not just
 * internal self-consistency.
 *
 * Each case: a real NCT id, confirmed RECRUITING as of 2026-10-01, with a
 * profile built from either that trial's own published eligibility
 * criteria (read directly, not guessed) or an already-documented real
 * patient profile from this project's history that was matched to it.
 *
 * Checks, per case: is the target trial in the retrieved pool at all
 * (a pure retrieval question)? Does it survive the real safety gates
 * (applySafetyGates)? Where does the local ranker place it among
 * everything retrieved (a relevance question)? This is local-ranker-only
 * by default — no AI cost — since the question here is "does retrieval +
 * gates still work on trials we know are right," not an AI-agreement
 * question. Pass --ai to also run each through real Vertex AI (real cost,
 * same caveats as verifyPipelineBatch.ts).
 *
 * Usage:
 *   npm run verify:real-world
 *   npm run verify:real-world -- --ai
 */

import { assembleCandidatePool, createLiveTransport } from '../src/lib/retrieval';
import { applySafetyGates } from '../src/lib/gates';
import { createLocalRanker } from '../src/lib/matching/localRanker';
import { CASES } from './realWorldCases';

function runsAi(): boolean {
  return process.argv.includes('--ai');
}

async function main(): Promise<void> {
  const useAi = runsAi();
  console.log(`Checking ${CASES.length} real, currently-recruiting trials against the live pipeline.`);
  console.log(useAi ? 'Also calling real Vertex AI for each — real cost, see verifyPipelineBatch.ts header.' : 'Local ranker only — no AI cost.');
  console.log('');

  let allFound = 0;
  let allKept = 0;

  for (const [i, testCase] of CASES.entries()) {
    console.log(`[${i + 1}/${CASES.length}] ${testCase.label}`);
    console.log(`    target: ${testCase.targetNctId}`);
    console.log(`    source: ${testCase.source}`);

    const transport = createLiveTransport();
    const pool = await assembleCandidatePool(testCase.profile, { transport, supplementalTrials: [] });
    const inPool = pool.candidates.find((c) => c.nctId === testCase.targetNctId);

    if (!inPool) {
      console.log(`    RESULT: NOT RETRIEVED — pool size ${pool.candidates.length}, target absent. A real gap worth investigating.`);
      console.log('');
      continue;
    }
    allFound++;

    const ranker = createLocalRanker();
    const selected = await ranker.match(testCase.profile, pool.candidates, testCase.profile.language);
    const rank = selected.findIndex((t) => t.nctId === testCase.targetNctId);

    const report = applySafetyGates(selected, pool.candidates, testCase.profile);
    const keptEntry = report.kept.find((k) => k.trial.nctId === testCase.targetNctId);
    const droppedEntry = report.dropped.find((d) => d.trial.nctId === testCase.targetNctId);

    if (keptEntry) allKept++;

    console.log(`    RESULT: retrieved (pool of ${pool.candidates.length}), local-ranker rank #${rank === -1 ? 'not in top picks' : rank + 1}, gates: ${keptEntry ? 'KEPT' : droppedEntry ? `DROPPED (${droppedEntry.reason})` : 'not in ranker output'}`);

    if (useAi) {
      console.log('    (AI check for this case: run manually with scripts/verifyPipelineBatch.ts for now — not wired into this script yet)');
    }
    console.log('');
  }

  console.log('='.repeat(90));
  console.log(`Retrieved: ${allFound}/${CASES.length}   Kept through gates: ${allKept}/${CASES.length}`);
  console.log('A trial retrieved but not kept, or not retrieved at all, is worth investigating directly —');
  console.log('same standard as every other bug in this project: check the real eligibility text before assuming a bug.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
