/**
 * A city name shared by several states, typed with no state, must not borrow
 * a location from a same-named trial site (found 2026-10-06: a bare
 * "Springfield" anchored to Springfield, Illinois). Real US table.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';

const US = readFileSync(join(import.meta.dirname, '../../../public/geo/us-zips.json'), 'utf8');

const profile = (locationText: string) =>
  ({ countryCode: 'US', country: 'United States', locationText }) as PatientProfile;

// One trial with a site in Springfield, Illinois (the registry's city center).
const POOL = [
  { sites: [{ city: 'Springfield', state: 'Illinois', postalCode: '62702', lat: 39.80172, lon: -89.64371 }] },
] as unknown as TrialCandidate[];

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => JSON.parse(US) }) as Response));
});
afterEach(() => vi.unstubAllGlobals());

describe('resolveLocation with a shared city name', () => {
  it('gives a bare "Springfield" no location, even with a Springfield, IL site in the pool', async () => {
    const { resolveLocation } = await import('./proximity');
    expect(await resolveLocation(profile('Springfield'), POOL)).toEqual({ city: null, state: null, coords: null, ambiguous: true });
  });

  it('does not mark the Springfield, IL site as near a bare "Springfield"', async () => {
    const { resolveLocation, tagLocalSites } = await import('./proximity');
    const p = profile('Springfield');
    const tagged = tagLocalSites({ ...POOL[0]!, sites: POOL[0]!.sites.map((s) => ({ ...s, countryCode: 'US', status: 'recruiting' })) } as never, p, await resolveLocation(p, POOL));
    expect(tagged.sites[0]!.isLocalRecruiting).toBe(false);
  });

  it('places "Springfield, Missouri" in Missouri, not at the Illinois site', async () => {
    const { resolveLocation } = await import('./proximity');
    const resolved = await resolveLocation(profile('Springfield, Missouri'), POOL);
    expect(resolved.state).toBe('Missouri');
    expect(resolved.coords?.lat).toBeCloseTo(37.26, 1);
  });

  it('still places a one-place name (Bainbridge Island)', async () => {
    const { resolveLocation } = await import('./proximity');
    expect((await resolveLocation(profile('Bainbridge Island'), POOL)).coords).toEqual({ lat: 47.6478, lon: -122.538 });
  });
});
