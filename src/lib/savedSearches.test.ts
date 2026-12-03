import { describe, expect, it } from 'vitest';
import type { PatientProfile } from '@/types';
import {
  MAX_SAVED,
  STORAGE_KEY,
  deleteSaved,
  loadSaved,
  markRun,
  newSince,
  saveSearch,
  savedLabel,
} from './savedSearches';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k]! : null),
    setItem: (k: string, v: string) => { data[k] = v; },
  };
}

const PROFILE: PatientProfile = {
  relationship: 'self', age: 60, biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma', cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D', 'TP53 R273H', 'MSS'], priorTherapyLines: 1, priorTreatments: 'FOLFIRINOX',
  country: 'United States', countryCode: 'US', locationText: 'Bloomington, Indiana',
  travelWillingness: 'willing_with_grant', language: 'en',
};

describe('saved searches', () => {
  it('round-trips a saved search', () => {
    const store = memoryStorage();
    const saved = saveSearch(PROFILE, ['NCT1', 'NCT2'], store);
    expect(saved).not.toBeNull();
    expect(loadSaved(store)).toEqual([saved]);
  });

  it('stores the structured profile only — there is no field for report text', () => {
    const store = memoryStorage();
    saveSearch(PROFILE, [], store);
    const raw = JSON.parse(store.data[STORAGE_KEY]!)[0];
    expect(Object.keys(raw).sort()).toEqual(['id', 'lastRunAt', 'profile', 'savedAt', 'seenTrialIds']);
  });

  it('keeps the newest first and caps the list', () => {
    const store = memoryStorage();
    for (let i = 0; i < MAX_SAVED + 3; i++) {
      saveSearch({ ...PROFILE, cancerType: `Type ${i}` }, [], store, new Date(2026, 0, i + 1));
    }
    const list = loadSaved(store);
    expect(list).toHaveLength(MAX_SAVED);
    expect(list[0]?.profile.cancerType).toBe(`Type ${MAX_SAVED + 2}`);
  });

  it('marks which trials are new since the last run, then remembers this run', () => {
    const store = memoryStorage();
    const saved = saveSearch(PROFILE, ['NCT1', 'NCT2'], store)!;
    expect([...newSince(saved, ['NCT1', 'NCT2', 'NCT3'])]).toEqual(['NCT3']);

    markRun(saved.id, ['NCT1', 'NCT2', 'NCT3'], store);
    const updated = loadSaved(store)[0]!;
    expect([...newSince(updated, ['NCT1', 'NCT2', 'NCT3'])]).toEqual([]);
  });

  it('deletes one search and leaves the rest', () => {
    const store = memoryStorage();
    const a = saveSearch(PROFILE, [], store)!;
    const b = saveSearch({ ...PROFILE, cancerType: 'Other' }, [], store)!;
    deleteSaved(a.id, store);
    expect(loadSaved(store).map((s) => s.id)).toEqual([b.id]);
  });

  it('switches off quietly when storage is unavailable or corrupted', () => {
    expect(loadSaved(null)).toEqual([]);
    expect(saveSearch(PROFILE, [], null)).toBeNull();
    expect(loadSaved(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual([]);
    expect(loadSaved(memoryStorage({ [STORAGE_KEY]: '[{"id":1}]' }))).toEqual([]);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadSaved(throwing)).toEqual([]);
    expect(saveSearch(PROFILE, [], throwing)).toBeNull();
  });

  it('labels a search by what and where, never by who', () => {
    expect(savedLabel(PROFILE)).toBe('Pancreatic Ductal Adenocarcinoma · KRAS G12D, TP53 R273H · Bloomington, Indiana');
  });
});
