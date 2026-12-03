import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { trialDetails, type CtgovDetailsRecord } from './trialDetails';

// Real ClinicalTrials.gov records, saved 2026-10-07.
const load = (id: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${id}.json`, import.meta.url), 'utf8')) as CtgovDetailsRecord;

describe('trial details read straight from the registry', () => {
  it('reads phase, randomization, blinding, size and each group as worded', () => {
    const d = trialDetails(load('NCT04444921'));
    expect(d).toMatchObject({
      phases: ['PHASE3'], allocation: 'RANDOMIZED', placebo: false, masking: 'NONE',
      enrollment: { count: 205, estimated: true }, lastUpdate: '2026-09-11',
    });
    expect(d.groups.map((g) => g.label)).toEqual(['Arm A (carboplatin, paclitaxel)', 'Arm B (carboplatin, paclitaxel, nivolumab)']);
    expect(d.groups[1]?.description).toMatch(/^Patients receive nivolumab IV over 30 minutes/);
    expect(d.groups[1]?.interventions).toEqual(['Carboplatin', 'Nivolumab', 'Paclitaxel']);
  });

  it('notices a placebo arm', () => {
    expect(trialDetails(load('NCT02279732'))).toMatchObject({ placebo: true, masking: 'QUADRUPLE', enrollment: { count: 342, estimated: false } });
  });

  it('leaves unstated facts empty rather than guessing', () => {
    expect(trialDetails({})).toEqual({
      phases: [], allocation: null, placebo: false, masking: null, enrollment: null, lastUpdate: null, groups: [],
    });
  });
});
