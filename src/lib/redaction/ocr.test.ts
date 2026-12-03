import { describe, expect, it } from 'vitest';
import { scrubReport } from './index';
import { confidentText, fixRomanNumerals, type OcrBlock } from './ocr';

/** One block, one paragraph per inner array, words as [text, confidence]. */
function block(...paragraphs: Array<Array<Array<[string, number]>>>): OcrBlock {
  return {
    paragraphs: paragraphs.map((lines) => ({
      lines: lines.map((words) => ({ words: words.map(([text, confidence]) => ({ text, confidence })) })),
    })),
  };
}

describe('confidentText', () => {
  it('keeps confident lines, one per line, paragraphs separated by a blank line', () => {
    const out = confidentText([
      block(
        [[['Diagnosis:', 95], ['lung', 92], ['adenocarcinoma', 90]], [['Stage', 91], ['IV', 88]]],
        [[['KRAS', 93], ['G12C', 85], ['detected', 90]]],
      ),
    ]);
    expect(out.text).toBe('Diagnosis: lung adenocarcinoma\nStage IV\n\nKRAS G12C detected');
    expect(out.droppedLines).toBe(0);
  });

  it('drops a whole line when one word is doubtful, never just the word', () => {
    // Dropping only "not" would turn a negative result into a positive one.
    const blocks = [block([[['EGFR', 94], ['mutation:', 90], ['not', 31], ['detected', 92]], [['Lung', 93], ['adenocarcinoma', 91]]])];
    const out = confidentText(blocks);
    expect(out.text).toBe('Lung adenocarcinoma');
    expect(out.droppedLines).toBe(1);
    expect(scrubReport(out.text).extracted.biomarkers).not.toContain('EGFR');
  });

  it('drops noise read from shadows and paper texture', () => {
    // From the 2026-10-13 photo benchmark: garbage lines like this became an
    // ER-negative marker for a note that never mentioned ER.
    const out = confidentText([
      block([[['My', 96], ['friend', 95], ['has', 96], ['stage', 93], ['3', 90], ['breast', 94], ['cancer', 95]], [['Hor', 22], ['ior', 18], ['ER', 40], ['neg', 35]]]),
    ]);
    expect(out.text).toBe('My friend has stage 3 breast cancer');
    expect(scrubReport(out.text).extracted.biomarkers).toEqual([]);
  });

  it('skips empty words and lines, and returns nothing when nothing is confident', () => {
    expect(confidentText([block([[['', 0], [' ', 10]]])])).toEqual({ text: '', droppedLines: 0 });
    expect(confidentText([block([[['blurry', 20]]])])).toEqual({ text: '', droppedLines: 1 });
  });
});

describe('fixRomanNumerals', () => {
  it('reads "|" and lowercase l as I in a stage or grade numeral', () => {
    expect(fixRomanNumerals('Bilateral breast cancer: left Stage |, right Stage III.')).toBe('Bilateral breast cancer: left Stage I, right Stage III.');
    expect(fixRomanNumerals('left Stage I, right Stage Ill.')).toBe('left Stage I, right Stage III.');
    expect(fixRomanNumerals('STAGE lIB')).toBe('STAGE IIB');
    expect(fixRomanNumerals('Grado |V')).toBe('Grado IV');
    expect(fixRomanNumerals('Stage ll of the trial')).toBe('Stage II of the trial');
  });

  it('leaves everything else alone', () => {
    expect(fixRomanNumerals('Stage level unknown')).toBe('Stage level unknown');
    expect(fixRomanNumerals('ER | PR | HER2')).toBe('ER | PR | HER2');
    expect(fixRomanNumerals('stage 3b')).toBe('stage 3b');
  });

  it('keeps an ambiguous two-stage line ambiguous after OCR', () => {
    const blocks = [block([[['left', 95], ['Stage', 95], ['|,', 90], ['right', 95], ['Stage', 95], ['III.', 92]]])];
    expect(scrubReport(confidentText(blocks).text).extracted.cancerStage).toBeFalsy();
  });
});
