import { describe, expect, it } from 'vitest';
import { phaseLine } from './phaseLabel';
import { STRINGS } from './strings';

// Connor, 2026-10-12: a card said only "Phase 1", and the plain meaning was
// hidden behind Details, so "Phase 1" could read as "first choice". Most
// basket trials brought back the same day are Phase 1.
const en = STRINGS.en;
const es = STRINGS.es;

describe('phase line on each trial card', () => {
  it.each([
    ['Phase 1', 'Phase 1', 'tests safety and dose'],
    ['Phase 2', 'Phase 2', 'tests whether it works'],
    ['Phase 3', 'Phase 3', 'compares it with standard treatment'],
    ['Phase 4', 'Phase 4', 'studies an approved treatment'],
    ['Phase 1/Phase 2', 'Phase 1/2', 'tests safety, then whether it works'],
    ['Phase 2/Phase 3', 'Phase 2/3', 'tests whether it works, then compares it with standard treatment'],
    ['Early Phase 1', 'Early Phase 1', 'a first, very small test in people'],
  ])('%s', (phase, label, meaning) => {
    expect(phaseLine(phase, en)).toEqual({ label, meaning });
  });

  it('says plainly when no phase is listed', () => {
    expect(phaseLine('Not Applicable', en)).toEqual({ label: 'No phase listed', meaning: null });
    expect(phaseLine('', en)).toEqual({ label: 'No phase listed', meaning: null });
  });

  it('falls back to the bare label for anything it does not recognize', () => {
    expect(phaseLine('Pilot', en)).toEqual({ label: 'Pilot', meaning: null });
  });

  it('is in Spanish on the Spanish site', () => {
    expect(phaseLine('Phase 1/Phase 2', es)).toEqual({ label: 'Fase 1/2', meaning: 'prueba la seguridad y luego si funciona' });
    expect(phaseLine('Not Applicable', es)).toEqual({ label: 'Sin fase indicada', meaning: null });
  });

  it('has a meaning for every combination in both languages', () => {
    for (const key of Object.keys(en.phaseShort)) expect(es.phaseShort[key], key).toBeTruthy();
  });
});
