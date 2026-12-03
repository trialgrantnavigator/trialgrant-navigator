/**
 * Integrity checks on the fabricated seed data.
 *
 * These guard two different risks. The first is ordinary data corruption
 * (duplicate ids, empty required fields). The second is more specific to this
 * project: fabricated clinical data must stay visibly fabricated, because a
 * record that looks real is one a patient could act on. These tests fail if a
 * synthetic record ever loses its markings or acquires a real-looking
 * identifier or URL.
 */

import { describe, expect, it } from 'vitest';
import { SEED_GRANTS } from './seedGrants';
import { REAL_GRANTS } from './realGrants';
import { USING_SAMPLE_PROGRAMS } from './sampleProgramList';
import { SEED_TRIALS } from './seedTrials';

/** The twelve anatomical profiles the organ lock checks against. Design doc §6 Layer 4. */
const ORGAN_PROFILES: Record<string, RegExp> = {
  lung: /lung|nsclc/i,
  breast: /breast/i,
  pancreatic: /pancrea/i,
  colorectal: /colorectal|colon|rectal/i,
  gastric: /gastric|gastroesophageal/i,
  prostate: /prostate/i,
  ovarian: /ovarian/i,
  melanoma: /melanoma/i,
  renal: /renal/i,
  bladder: /bladder|urothelial/i,
  leukemia: /leukemia/i,
  cns: /glioma|glioblastoma|astrocytoma/i,
};

describe('seed trials', () => {
  it('has unique document ids', () => {
    const ids = SEED_TRIALS.map((trial) => trial.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique local trial ids', () => {
    const ids = SEED_TRIALS.map((trial) => trial.Local_trial_id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('marks every record synthetic', () => {
    expect(SEED_TRIALS.every((trial) => trial.synthetic === true)).toBe(true);
  });

  it('uses only obviously fabricated trial identifiers', () => {
    for (const trial of SEED_TRIALS) {
      expect(trial.Local_trial_id).toContain('-SYN-');
      if (trial.nct_id !== null) expect(trial.nct_id).toContain('-SYN-');
    }
  });

  it('never carries a real-format NCT id', () => {
    // A real id is NCT followed by eight digits. Any record matching that shape
    // would point a user at someone else's registered study.
    for (const trial of SEED_TRIALS) {
      expect(trial.nct_id ?? '').not.toMatch(/^NCT\d{8}$/);
    }
  });

  it('fills every required field', () => {
    for (const trial of SEED_TRIALS) {
      expect(trial.Title.length).toBeGreaterThan(0);
      expect(trial.Cancer_type.length).toBeGreaterThan(0);
      expect(trial.Country_code.length).toBe(2);
      expect(trial.Primary_facility.length).toBeGreaterThan(0);
      expect(trial.recruiting_status.length).toBeGreaterThan(0);
    }
  });

  it('covers all twelve organ profiles the organ lock checks', () => {
    const haystack = SEED_TRIALS.map((trial) =>
      [trial.Cancer_type, ...(Array.isArray(trial.Subtypes_and_indications) ? trial.Subtypes_and_indications : [])].join(' '),
    );

    const uncovered = Object.entries(ORGAN_PROFILES)
      .filter(([, pattern]) => !haystack.some((text) => pattern.test(text)))
      .map(([organ]) => organ);

    expect(uncovered).toEqual([]);
  });

  it('includes pan-tumor basket protocols', () => {
    const basket = SEED_TRIALS.filter((trial) => trial.Cancer_group === 'pan-tumor');
    expect(basket.length).toBeGreaterThanOrEqual(2);
  });

  it('includes trials both with and without an NCT id', () => {
    expect(SEED_TRIALS.some((trial) => trial.nct_id !== null)).toBe(true);
    expect(SEED_TRIALS.some((trial) => trial.nct_id === null)).toBe(true);
  });

  it('includes non-recruiting statuses so status filtering is exercised', () => {
    const statuses = new Set(SEED_TRIALS.map((trial) => trial.recruiting_status));
    expect(statuses.size).toBeGreaterThanOrEqual(3);
    expect(statuses.has('recruiting')).toBe(true);
  });
});

describe('seed grants', () => {
  it('has unique ids', () => {
    const ids = SEED_GRANTS.map((grant) => grant.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('marks every fabricated record synthetic', () => {
    // Real records live in REAL_GRANTS and are asserted separately below. The
    // two sets have opposite guarantees: fabricated records must be obviously
    // fake, real records must be traceable to a source.
    expect(SEED_GRANTS.every((grant) => grant.synthetic === true)).toBe(true);
  });

  it('points every URL and contact at the reserved example domain', () => {
    for (const grant of SEED_GRANTS) {
      expect(grant.application_url.startsWith('https://example.org/')).toBe(true);
      expect(grant.contact_email.endsWith('@example.org')).toBe(true);
    }
  });

  it('names no real organization from the design doc', () => {
    // §3.4 lists the real partner non-profits. Fabricated award amounts and
    // eligibility rules must never be attached to any of their names.
    const realOrgs = [
      'Lazarex',
      'Corporate Angel',
      'American Cancer Society',
      'Travel2Care',
      'Reaumond',
      'Hope Lodge',
    ];
    for (const grant of SEED_GRANTS) {
      const text = `${grant.organization} ${grant.program_name}`;
      for (const org of realOrgs) {
        expect(text.toLowerCase()).not.toContain(org.toLowerCase());
      }
    }
  });

  it('carries a freshness date on every record', () => {
    for (const grant of SEED_GRANTS) {
      expect(grant.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('spreads eligibility fields so the deterministic filter has boundary cases', () => {
    expect(new Set(SEED_GRANTS.map((grant) => grant.currency)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(SEED_GRANTS.map((grant) => grant.min_distance_miles)).size).toBeGreaterThanOrEqual(3);
    expect(SEED_GRANTS.some((grant) => grant.min_distance_miles === 0)).toBe(true);
    expect(SEED_GRANTS.some((grant) => !grant.eligible_cancers.includes('All Cancers'))).toBe(true);
    expect(SEED_GRANTS.some((grant) => grant.eligible_countries.length > 1)).toBe(true);
  });
});

/**
 * What must survive translation word for word: every number (amounts, ages,
 * distances, dates), phone number, email address and web address. Date order
 * changes in Spanish, so the two are compared sorted.
 */
function factsIn(text: string): string[] {
  return (text.match(/[\w.-]+@[\w.-]+|[\w-]+\.(?:org|ca|ie)\b|\d+(?:,\d{3})*/g) ?? []).sort();
}

describe('Spanish program text', () => {
  // Closed programs too, which is wider than "every open program": the card
  // has a branch for them, and a stale status can bring one back to the page.
  // Fabricated records (a fresh clone's realGrants.example.ts) show English.
  const programs = REAL_GRANTS.filter((grant) => grant.synthetic !== true).map((grant) => ({ grant, es: grant.es }));

  it('covers every program', () => {
    expect(programs.filter(({ es }) => !es?.description).map(({ grant }) => grant.id)).toEqual([]);
  });

  it('translates every covered expense, in the same order so the card shows the same three', () => {
    for (const { grant, es } of programs) {
      expect(es?.covered_expenses.length, grant.id).toBe(grant.covered_expenses.length);
    }
  });

  it('translates the status note whenever there is one', () => {
    for (const { grant, es } of programs) {
      expect(Boolean(es?.status_note), grant.id).toBe(Boolean(grant.status_note));
    }
  });

  it('keeps every number, phone number and address exact', () => {
    for (const { grant, es } of programs) {
      expect(factsIn(es?.description ?? ''), grant.id).toEqual(factsIn(grant.description));
      expect(factsIn(es?.status_note ?? ''), grant.id).toEqual(factsIn(grant.status_note ?? ''));
      expect(factsIn((es?.covered_expenses ?? []).join(' ')), grant.id).toEqual(
        factsIn(grant.covered_expenses.join(' ')),
      );
    }
  });

  it('is not English left in the Spanish slot', () => {
    // Names such as "General Travel Fund" stay in English, so this looks only
    // for words a Spanish sentence wouldn't have.
    const ENGLISH = /\b(?:the|and|with|your|must|only|not|for|are)\b/i;
    for (const { grant, es } of programs) {
      const text = [es?.description, es?.status_note, ...(es?.covered_expenses ?? [])].join(' ');
      expect(ENGLISH.exec(text)?.[0], grant.id).toBeUndefined();
    }
  });
});

describe.skipIf(USING_SAMPLE_PROGRAMS)('real grants', () => {
  it('never marks a real record synthetic', () => {
    expect(REAL_GRANTS.every((grant) => grant.synthetic !== true)).toBe(true);
  });

  it('carries a real source URL on every record', () => {
    // Without this a stale record cannot be re-checked, only re-researched.
    for (const grant of REAL_GRANTS) {
      expect(grant.source_url).toBeTruthy();
      expect(grant.source_url?.startsWith('https://')).toBe(true);
      expect(grant.source_url).not.toContain('example.org');
    }
  });

  it('never points a real record at the placeholder domain', () => {
    for (const grant of REAL_GRANTS) {
      expect(grant.application_url).not.toContain('example.org');
      expect(grant.contact_email).not.toContain('@example.org');
    }
  });

  it('carries a verification status and a freshness date', () => {
    for (const grant of REAL_GRANTS) {
      expect(['verified', 'needs_review', 'discontinued']).toContain(grant.verification_status);
      expect(grant.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('explains itself whenever a record is not fully verified', () => {
    // A needs_review or discontinued record without a note is worse than no
    // record: the user sees a caveat with nothing behind it.
    for (const grant of REAL_GRANTS) {
      if (grant.verification_status !== 'verified') {
        expect(grant.status_note && grant.status_note.length > 0).toBe(true);
      }
    }
  });

  it('never states an award amount that was not read from the source', () => {
    // The sweep repeatedly returned "not stated" for amounts. Any non-zero
    // figure here must be traceable, so unverified records must carry zero
    // rather than a plausible-looking guess.
    for (const grant of REAL_GRANTS) {
      if (grant.verification_status === 'needs_review') {
        expect(grant.max_grant_amount).toBe(0);
      }
    }
  });

  it('has unique ids that do not collide with the fabricated set', () => {
    const realIds = REAL_GRANTS.map((g) => g.id);
    expect(new Set(realIds).size).toBe(realIds.length);
    const synthIds = new Set(SEED_GRANTS.map((g) => g.id));
    expect(realIds.filter((id) => synthIds.has(id))).toEqual([]);
  });
});
