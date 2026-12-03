/**
 * Loads the fabricated seed records into Firestore.
 *
 * Targets the local emulator unless `--live` is passed. The flag is required
 * rather than inferred because this script writes *fabricated clinical data*,
 * and the cost of accidentally pointing it at a populated project is high.
 *
 * Usage:
 *   npm run seed -- --dry-run     validate the payload, write nothing
 *   npm run seed                  write to the local Firestore emulator
 *   npm run seed -- --live        write to the real project (asks first)
 */

import { createInterface } from 'node:readline/promises';
import { cert, initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { SEED_GRANTS } from '../src/data/seedGrants';
import { REAL_GRANTS } from '../src/data/realGrants';
import { SEED_TRIALS } from '../src/data/seedTrials';

const PROJECT_ID = 'trialgrant-navigator';
const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';

const args = new Set(process.argv.slice(2));
const isLive = args.has('--live');
const isDryRun = args.has('--dry-run');
/**
 * Real grants are the default. Fabricated grants now exist only as test
 * fixtures and must be opted into — seeding them to a live project would put
 * invented charities in front of patients, which is the whole failure this
 * flag exists to make deliberate rather than accidental.
 */
const useSyntheticGrants = args.has('--synthetic-grants');
/**
 * Synthetic *trials* now require the same explicit opt-in that fabricated
 * grants do. They previously wrote unconditionally, so a routine `npm run seed`
 * would have restored 26 invented international trials to the live project —
 * records that were deleted precisely because they rendered almost identically
 * to real ones, with no synthetic warning on the trial card.
 *
 * There is no real supplemental trial source today: the app retrieves live from
 * ClinicalTrials.gov, which registers trials worldwide. Until a real registry
 * integration exists, seeding trials is a test-fixture operation only.
 */
const useSyntheticTrials = args.has('--synthetic-trials');
const trials = useSyntheticTrials ? SEED_TRIALS : [];
const grants = useSyntheticGrants ? SEED_GRANTS : REAL_GRANTS;

function assertSeedIntegrity(): void {
  const badTrials = trials.filter((trial) => trial.synthetic !== true);
  if (badTrials.length > 0) {
    throw new Error(`Refusing to seed: ${badTrials.length} trial(s) are not marked synthetic.`);
  }

  if (useSyntheticGrants) {
    const bad = SEED_GRANTS.filter((grant) => grant.synthetic !== true);
    if (bad.length > 0) throw new Error(`Refusing to seed: ${bad.length} grant(s) not marked synthetic.`);
    return;
  }

  // Real records must be traceable. A record without a source cannot be
  // re-checked when a programme closes, and three of seventeen had closed or
  // changed by the first sweep.
  const untraceable = REAL_GRANTS.filter((grant) => !grant.source_url || grant.synthetic === true);
  if (untraceable.length > 0) {
    throw new Error(
      `Refusing to seed: ${untraceable.length} real grant(s) lack a source_url or are marked synthetic.`,
    );
  }
}

async function confirmLiveWrite(): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('');
    // The wording follows the payload. Announcing "fabricated" while writing
    // real grant records would train the reader to ignore this prompt, which is
    // the one place a mistake is still cheap to catch.
    console.log(
      useSyntheticGrants
        ? '  ⚠  About to write FABRICATED grant data to the LIVE project.'
        : '  ⚠  About to write REAL grant records to the LIVE project.',
    );
    console.log(useSyntheticTrials
      ? '     Trials: FABRICATED test records.'
      : '     Trials: none will be written.');
    console.log(`     Project:     ${PROJECT_ID}`);
    console.log(`     Collections: supplemental_trials (${trials.length}), grants (${grants.length})`);
    console.log('     Existing documents with the same ids will be overwritten.');
    console.log('');
    const answer = await rl.question(`  Type "${PROJECT_ID}" to proceed: `);
    return answer.trim() === PROJECT_ID;
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  assertSeedIntegrity();

  const kind = useSyntheticGrants ? 'FABRICATED' : 'real';
  console.log(`Seed payload: ${trials.length} synthetic trials, ${grants.length} ${kind} grants.`);
  if (!useSyntheticTrials) {
    console.log('No trials will be written. Pass --synthetic-trials to seed fabricated test trials.');
  }
  if (!useSyntheticGrants) {
    const byStatus = grants.reduce<Record<string, number>>((acc, g) => {
      const k = g.verification_status ?? 'unknown';
      return { ...acc, [k]: (acc[k] ?? 0) + 1 };
    }, {});
    console.log('Grant verification status:', JSON.stringify(byStatus));
  }

  if (isDryRun) {
    console.log('Dry run: payload validated, nothing written.');
    return;
  }

  if (isLive) {
    if (!(await confirmLiveWrite())) {
      console.log('Aborted. Nothing written.');
      process.exitCode = 1;
      return;
    }
  } else {
    process.env.FIRESTORE_EMULATOR_HOST = EMULATOR_HOST;
    console.log(`Targeting Firestore emulator at ${EMULATOR_HOST}.`);
  }

  const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  initializeApp({
    projectId: PROJECT_ID,
    credential: isLive
      ? credentialPath
        ? cert(credentialPath)
        : applicationDefault()
      : undefined,
  });

  const db = getFirestore();
  const batch = db.batch();

  for (const trial of trials) {
    batch.set(db.collection('supplemental_trials').doc(trial.id), trial);
  }
  for (const grant of grants) {
    batch.set(db.collection('grants').doc(grant.id), grant);
  }

  await batch.commit();
  console.log(`Wrote ${trials.length + grants.length} documents.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
