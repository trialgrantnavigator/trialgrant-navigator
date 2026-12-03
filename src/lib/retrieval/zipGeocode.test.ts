/**
 * Tests for the bundled ZIP/city geocoder.
 *
 * `fetch` is stubbed with a tiny fixture table rather than the real
 * `public/geo/us-zips.json` — this tests the lookup logic, not the dataset
 * itself, and stays fast and independent of the asset's contents.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FIXTURE = [
  ['47401', 'Bloomington', 'Indiana', 39.1653, -86.5264],
  ['61701', 'Bloomington', 'Illinois', 40.4842, -88.9937],
  ['60661', 'Chicago', 'Illinois', 41.8827, -87.6421],
];

function stubFetchOk(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => FIXTURE }) as Response),
  );
}

beforeEach(() => {
  // Each test gets a clean module-level cache so one test's fetch stub
  // doesn't leak a stale table (or a stale failure) into the next.
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('geocodeFromTable', () => {
  it('resolves a typed ZIP directly', async () => {
    stubFetchOk();
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    expect(await geocode('47401', null)).toEqual({ lat: 39.1653, lon: -86.5264 });
  });

  it('resolves a typed city only against the matching state', async () => {
    stubFetchOk();
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    // The exact same-named-city ambiguity `geo.ts` was fixed for: two
    // different Bloomingtons in the fixture, disambiguated by state.
    expect(await geocode('Bloomington, Indiana', 'Indiana')).toEqual({ lat: 39.1653, lon: -86.5264 });
    expect(await geocode('Bloomington, Illinois', 'Illinois')).toEqual({ lat: 40.4842, lon: -88.9937 });
  });

  it('refuses to guess a city with no state to disambiguate it', async () => {
    stubFetchOk();
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    expect(await geocode('Bloomington', null)).toBeNull();
  });

  it('returns null for a place absent from the table', async () => {
    stubFetchOk();
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    expect(await geocode('Nowhereville, Illinois', 'Illinois')).toBeNull();
  });

  it('degrades to null, not a throw, when the table fails to load', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 }) as Response));
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    await expect(geocode('60661', 'Illinois')).resolves.toBeNull();
  });

  it('fetches the table only once across repeated lookups', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => FIXTURE }) as Response);
    vi.stubGlobal('fetch', fetchSpy);
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    await geocode('47401', null);
    await geocode('60661', null);
    await geocode('Chicago, Illinois', 'Illinois');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('resolves a city with no state when the name is one place (Bainbridge Island)', async () => {
    // Real case (Connor, 2026-10-06): "Bainbridge Island" got no coordinate,
    // so no distances and nothing near Seattle. Real rows from us-zips.json.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [
      ['13733', 'Bainbridge', 'New York', 42.312, -75.4894],
      ['39817', 'Bainbridge', 'Georgia', 30.9381, -84.5934],
      ['98110', 'Bainbridge Island', 'Washington', 47.6478, -122.538],
      ['98101', 'Seattle', 'Washington', 47.6114, -122.3305],
      ['98199', 'Seattle', 'Washington', 47.6511, -122.4008],
    ] }) as Response));
    const { geocodeFromTable: geocode } = await import('./zipGeocode');
    // The most specific name wins over the Bainbridges in other states.
    expect(await geocode('Bainbridge Island', null)).toEqual({ lat: 47.6478, lon: -122.538 });
    expect(await geocode('Seattle', null)).toEqual({ lat: 47.6114, lon: -122.3305 });
    // A bare "Bainbridge" is in several states: still no guess.
    expect(await geocode('Bainbridge', null)).toBeNull();
  });
});
