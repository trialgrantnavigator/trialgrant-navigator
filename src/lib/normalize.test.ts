import { describe, expect, it } from 'vitest';
import { SEED_GRANTS } from '@/data/seedGrants';
import { SEED_TRIALS } from '@/data/seedTrials';
import type { SupplementalTrialDoc } from '@/types';
import { normalizeGrant, normalizeSupplementalTrial, toStringList } from './normalize';

function firstTrial(): SupplementalTrialDoc {
  const doc = SEED_TRIALS[0];
  if (!doc) throw new Error('seed trials are empty');
  return doc;
}

describe('toStringList', () => {
  it('passes arrays through, trimmed', () => {
    expect(toStringList([' KRAS G12D ', 'TP53'])).toEqual(['KRAS G12D', 'TP53']);
  });

  it('splits delimited strings on comma, semicolon, and pipe', () => {
    expect(toStringList('KRAS G12D, TP53; MSI-H | HER2')).toEqual([
      'KRAS G12D',
      'TP53',
      'MSI-H',
      'HER2',
    ]);
  });

  it('drops empty segments rather than emitting blank entries', () => {
    expect(toStringList('KRAS G12D,,  ,TP53')).toEqual(['KRAS G12D', 'TP53']);
  });

  it('treats null and undefined as an empty list', () => {
    expect(toStringList(null)).toEqual([]);
    expect(toStringList(undefined)).toEqual([]);
  });
});

describe('normalizeSupplementalTrial', () => {
  it('builds conditions from structured fields only', () => {
    const candidate = normalizeSupplementalTrial(firstTrial());
    expect(candidate.conditions).toContain('Non-Small Cell Lung Cancer');
    expect(candidate.conditions).toContain('NSCLC');
  });

  it('keeps free-text indication and purpose out of conditions', () => {
    const doc = { ...firstTrial(), indication: 'Metastatic breast carcinoma' };
    const candidate = normalizeSupplementalTrial(doc);
    expect(candidate.conditions.join(' ')).not.toContain('breast');
  });

  it('deduplicates conditions when a subtype repeats the cancer type', () => {
    const doc: SupplementalTrialDoc = {
      ...firstTrial(),
      Cancer_type: 'Breast Cancer',
      Subtypes_and_indications: ['Breast Cancer', 'Invasive ductal carcinoma'],
    };
    expect(normalizeSupplementalTrial(doc).conditions).toEqual([
      'Breast Cancer',
      'Invasive ductal carcinoma',
    ]);
  });

  it('falls back to the local trial id when no NCT id exists', () => {
    const doc: SupplementalTrialDoc = { ...firstTrial(), nct_id: null };
    const candidate = normalizeSupplementalTrial(doc);
    expect(candidate.candidateId).toBe(doc.Local_trial_id);
    expect(candidate.nctId).toBeNull();
  });

  it('prefers the NCT id as candidate id when one exists', () => {
    const doc: SupplementalTrialDoc = { ...firstTrial(), nct_id: 'NCT-SYN-9999' };
    expect(normalizeSupplementalTrial(doc).candidateId).toBe('NCT-SYN-9999');
  });

  it('emits no study URL for synthetic records', () => {
    const candidate = normalizeSupplementalTrial(firstTrial());
    expect(candidate.synthetic).toBe(true);
    expect(candidate.studyUrl).toBe('');
  });

  it('builds a registry URL for non-synthetic records', () => {
    const doc: SupplementalTrialDoc = { ...firstTrial(), synthetic: false };
    expect(normalizeSupplementalTrial(doc).studyUrl).toContain('anzctr.org.au');
  });

  it('accepts biomarkers as a delimited string', () => {
    const doc: SupplementalTrialDoc = { ...firstTrial(), biomarkers: 'EGFR L858R; ALK fusion' };
    expect(normalizeSupplementalTrial(doc).biomarkers).toEqual(['EGFR L858R', 'ALK fusion']);
  });

  it('marks the record as coming from the Firestore pool', () => {
    expect(normalizeSupplementalTrial(firstTrial()).source).toBe('firestore_supplemental');
  });
});

describe('normalizeGrant', () => {
  it('maps the documented schema onto the internal shape', () => {
    const doc = SEED_GRANTS[0];
    if (!doc) throw new Error('seed grants are empty');
    const grant = normalizeGrant(doc);
    expect(grant.grantId).toBe(doc.id);
    expect(grant.programName).toBe(doc.program_name);
    expect(grant.maxGrantAmount).toBe(doc.max_grant_amount);
    expect(grant.lastVerified).toBe(doc.last_verified);
    expect(grant.synthetic).toBe(true);
  });
});
