import { describe, expect, it } from 'vitest';
import { extractStage } from './extract';

// Found 2026-10-12 by hunch tests: the first stage named won, so a report
// that tells the history ("Stage IIA in 2019. Now Stage IV") came out Stage
// IIA, and the stage gate then treated a metastatic patient as early-stage.
describe('stage: a report that names more than one', () => {
  it.each([
    ['Originally diagnosed Stage IIA invasive ductal carcinoma in 2019. Now Stage IV with bone metastases.', 'Stage IV'],
    ['Stage IV, previously Stage II.', 'Stage IV'],
    ['Initially Stage IIIA; recurrent disease, Stage IV.', 'Stage IV'],
    ['History: Stage I colon cancer at diagnosis (2018). Currently stage IV.', 'Stage IV'],
    // The same stage, once general and once specific, is not a conflict.
    ['Stage III (pT3 N2 M0, Stage IIIB).', 'Stage IIIB'],
    ['Stage IV. Stage IV disease confirmed on PET.', 'Stage IV'],
  ])('%s', (text, expected) => {
    expect(extractStage(text)).toBe(expected);
  });

  it.each([
    // Two stages and nothing saying which is current: blank, not a guess.
    'Stage II. Stage IV.',
    'Left breast Stage I; right breast Stage III.',
    // Two different specific substages of the same stage.
    'Stage IIIA versus Stage IIIC on review.',
  ])('leaves it blank when it cannot tell: %s', (text) => {
    expect(extractStage(text)).toBeNull();
  });
});

// The site's own example text says "stage 4" and came out blank.
describe('stage: written with ordinary numbers', () => {
  it.each([
    ['my mom has stage 4 pancreatic cancer, she is 67', 'Stage IV'],
    ['Stage 3B lung cancer', 'Stage IIIB'],
    ['stage 2 breast cancer', 'Stage II'],
    ['Stage 1A', 'Stage IA'],
  ])('%s', (text, expected) => {
    expect(extractStage(text)).toBe(expected);
  });

  it.each([
    'Stage 2 of the study enrolls 40 patients.',
    'Stage 5 chronic kidney disease.',
    'Stage 0 (DCIS).',
  ])('does not read other numbers as cancer stage: %s', (text) => {
    expect(extractStage(text)).toBeNull();
  });
});

describe('stage: unchanged cases', () => {
  it.each([
    ['Pancreatic ductal adenocarcinoma, Stage IV', 'Stage IV'],
    ['stage iv', 'Stage IV'],
    ['Stage IVB', 'Stage IVB'],
    ['pT2 N1 M0', 'PT2 N1 M0'],
  ])('%s', (text, expected) => {
    expect(extractStage(text)).toBe(expected);
  });
});
