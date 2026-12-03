/**
 * Same three real trials as isrctnXml.test.ts, run through normalization.
 * "Now" is pinned to 2026-09-29 (the date this fixture was recorded) so the
 * date-derived status tests do not silently start failing once real time
 * moves past the fixture's recruitmentEnd dates.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIsrctnXml } from './isrctnXml';
import { deriveIsrctnStatus, normalizeIsrctnTrial } from './isrctnNormalize';
import { isSiteOpen } from './proximity';

const FIXTURE = readFileSync(join(__dirname, '../../data/fixtures/isrctnTrials.xml'), 'utf8');
const NOW = new Date('2026-09-29T00:00:00.000Z');
const [HMBD, PANCREATIC_STOPPED, ATTEST] = parseIsrctnXml(FIXTURE);

describe('normalizeIsrctnTrial', () => {
  it('normalizes a real ISRCTN record', () => {
    const candidate = normalizeIsrctnTrial(HMBD!, { now: NOW });
    expect(candidate).not.toBeNull();
    expect(candidate!.source).toBe('isrctn');
    expect(candidate!.candidateId).toBe('ISRCTN62918594');
    expect(candidate!.synthetic).toBe(false);
  });

  it('carries the ClinicalTrials.gov cross-reference, for pool.ts to merge on', () => {
    expect(normalizeIsrctnTrial(HMBD!, { now: NOW })!.nctId).toBe('NCT05057013');
  });

  it('leaves nctId null when ISRCTN has no cross-registration', () => {
    expect(normalizeIsrctnTrial(PANCREATIC_STOPPED!, { now: NOW })!.nctId).toBeNull();
  });

  it('builds a working deep link from the canonical id', () => {
    expect(normalizeIsrctnTrial(HMBD!, { now: NOW })!.studyUrl).toBe(
      'https://www.isrctn.com/ISRCTN62918594',
    );
  });

  // The whole reason describeCondition-style organ matching can work on these
  // at all: no structured per-organ field exists (isrctnTypes.ts), so the
  // free-text condition description is what organsIn() has to search.
  it('extracts each named cancer type from the basket-trial condition description', () => {
    const conditions = normalizeIsrctnTrial(HMBD!, { now: NOW })!.conditions;
    expect(conditions.some((c) => c.includes('Pancreatic Cancer'))).toBe(true);
    expect(conditions.some((c) => c.includes('Triple Negative Breast Cancer'))).toBe(true);
  });

  it('maps UK trial centres to the GB country code the pool filter checks against', () => {
    const candidate = normalizeIsrctnTrial(HMBD!, { now: NOW })!;
    expect(candidate.sites.length).toBeGreaterThan(0);
    expect(candidate.sites.every((s) => s.countryCode === 'GB')).toBe(true);
  });

  it('combines inclusion and exclusion text into eligibilityCriteria', () => {
    const criteria = normalizeIsrctnTrial(PANCREATIC_STOPPED!, { now: NOW })!.eligibilityCriteria;
    expect(criteria.length).toBeGreaterThan(20);
  });
});

describe('deriveIsrctnStatus', () => {
  it('reads a manual override ahead of the dates, matching a real "Stopped" trial', () => {
    // This trial's recruitmentEnd (2026-06-30) is in the past relative to NOW
    // regardless, but the override exists specifically because ISRCTN treats
    // it as authoritative over the dates -- confirmed by a real record where
    // the two would otherwise have disagreed.
    expect(deriveIsrctnStatus(PANCREATIC_STOPPED!.participants, NOW)).toBe('stopped');
  });

  it('derives "recruiting" from dates when there is no override, matching a real open trial', () => {
    expect(deriveIsrctnStatus(ATTEST!.participants, NOW)).toBe('recruiting');
  });

  it('derives "completed" once recruitmentEnd has passed', () => {
    expect(deriveIsrctnStatus(HMBD!.participants, NOW)).toBe('completed');
  });

  it('derives "not_yet_recruiting" when recruitmentStart is still ahead', () => {
    const future = { recruitmentStart: '2099-01-01T00:00:00.000Z' };
    expect(deriveIsrctnStatus(future, NOW)).toBe('not_yet_recruiting');
  });

  it('falls back to "unknown" rather than guessing when there are no dates at all', () => {
    expect(deriveIsrctnStatus({}, NOW)).toBe('unknown');
  });
});

describe('isSiteOpen agreement with the derived status', () => {
  it('a stopped trial\'s sites are not treated as open', () => {
    const candidate = normalizeIsrctnTrial(PANCREATIC_STOPPED!, { now: NOW })!;
    expect(candidate.sites.every((s) => !isSiteOpen(s))).toBe(true);
  });

  it('a genuinely recruiting trial\'s sites are treated as open', () => {
    const candidate = normalizeIsrctnTrial(ATTEST!, { now: NOW })!;
    expect(candidate.sites.some((s) => isSiteOpen(s))).toBe(true);
  });
});
