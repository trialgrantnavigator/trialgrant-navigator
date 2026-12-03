/**
 * City names people actually type, placed the way a search places them
 * (proximity.ts: resolvePatientLocation for the state, then the bundled ZIP
 * table), against the real public/geo/us-zips.json. Found 2026-10-14 while
 * comparing beta searches with ClinicalTrials.gov: "St. Louis, MO", a beta
 * sample profile, had no distances.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  const table = JSON.parse(readFileSync(join(__dirname, '../../../public/geo/us-zips.json'), 'utf8'));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => table }) as Response));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function place(text: string) {
  const { resolvePatientLocation } = await import('./geo');
  const { geocodeFromTable } = await import('./zipGeocode');
  const state = resolvePatientLocation(text, [], { countryCode: 'US' }).state;
  return { state, coords: await geocodeFromTable(text, state) };
}

describe('placing typed US cities', () => {
  it.each([
    ['St. Louis, MO', 38.6],
    ['St Louis, MO', 38.6],
    ['St. Paul, MN', 44.9],
    ['St. Petersburg, FL', 27.7],
    ['Ft. Worth, TX', 32.7],
    ['Mt. Pleasant, SC', 32.8],
    ["Coeur d'Alene, ID", 47.7],
    ['Washington, DC', 38.9],
    ['Kansas City, MO', 39.1],
  ])('places %s', async (text, lat) => {
    const { coords } = await place(text);
    expect(coords?.lat).toBeCloseTo(lat, 0);
  });

  it('reads a typed state code over a state name inside the city', async () => {
    expect((await place('Washington, DC')).state).toBe('District of Columbia');
    expect((await place('Kansas City, MO')).state).toBe('Missouri');
  });

  it('still reads a final MT as Montana', async () => {
    const { state, coords } = await place('Helena, MT');
    expect(state).toBe('Montana');
    expect(coords?.lat).toBeCloseTo(46.6, 0);
  });
});
