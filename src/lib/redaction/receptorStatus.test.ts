import { describe, expect, it } from 'vitest';
import { extractBiomarkers } from './extract';

const has = (text: string) => extractBiomarkers(text);

// Breast hormone-receptor and HER2 status (Connor, 2026-10-12): ER and PR
// were never read at all, and HER2-negative was dropped as a negative.
describe('breast receptor status', () => {
  it.each([
    ['ER positive, PR positive, HER2 negative.', ['ER-positive', 'PR-positive', 'HER2-negative']],
    ['ER+/PR+/HER2-', ['ER-positive', 'PR-positive', 'HER2-negative']],
    ['ER+, PR-, HER2 negative', ['ER-positive', 'PR-negative', 'HER2-negative']],
    ['Estrogen receptor positive (95%), progesterone receptor negative (<1%)', ['ER-positive', 'PR-negative']],
    ['- Oestrogen Receptor (ER):    POSITIVE (90%)\n- Progesterone Receptor (PR): POSITIVE (40%)', ['ER-positive', 'PR-positive']],
    ['ER/PR positive, HER2 negative', ['ER-positive', 'PR-positive', 'HER2-negative']],
    ['Hormone receptor-positive, HER2-negative breast cancer', ['HR-positive', 'HER2-negative']],
    ['HR+/HER2- metastatic breast cancer', ['HR-positive', 'HER2-negative']],
    ['ER (Allred 8/8) positive', ['ER-positive']],
  ])('%s', (text, expected) => {
    expect(has(text)).toEqual(expect.arrayContaining(expected));
  });

  it('reads all three negative as triple-negative', () => {
    expect(has('- Oestrogen Receptor (ER):    NEGATIVE (0%)\n- Progesterone Receptor (PR): NEGATIVE (0%)\n- HER2 (IHC):                 NEGATIVE (Score 1+)'))
      .toEqual(expect.arrayContaining(['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative']));
    expect(has('Triple negative breast cancer')).toContain('triple-negative');
  });

  it('keeps HER2-positive as HER2, never also HER2-negative', () => {
    const out = has('HER2 positive (IHC 3+). ER negative.');
    expect(out).toContain('HER2');
    expect(out).not.toContain('HER2-negative');
    expect(out).toContain('ER-negative');
  });

  it('does not read unrelated "ER" or "PR"', () => {
    expect(has('Seen in the ER last week.')).toEqual([]);
    expect(has('Achieved PR after 4 cycles.')).toEqual([]);
    expect(has('Prior treatment: carboplatin, paclitaxel')).toEqual([]);
  });

  it('states nothing when no polarity is given', () => {
    expect(has('ER and PR testing pending')).toEqual([]);
  });
});

// "ER and PR positive" (found 2026-10-29, recording the walkthrough): each
// receptor stops at the next receptor's name, so ER never reached the result
// and only PR-positive was read. Only "ER/PR positive" was handled.
describe('ER and PR stated together', () => {
  it.each([
    ['ER and PR positive', ['ER-positive', 'PR-positive']],
    ['My wife has breast cancer. ER and PR positive, HER2 negative, with a PIK3CA mutation.', ['ER-positive', 'PR-positive', 'HER2-negative', 'PIK3CA']],
    ['ER & PR positive', ['ER-positive', 'PR-positive']],
    ['PR and ER positive', ['ER-positive', 'PR-positive']],
    ['ER and PR are both positive', ['ER-positive', 'PR-positive']],
    ['Estrogen and progesterone receptor positive', ['ER-positive', 'PR-positive']],
    ['ER and PR negative, HER2 negative', ['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative']],
  ])('%s', (text, expected) => {
    expect(has(text)).toEqual(expect.arrayContaining(expected));
  });

  it('never gives one receptor the other one\'s result', () => {
    const out = has('ER positive and PR negative');
    expect(out).toEqual(expect.arrayContaining(['ER-positive', 'PR-negative']));
    expect(out).not.toContain('PR-positive');
    expect(out).not.toContain('ER-negative');
  });

  it('still states nothing without a result', () => {
    expect(has('ER and PR testing pending')).toEqual([]);
    expect(has('ER and PR were sent out; results to follow.')).toEqual([]);
  });
});
