/**
 * "Did you mean ...?" against the real bundled tables, since the point is
 * what a patient typing a real misspelling gets. Each "no suggestion" case is
 * a place where guessing would be wrong.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CityRow } from './cityGeocode';
import { editDistance, placeOptionsFromCityRows, suggestFromCityRows } from './citySuggest';

const GEO = join(import.meta.dirname, '../../../public/geo');
const table = (cc: string): CityRow[] => JSON.parse(readFileSync(join(GEO, `cities-${cc}.json`), 'utf8'));
const AU = table('au');
const CA = table('ca');

describe('editDistance', () => {
  it('counts one missing letter and one swap as one edit each', () => {
    expect(editDistance('melborne', 'melbourne', 2)).toBe(1);
    expect(editDistance('sydeny', 'sydney', 2)).toBe(1);
  });
});

describe('suggestFromCityRows', () => {
  it('suggests Melbourne for "Melborne" (Connor\'s real search)', () => {
    expect(suggestFromCityRows(AU, 'Melborne', 'AU')).toBe('Melbourne');
  });

  it('keeps what followed the city', () => {
    expect(suggestFromCityRows(AU, 'Melborne, VIC', 'AU')).toBe('Melbourne, VIC');
  });

  it('says nothing when the city is already spelled right', () => {
    expect(suggestFromCityRows(AU, 'Melbourne', 'AU')).toBeNull();
  });

  it('says nothing for short names, where one letter off is a different town', () => {
    expect(suggestFromCityRows(AU, 'Pert', 'AU')).toBeNull();
  });

  it('says nothing when the fix would still be ambiguous (Richmond is in four provinces)', () => {
    expect(suggestFromCityRows(CA, 'Richmnd', 'CA')).toBeNull();
  });

  it('says nothing for text that is nowhere near a city', () => {
    expect(suggestFromCityRows(AU, 'qwertyuiop', 'AU')).toBeNull();
  });
});

describe('suggestFromZipRows (US)', () => {
  const US = readFileSync(join(GEO, 'us-zips.json'), 'utf8');

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => JSON.parse(US) }) as Response));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('suggests "Chicago, Illinois" for "Chicagoo"', async () => {
    const { suggestLocation } = await import('./citySuggest');
    expect(await suggestLocation('US', 'Chicagoo')).toBe('Chicago, Illinois');
  });

  it('says nothing when the name is in many states (Springfield)', async () => {
    const { suggestLocation } = await import('./citySuggest');
    expect(await suggestLocation('US', 'Springfeld')).toBeNull();
  });

  it('says nothing for a ZIP code', async () => {
    const { suggestLocation } = await import('./citySuggest');
    expect(await suggestLocation('US', '60699')).toBeNull();
  });
});

describe('placeOptionsFromCityRows ("Which one?")', () => {
  it('offers each province for a name shared across Canada, biggest first', () => {
    expect(placeOptionsFromCityRows(CA, 'Richmond', 'CA')).toEqual([
      'Richmond, British Columbia', 'Richmond, Alberta', 'Richmond, Ontario', 'Richmond, Quebec',
    ]);
  });

  it('offers nothing for a name that is one place, or when a region was typed', () => {
    expect(placeOptionsFromCityRows(AU, 'Melbourne', 'AU')).toEqual([]);
    expect(placeOptionsFromCityRows(CA, 'Richmond, BC', 'CA')).toEqual([]);
  });
});

describe('placeOptions (US)', () => {
  const US = readFileSync(join(GEO, 'us-zips.json'), 'utf8');
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => JSON.parse(US) }) as Response));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('offers the four biggest Springfields by number of ZIP codes', async () => {
    const { placeOptions } = await import('./citySuggest');
    expect(await placeOptions('US', 'Springfield')).toEqual([
      'Springfield, Illinois', 'Springfield, Massachusetts', 'Springfield, Missouri', 'Springfield, Virginia',
    ]);
  });

  it('offers nothing for Bainbridge Island (one place) or a typed state', async () => {
    const { placeOptions } = await import('./citySuggest');
    expect(await placeOptions('US', 'Bainbridge Island')).toEqual([]);
    expect(await placeOptions('US', 'Springfield, IL')).toEqual([]);
  });
});
