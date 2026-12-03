/**
 * Written against a real response recorded from isrctn.com/api/query
 * (three trials: one completed and cross-registered on ClinicalTrials.gov,
 * one manually flagged "Stopped", one genuinely recruiting — September 2026),
 * not against assumed schema. See isrctnTypes.ts for why status cannot be
 * read from a single enum field the way ct.gov's overallStatus can.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIsrctnXml } from './isrctnXml';

const FIXTURE = readFileSync(join(__dirname, '../../data/fixtures/isrctnTrials.xml'), 'utf8');

describe('parseIsrctnXml', () => {
  it('parses all three real trials', () => {
    const trials = parseIsrctnXml(FIXTURE);
    expect(trials).toHaveLength(3);
  });

  it('reads the canonical ISRCTN id from the trial attribute', () => {
    const trials = parseIsrctnXml(FIXTURE);
    expect(trials.map((t) => t['@_publicIdentifierCanonical'])).toEqual([
      'ISRCTN62918594',
      'ISRCTN53212600',
      'ISRCTN38972074',
    ]);
  });

  it('carries the cross-registered NCT number through', () => {
    const [hmbd] = parseIsrctnXml(FIXTURE);
    expect(hmbd!.externalRefs?.clinicalTrialsGovNumber).toBe('NCT05057013');
  });

  it('forces a single trial centre into an array, not a bare object', () => {
    const trials = parseIsrctnXml(FIXTURE);
    const centres = trials[0]!.participants?.trialCentres?.trialCentre;
    expect(Array.isArray(centres)).toBe(true);
    expect((centres as unknown[]).length).toBeGreaterThan(0);
  });

  it('reads the manual recruitment override', () => {
    const trials = parseIsrctnXml(FIXTURE);
    expect(trials[1]!.participants?.recruitmentStatusOverride).toBe('Stopped');
  });
});
