/**
 * Parsing tests for the eligibility criteria shown on each trial card.
 *
 * This text is displayed to patients verbatim and someone may decide from it
 * that a trial is not worth a phone call, so the parser must not merge, drop,
 * or reorder anything. The fixtures below follow the shape ClinicalTrials.gov
 * actually publishes, including the wrapped lines and heading variants seen in
 * real records.
 */

import { describe, expect, it } from 'vitest';
import { hasCriteria, parseCriteria } from './criteria';

const REAL_SHAPE = [
  'Inclusion Criteria:',
  '',
  '* At least 18 years old and has provided informed consent.',
  '* Eastern Cooperative Oncology Group (ECOG) performance status of 0 or 1.',
  '* Histologically or cytologically confirmed pancreatic adenocarcinoma.',
  '',
  'Exclusion Criteria:',
  '',
  '* Active or known history of untreated central nervous system metastatic disease.',
  '* Major surgery within 28 days prior to randomization.',
].join('\n');

describe('parseCriteria', () => {
  it('splits inclusion and exclusion into separate labelled sections', () => {
    const sections = parseCriteria(REAL_SHAPE);
    expect(sections.map((s) => s.kind)).toEqual(['inclusion', 'exclusion']);
    expect(sections[0]?.items).toHaveLength(3);
    expect(sections[1]?.items).toHaveLength(2);
  });

  it('keeps each bullet as its own item rather than merging them', () => {
    const [inclusion] = parseCriteria(REAL_SHAPE);
    expect(inclusion?.items[1]).toBe(
      'Eastern Cooperative Oncology Group (ECOG) performance status of 0 or 1.',
    );
  });

  it('rejoins a bullet that wraps across several lines', () => {
    // Registries hard-wrap long criteria. Treating each physical line as its
    // own requirement would invent criteria that do not exist.
    const wrapped = [
      'Inclusion Criteria:',
      '* Adequate organ function as defined by absolute neutrophil count',
      '  greater than or equal to 1500 per microlitre and platelets greater',
      '  than or equal to 100,000 per microlitre.',
    ].join('\n');
    const [section] = parseCriteria(wrapped);
    expect(section?.items).toHaveLength(1);
    expect(section?.items[0]).toContain('1500 per microlitre and platelets');
    expect(section?.items[0]).not.toContain('\n');
  });

  it('does not lose the exclusion section when only one heading is present', () => {
    const inclusionOnly = ['Inclusion Criteria:', '* Confirmed diagnosis.'].join('\n');
    const sections = parseCriteria(inclusionOnly);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.kind).toBe('inclusion');
  });

  it('still returns the requirements when the text carries no headings at all', () => {
    const headless = ['* Age 18 or over.', '* Measurable disease.'].join('\n');
    const sections = parseCriteria(headless);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.kind).toBeNull();
    expect(sections[0]?.items).toHaveLength(2);
  });

  it('handles numbered lists and en-dash bullets, not just asterisks', () => {
    const mixed = ['Inclusion Criteria:', '1. Age 18 or over.', '2. ECOG 0-1.'].join('\n');
    const dashed = ['Exclusion Criteria:', '– Pregnancy.', '– Active infection.'].join('\n');
    expect(parseCriteria(mixed)[0]?.items).toHaveLength(2);
    expect(parseCriteria(dashed)[0]?.items).toHaveLength(2);
  });

  it('recognises the "Key Inclusion Criteria" heading variant', () => {
    const keyed = ['Key Inclusion Criteria:', '* Confirmed diagnosis.'].join('\n');
    expect(parseCriteria(keyed)[0]?.kind).toBe('inclusion');
  });

  it('changes no wording — items appear exactly as published', () => {
    const [inclusion, exclusion] = parseCriteria(REAL_SHAPE);
    expect(inclusion?.items[0]).toBe('At least 18 years old and has provided informed consent.');
    expect(exclusion?.items[1]).toBe('Major surgery within 28 days prior to randomization.');
  });

  it('returns nothing for empty or whitespace-only input', () => {
    expect(parseCriteria('')).toEqual([]);
    expect(parseCriteria('   \n  \n ')).toEqual([]);
    expect(hasCriteria('')).toBe(false);
  });

  it('hasCriteria is true only when there is something to show', () => {
    expect(hasCriteria(REAL_SHAPE)).toBe(true);
    // A heading with no items underneath is not worth a disclosure control.
    expect(hasCriteria('Inclusion Criteria:')).toBe(false);
  });
});

// 224 of 4,667 recruiting trials read as having no exclusion section, so every
// check of that section passed them, and cards showed one run-on list. 158 had
// one under a heading written differently (Muse test, 2026-11-06: NCT05639972).
describe('section headings as registries actually write them', () => {
  const kinds = (raw: string) => parseCriteria(raw).map((section) => section.kind);

  it.each([
    'Exclusion Criteria: Subjects who meet any of the following are excluded:', // NCT05639972
    'Exclusion Criteria: Poor general health status.', // NCT07854262
    'Key exclusion criteria include but are not limited to:', // NCT07153965
    'Exclusion Criteria for both cohorts:', // NCT07116161
    'Exclusion Criteria Assessed During Screening:', // NCT04916990
    'Exclusion criteria (Breast Cancer Group)', // NCT06395506
    'Patient (Recipient) Exclusion Criteria:', // NCT05502913
    'Phase 1 Education Arm Exclusion Criteria:', // NCT07781774
    'Master Exclusion Criteria applicable to all sub studies:', // NCT06219941
    'Major Exclusion Criteria:', // NCT07317505
    '4.2 Exclusion Criteria', // NCT04969315
    '2\\. Exclusion criteria:', // NCT07245316
    '* Exclusion Criteria:', // NCT07205276
    '\\*\\*Exclusion Criteria:\\*\\*', // NCT07058948
    'Exclusion:', // NCT07670754
    'Exclusion', // NCT07279454
  ])('reads %s', (heading) => {
    expect(kinds(`Inclusion Criteria:\n\n* Age 18 or older\n\n${heading}\n\n* Pregnancy`)).toEqual(['inclusion', 'exclusion']);
  });

  it('keeps the text after a heading on the same line', () => {
    const sections = parseCriteria('Inclusion Criteria:\n\n* Adult\n\nExclusion Criteria: Poor general health status.\n\n* Pregnancy');
    expect(sections[1]?.items).toEqual(['Poor general health status.', 'Pregnancy']);
  });

  it.each([
    'Exclusion of other cancers by imaging is required',
    'Patients meeting any exclusion criteria will not be enrolled',
    'No inclusion criteria are waived for this study.',
  ])('does not take a criterion for a heading: %s', (line) => {
    expect(kinds(`Inclusion Criteria:\n\n* ${line}\n* Adult`)).toEqual(['inclusion']);
  });
});
