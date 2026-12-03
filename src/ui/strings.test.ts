import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '@/data/countries';
import { STAGES } from '@/data/stages';
import { STRINGS } from './strings';

const en = STRINGS.en;
const es = STRINGS.es;

describe('reviewedNote', () => {
  // The real case this exists for: a broadened registry query (see
  // lib/retrieval/query.ts's registryCondition) can retrieve real trials for
  // the right cancer type that are still the wrong fit -- wrong
  // hormone-receptor or HER2 status, wrong stage -- and the ranking step is
  // where that narrowing happens, before the safety gates ever run. Without
  // this, "7 trials reviewed" next to a single visible card, with the same
  // "every trial shown passed automated safety screening" line either way,
  // read as a bug: the gap was real, just never said out loud.
  it('says how many the ranking step narrowed down to, when it narrowed', () => {
    expect(en.reviewedNote(7, 1, 0, true)).toBe(
      "7 trials reviewed · 1 matched this patient's profile closely enough to show · every trial shown passed automated safety screening",
    );
  });

  it('omits the narrowing clause when the ranking step kept everything', () => {
    expect(en.reviewedNote(7, 7, 0, true)).toBe(
      '7 trials reviewed · every trial shown passed automated safety screening',
    );
  });

  // Narrowing and safety-gate drops are different, stricter checks, and
  // shown as two separate clauses rather than conflated into one number.
  it('shows both narrowing and safety-gate drops when both happened', () => {
    expect(en.reviewedNote(10, 4, 1, true)).toBe(
      '10 trials reviewed · 4 matched this patient\'s profile closely enough to show · safety screening removed 1 more',
    );
  });

  it('shows only the drop count when nothing was narrowed but gates removed some', () => {
    expect(en.reviewedNote(7, 7, 2, true)).toBe('7 trials reviewed · safety screening removed 2 more');
  });

  it('falls back to the bare count when the organ gate never ran', () => {
    expect(en.reviewedNote(5, 5, 0, false)).toBe('5 trials reviewed');
  });

  it('has the same shape in Spanish', () => {
    expect(es.reviewedNote(7, 1, 0, true)).toBe(
      '7 ensayos revisados · 1 coincidieron lo bastante con el perfil como para mostrarse · todos los mostrados superaron el filtro automático de seguridad',
    );
  });
});

describe('distanceBelowMeasured', () => {
  it('says "in your city" instead of "about 0 miles away"', () => {
    // Real case (Connor, Chicago search): registry sites sit on the city
    // center, so the nearest Chicago site measured 0 miles.
    expect(STRINGS.en.distanceBelowMeasured(0, 40)).toBe(
      'Requires 40+ miles of travel, but your nearest trial site is in your city, so you may not qualify.',
    );
    expect(STRINGS.en.distanceBelowMeasured(0, 40)).not.toMatch(/0 miles/);
    expect(STRINGS.es.distanceBelowMeasured(0.3, 40)).toMatch(/en su ciudad/);
  });

  it('keeps the measured distance when it is a mile or more', () => {
    expect(STRINGS.en.distanceBelowMeasured(12.4, 40)).toMatch(/about 12 miles away/);
  });
});

// Muse test, 2026-11-06.
describe('the Spanish search form and the language switch', () => {
  it('names every country and stage in Spanish', () => {
    for (const [name] of COUNTRIES) {
      expect(STRINGS.es.countryNames[name]).toBeTruthy();
      expect(STRINGS.en.countryNames[name]).toBe(name);
    }
    expect(STRINGS.es.countryNames['United States']).toBe('Estados Unidos');
    for (const stage of STAGES) {
      expect(STRINGS.es.stageNames[stage]).toMatch(/^(Estadio|No aplica)/);
      expect(STRINGS.en.stageNames[stage]).toBeTruthy();
    }
    expect(STRINGS.es.priorNone).not.toMatch(/previous/);
    expect(STRINGS.es.priorThreeOrMore).not.toMatch(/more/);
  });

  // After switching back to English, cards kept "Vale la pena revisar" and
  // Spanish phone-line text until the next search: they read the language
  // the search ran in, not the one on screen.
  it('labels results in the language on screen, not the one the search ran in', () => {
    const source = readFileSync(join(import.meta.dirname, 'Results.tsx'), 'utf8');
    expect(source).not.toMatch(/profile\.language/);
  });
});

// "ER-low · PR-negative · +1" read as a broken HER2 result (Muse test,
// 2026-11-06). It means one more biomarker than the summary line shows.
describe('moreBiomarkers', () => {
  it('says what the number counts', () => {
    expect(STRINGS.en.moreBiomarkers(1)).toBe('+1 more');
    expect(STRINGS.es.moreBiomarkers(2)).toBe('+2 más');
  });
});
