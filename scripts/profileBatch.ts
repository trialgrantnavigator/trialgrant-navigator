/**
 * Synthetic-profile batch, deterministic layer only (retrieval + grants +
 * safety gates). No AI call — the local ranker stands in for the match
 * provider, same as runPipeline() does when the model is unavailable.
 *
 * Point: the 10-profile manual round found 10 real bugs. 8 of those 10 were
 * in extraction, retrieval, or the safety gates themselves — the one layer
 * this script CAN exercise at scale without App Check or a real AI credential.
 * Only 2 (Profile #2's AI-selection gap, Profile #6's retrieval-depth cap)
 * needed the real AI path. This batch is an attempt to find more of the
 * first kind, at ~3x the sample size, by actually hitting the live
 * registries for every recognized organ rather than the original 10 picks.
 *
 * Usage: npm run verify:batch
 *
 * Kept (not a one-off): a cheap way to re-check the deterministic layer at
 * ~50+ profiles across live registries whenever CANONICAL_ORGAN_LABEL,
 * registryCondition(), or the gates change, rather than trusting the
 * original 10-profile round forever. Does not touch the AI ranking layer
 * (the local ranker stands in as the match provider) — see progress.md for
 * why that part still needs either a manual run against the real app or
 * the direct-Vertex path scripts/verifyPipeline.ts already uses.
 */

import { applySafetyGates, filterGrants } from '../src/lib/gates';
import { assembleCandidatePool, createLiveTransport } from '../src/lib/retrieval';
import { createLocalRanker } from '../src/lib/matching/localRanker';
import { ensureTopBiomarkerMatchIncluded } from '../src/lib/matching/biomarkerSafetyNet';
import { SEED_GRANTS } from '../src/data/seedGrants';
import { buildSyntheticProfiles } from './syntheticProfiles';
import type { PatientProfile } from '../src/types';

interface RunResult {
  organ: string;
  stage: string;
  country: string;
  biomarkers: string;
  poolSize: number;
  kept: number;
  dropped: number;
  organLockApplied: boolean;
  dropReasons: string[];
  ms: number;
  error: string | null;
}

async function runOne(profile: PatientProfile): Promise<RunResult> {
  const started = Date.now();
  try {
    const transport = createLiveTransport();
    const pool = await assembleCandidatePool(profile, { transport, supplementalTrials: [] });
    const hasLocalSite = pool.candidates.some((c) => c.sites.some((s) => s.isLocalRecruiting));
    filterGrants(SEED_GRANTS, profile, { hasLocalSite }); // exercised for parity with the real pipeline; not reported per-row

    const ranker = createLocalRanker();
    const selected = await ranker.match(profile, pool.candidates, profile.language);
    const matched = ensureTopBiomarkerMatchIncluded(selected, pool.candidates, profile);
    const report = applySafetyGates(matched, pool.candidates, profile);

    return {
      organ: profile.cancerType,
      stage: profile.cancerStage,
      country: profile.country,
      biomarkers: profile.biomarkers.join(', ') || '(none)',
      poolSize: pool.candidates.length,
      kept: report.kept.length,
      dropped: report.dropped.length,
      organLockApplied: report.organLockApplied,
      dropReasons: [...new Set(report.dropped.map((d) => d.reason))],
      ms: Date.now() - started,
      error: null,
    };
  } catch (error) {
    return {
      organ: profile.cancerType,
      stage: profile.cancerStage,
      country: profile.country,
      biomarkers: profile.biomarkers.join(', ') || '(none)',
      poolSize: 0,
      kept: 0,
      dropped: 0,
      organLockApplied: false,
      dropReasons: [],
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  const profiles = buildSyntheticProfiles();
  console.log(`Running ${profiles.length} synthetic profiles against live ClinicalTrials.gov...\n`);

  const results: RunResult[] = [];
  for (const [i, profile] of profiles.entries()) {
    const r = await runOne(profile);
    results.push(r);
    const flag = r.error
      ? 'ERROR'
      : r.poolSize === 0
        ? 'EMPTY_POOL'
        : r.kept === 0
          ? 'ALL_DROPPED'
          : !r.organLockApplied
            ? 'NO_ORGAN_LOCK'
            : 'ok';
    console.log(
      `[${String(i + 1).padStart(3, ' ')}/${profiles.length}] ${flag.padEnd(13)} ${r.organ.padEnd(36)} ${r.stage.padEnd(22)} ${r.country.padEnd(16)} pool=${r.poolSize} kept=${r.kept} dropped=${r.dropped} (${r.ms}ms)`,
    );
    if (r.error) console.log(`      -> ${r.error.slice(0, 160)}`);
    await sleep(350); // be polite to the live public API across ~50+ sequential profiles
  }

  console.log('\n' + '='.repeat(100));
  console.log('SUMMARY');
  console.log('='.repeat(100));
  console.log(`total profiles     : ${results.length}`);
  console.log(`errors             : ${results.filter((r) => r.error).length}`);
  console.log(`empty pool         : ${results.filter((r) => !r.error && r.poolSize === 0).length}`);
  console.log(`all dropped        : ${results.filter((r) => !r.error && r.poolSize > 0 && r.kept === 0).length}`);
  console.log(`organ lock skipped : ${results.filter((r) => !r.error && r.poolSize > 0 && !r.organLockApplied).length}`);
  console.log(`avg pool size      : ${(results.reduce((s, r) => s + r.poolSize, 0) / results.length).toFixed(1)}`);
  console.log(`avg kept           : ${(results.reduce((s, r) => s + r.kept, 0) / results.length).toFixed(1)}`);

  const dropReasonCounts = new Map<string, number>();
  for (const r of results) {
    for (const reason of r.dropReasons) {
      dropReasonCounts.set(reason, (dropReasonCounts.get(reason) ?? 0) + 1);
    }
  }
  console.log('\ndrop reasons seen across the batch:');
  for (const [reason, count] of [...dropReasonCounts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(count).padStart(3)}  ${reason}`);
  }

  console.log('\nprofiles worth a manual look (empty pool, all dropped, error, or no organ lock):');
  for (const r of results) {
    if (r.error || r.poolSize === 0 || r.kept === 0 || !r.organLockApplied) {
      console.log(`  ${r.organ} | ${r.stage} | ${r.country} | ${r.biomarkers} -> pool=${r.poolSize} kept=${r.kept} error=${r.error ?? 'none'}`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
