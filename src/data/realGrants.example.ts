/**
 * Template for `src/data/realGrants.ts`, which is gitignored — see the
 * comment in .gitignore. That file holds this project's own curated,
 * hand-verified grant research (real organizations, real contact info); this
 * one is what a fresh clone or fork has instead, so `npm run seed` still
 * works without that data.
 *
 * Re-exports the existing synthetic seed set rather than inventing a second
 * one — `seedGrants.ts` was already built for exactly this purpose (see its
 * own header, and the `--synthetic-grants` flag in scripts/seedFirestore.ts).
 *
 * To run locally with the real data instead: copy this file to
 * `realGrants.ts` (or ask for the current one, if you're a maintainer) and
 * `npm run seed` without the `--synthetic-grants` flag.
 *
 * Real records also carry an `es` block with the card's text in Spanish (see
 * GrantDoc). It's optional, so these records have none and cards show their
 * English on the Spanish site.
 */

export { SEED_GRANTS as REAL_GRANTS } from './seedGrants';
