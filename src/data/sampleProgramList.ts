import { REAL_GRANTS } from './realGrants';

/**
 * True in a fresh clone, where `realGrants.ts` is a copy of
 * `realGrants.example.ts` (made-up programs, every one marked synthetic).
 * Tests about the real, curated programs skip then instead of failing.
 */
export const USING_SAMPLE_PROGRAMS = REAL_GRANTS.every((grant) => grant.synthetic === true);
