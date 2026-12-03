/**
 * "Osimertinib for 18 months, then the cancer grew again" (2026-10-14): a
 * named treatment the cancer grew on is at least one prior line. The report
 * gave no count, so the line-of-therapy check had nothing to go on, and a
 * first-treatment-only trial was the AI's pick. See
 * matching/priorTreatment.test.ts for the rest of that case.
 */

import { describe, expect, it } from 'vitest';
import { BETA_PROFILES } from '@/data/betaProfiles';
import { extractPriorTherapyLines, extractPriorTreatments, extractProgressedOnTreatment } from './extract';

const sample = (id: string) => BETA_PROFILES.find((p) => p.id === id)?.text ?? '';

describe('reading "the cancer grew on <drug>" from a report', () => {
  it('reads it as treated before, without inventing a line count', () => {
    expect(extractProgressedOnTreatment(sample('lung-egfr'))).toBe(true);
    expect(extractPriorTherapyLines(sample('lung-egfr'))).toBeNull();
  });

  it('joins a drug and "progressed" split by a semicolon', () => {
    expect(extractProgressedOnTreatment(sample('breast-hrpos'))).toBe(true);
  });

  it('does not read "came back" as treated in the advanced setting', () => {
    // After surgery and adjuvant treatment, first treatment for metastatic
    // disease may still be next.
    expect(extractProgressedOnTreatment(sample('breast-tnbc-ihc'))).toBe(false);
    expect(extractProgressedOnTreatment(sample('breast-recurrence'))).toBe(false);
  });

  it('does not read "not yet treated with radiation" as never treated', () => {
    // Two years of alectinib read as 0 prior lines.
    expect(extractPriorTherapyLines(sample('lung-brain-mets'))).toBeNull();
    expect(extractProgressedOnTreatment(sample('lung-brain-mets'))).toBe(true);
  });
});

// Muse test, 2026-11-06. Each of these was left out of the form, and so out of
// what the checks and the AI were told.
describe('treatments named in everyday words', () => {
  it('keeps trastuzumab deruxtecan apart from trastuzumab', () => {
    expect(extractPriorTreatments('Prior treatment: trastuzumab, pertuzumab and docetaxel; then trastuzumab deruxtecan.')).toEqual([
      'trastuzumab', 'pertuzumab', 'docetaxel', 'trastuzumab deruxtecan',
    ]);
    expect(extractPriorTreatments('Prior treatment: T-DXd for 8 months.')).toEqual(['trastuzumab deruxtecan']);
    expect(extractPriorTreatments('Prior treatment: Enhertu.')).toEqual(['trastuzumab deruxtecan']);
  });

  it('reads chemotherapy given without a drug name', () => {
    expect(extractPriorTreatments('Prior treatment: pembrolizumab with chemotherapy; cancer progressed.')).toEqual(['pembrolizumab', 'chemotherapy']);
  });

  it('reads chemoradiation as its own treatment', () => {
    expect(extractPriorTreatments('Prior treatment: chemoradiation, then carboplatin and paclitaxel.')).toEqual(['chemoradiation', 'carboplatin', 'paclitaxel']);
  });

  it('does not repeat chemotherapy when the drugs are named', () => {
    expect(extractPriorTreatments('Prior treatment: chemotherapy with FOLFOX.')).toEqual(['FOLFOX']);
  });

  it('skips chemotherapy that was only planned', () => {
    expect(extractPriorTreatments('Prior treatment: osimertinib. Chemotherapy is planned next.')).toEqual(['osimertinib']);
  });
});
