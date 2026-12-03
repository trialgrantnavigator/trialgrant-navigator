/**
 * Tests for the exclusion self-check.
 *
 * The property that matters most is negative: no combination of answers may
 * produce anything a caller could render as "you do not qualify". The summary
 * counts, and `allCleared` means only that the patient found nothing to raise
 * — never that the trial would accept them.
 */

import { describe, expect, it } from 'vitest';
import {
  buildQuestionList,
  exclusionItems,
  summarizeExclusions,
  type ExclusionAnswers,
} from './exclusionCheck';

const CRITERIA = `Inclusion Criteria:

* Histologically confirmed pancreatic adenocarcinoma
* ECOG performance status of 0 or 1

Exclusion Criteria:

* Untreated central nervous system metastases
* Prior treatment with a KRAS inhibitor
* Clinically significant cardiac disease within 6 months`;

const LABELS = {
  heading: (trial: string) => `Questions about ${trial}`,
  preamble: 'I would like to check these with you.',
  appliesHeading: 'May apply to me:',
  unsureHeading: 'Not sure:',
  source: 'Registry record:',
};

describe('exclusionItems', () => {
  it('returns only the items under the exclusion heading', () => {
    expect(exclusionItems(CRITERIA)).toEqual([
      'Untreated central nervous system metastases',
      'Prior treatment with a KRAS inhibitor',
      'Clinically significant cardiac disease within 6 months',
    ]);
  });

  it('returns nothing when the registry text has no labelled exclusion section', () => {
    // Unlabelled items are skipped rather than guessed at: showing an
    // inclusion criterion as something that rules you out inverts its meaning.
    expect(exclusionItems('* Age 18 or older\n* Able to give consent')).toEqual([]);
  });

  it('returns nothing for empty criteria', () => {
    expect(exclusionItems('')).toEqual([]);
  });
});

describe('summarizeExclusions', () => {
  const items = exclusionItems(CRITERIA);

  it('counts each kind of answer', () => {
    const answers: ExclusionAnswers = { 0: 'applies', 1: 'unsure', 2: 'does_not_apply' };
    expect(summarizeExclusions(items, answers)).toMatchObject({
      total: 3, answered: 3, applies: 1, unsure: 1, doesNotApply: 1, flagged: 2,
    });
  });

  it('treats unsure as worth raising, the same as applies', () => {
    const answers: ExclusionAnswers = { 0: 'unsure', 1: 'unsure', 2: 'does_not_apply' };
    expect(summarizeExclusions(items, answers).flagged).toBe(2);
  });

  it('does not mark everything cleared while an item is unanswered', () => {
    const answers: ExclusionAnswers = { 0: 'does_not_apply', 1: 'does_not_apply' };
    expect(summarizeExclusions(items, answers).allCleared).toBe(false);
  });

  it('marks cleared only when every item was answered and none flagged', () => {
    const answers: ExclusionAnswers = {
      0: 'does_not_apply', 1: 'does_not_apply', 2: 'does_not_apply',
    };
    expect(summarizeExclusions(items, answers).allCleared).toBe(true);
  });

  it('is not cleared when there are no items to check', () => {
    expect(summarizeExclusions([], {}).allCleared).toBe(false);
  });
});

describe('buildQuestionList', () => {
  const items = exclusionItems(CRITERIA);
  const context = { trialTitle: 'A study of X', trialId: 'NCT00000001', studyUrl: 'https://example.org/NCT00000001' };

  it('lists the flagged items verbatim, under their own headings', () => {
    const answers: ExclusionAnswers = { 0: 'applies', 1: 'unsure', 2: 'does_not_apply' };
    const text = buildQuestionList(items, answers, context, LABELS);

    expect(text).toContain('Questions about A study of X (NCT00000001)');
    expect(text).toContain('May apply to me:\n- Untreated central nervous system metastases');
    expect(text).toContain('Not sure:\n- Prior treatment with a KRAS inhibitor');
    expect(text).toContain('https://example.org/NCT00000001');
  });

  it('leaves out items the patient ruled out', () => {
    const answers: ExclusionAnswers = { 0: 'applies', 2: 'does_not_apply' };
    expect(buildQuestionList(items, answers, context, LABELS)).not.toContain('cardiac disease');
  });

  it('produces nothing when there is nothing to raise', () => {
    const answers: ExclusionAnswers = { 0: 'does_not_apply', 1: 'does_not_apply' };
    expect(buildQuestionList(items, answers, context, LABELS)).toBe('');
  });
});
