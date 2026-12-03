/**
 * Saved searches, kept only in this browser.
 *
 * Nothing here is ever sent to a server: the app has no account system and
 * no database of searches, and this module does not add one. What is saved is
 * the structured profile the search already used — never the report text,
 * which is not retained anywhere — plus the trial IDs seen last time, so a
 * rerun can say which trials are new. That comparison is the local stand-in
 * for alerts: it tells someone what changed since they last looked without
 * the app needing to know who they are or how to reach them.
 *
 * Saving is opt-in, per search, and one click removes it. Storage can be
 * unavailable (private windows, blocked site data), so every access is
 * guarded and the feature simply switches off rather than breaking a search.
 */

import type { PatientProfile } from '@/types';

export const STORAGE_KEY = 'tgn.savedSearches.v1';
/** Enough for someone tracking a few scenarios; bounds what sits on a shared device. */
export const MAX_SAVED = 10;

export interface SavedSearch {
  id: string;
  savedAt: string;
  lastRunAt: string;
  profile: PatientProfile;
  /** Registry IDs of the trials shown last time this search ran. */
  seenTrialIds: string[];
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isSavedSearch(value: unknown): value is SavedSearch {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.savedAt === 'string' &&
    typeof v.lastRunAt === 'string' &&
    typeof v.profile === 'object' && v.profile !== null &&
    Array.isArray(v.seenTrialIds)
  );
}

export function loadSaved(storage: StorageLike | null = defaultStorage()): SavedSearch[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isSavedSearch) : [];
  } catch {
    return [];
  }
}

function write(list: SavedSearch[], storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Newest first. Returns the stored entry, or null if storage is unavailable. */
export function saveSearch(
  profile: PatientProfile,
  trialIds: string[],
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
): SavedSearch | null {
  const stamp = now.toISOString();
  const entry: SavedSearch = {
    id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: stamp,
    lastRunAt: stamp,
    profile,
    seenTrialIds: [...new Set(trialIds)],
  };
  const list = [entry, ...loadSaved(storage)].slice(0, MAX_SAVED);
  return write(list, storage) ? entry : null;
}

/** Records what this run showed, so the next run compares against it. */
export function markRun(
  id: string,
  trialIds: string[],
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
): void {
  const list = loadSaved(storage).map((s) =>
    s.id === id ? { ...s, lastRunAt: now.toISOString(), seenTrialIds: [...new Set(trialIds)] } : s,
  );
  write(list, storage);
}

export function deleteSaved(id: string, storage: StorageLike | null = defaultStorage()): void {
  write(loadSaved(storage).filter((s) => s.id !== id), storage);
}

/** Trials in this run that the saved search had not seen before. */
export function newSince(saved: SavedSearch, currentIds: string[]): Set<string> {
  const seen = new Set(saved.seenTrialIds);
  return new Set(currentIds.filter((id) => !seen.has(id)));
}

/** A short human label: what and where, never who. */
export function savedLabel(profile: PatientProfile): string {
  return [profile.cancerType, profile.biomarkers.slice(0, 2).join(', '), profile.locationText || profile.country]
    .filter((part) => part.trim().length > 0)
    .join(' · ');
}
