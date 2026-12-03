import { describe, expect, it } from 'vitest';
import { matchCity, type CityRow } from './cityGeocode';

// Rows copied from the real GeoNames-built tables (largest first, as built).
const CANADA: CityRow[] = [
  ['Toronto', '', 'Ontario', 43.7064, -79.3986, 2600000],
  ['Vancouver', '', 'British Columbia', 49.2497, -123.1193, 600000],
  ['London', '', 'Ontario', 42.9834, -81.233, 422324],
  ['Richmond', '', 'British Columbia', 49.17, -123.1368, 209937],
  ['Whistler', '', 'British Columbia', 50.1182, -122.954, 8713],
  ['Richmond', '', 'Alberta', 51.0306, -114.1139, 5250],
  ['Richmond', '', 'Ontario', 45.1834, -75.8327, 4055],
  ['Richmond', '', 'Quebec', 45.6668, -72.1491, 3232],
];
const UK: CityRow[] = [
  ['Newcastle upon Tyne', '', 'England', 54.9733, -1.614, 192382],
  ['Newcastle', '', 'Northern Ireland', 54.2167, -5.8833, 7444],
];
const GERMANY: CityRow[] = [['München', 'Muenchen', 'Bavaria', 48.1374, 11.5755, 1260391]];

describe('matchCity', () => {
  it('places Whistler, the search that found this gap, including written "Whistler, CA"', () => {
    expect(matchCity(CANADA, 'Whistler, CA', 'CA')).toEqual({ lat: 50.1182, lon: -122.954 });
    expect(matchCity(CANADA, 'whistler bc', 'CA')).toEqual({ lat: 50.1182, lon: -122.954 });
  });

  it('leaves a same-named town blank unless the province is given (blank beats wrong)', () => {
    expect(matchCity(CANADA, 'Richmond', 'CA')).toBeNull();
    expect(matchCity(CANADA, 'Richmond, BC', 'CA')).toEqual({ lat: 49.17, lon: -123.1368 });
    expect(matchCity(CANADA, 'Richmond, Quebec', 'CA')).toEqual({ lat: 45.6668, lon: -72.1491 });
  });

  it('prefers the most specific name', () => {
    expect(matchCity(UK, 'Newcastle upon Tyne', 'GB')).toEqual({ lat: 54.9733, lon: -1.614 });
  });

  it('matches with or without accents', () => {
    expect(matchCity(GERMANY, 'München', 'DE')).toEqual({ lat: 48.1374, lon: 11.5755 });
    expect(matchCity(GERMANY, 'Munchen', 'DE')).toEqual({ lat: 48.1374, lon: 11.5755 });
  });

  it('returns null when nothing matches', () => {
    expect(matchCity(CANADA, 'Springfield', 'CA')).toBeNull();
    expect(matchCity(CANADA, '', 'CA')).toBeNull();
  });
});

describe('matchCity: a province named in full', () => {
  // Real rows from cities-ca.json. "Quebec" is both the province and (ascii)
  // Quebec City's name, so "Richmond, Quebec" used to match both and give up.
  const ROWS: CityRow[] = [
    ['Québec', 'Quebec', 'Quebec', 46.8123, -71.2145, 528595],
    ['Richmond', '', 'British Columbia', 49.17, -123.1368, 209937],
    ['Richmond', '', 'Quebec', 45.6668, -72.1491, 3232],
  ];

  it('places "Richmond, Quebec" the same as "Richmond, QC"', () => {
    expect(matchCity(ROWS, 'Richmond, Quebec', 'CA')).toEqual({ lat: 45.6668, lon: -72.1491 });
    expect(matchCity(ROWS, 'Richmond, QC', 'CA')).toEqual({ lat: 45.6668, lon: -72.1491 });
  });

  it('still places Quebec City itself', () => {
    expect(matchCity(ROWS, 'Quebec City', 'CA')).toEqual({ lat: 46.8123, lon: -71.2145 });
    expect(matchCity(ROWS, 'Quebec', 'CA')).toEqual({ lat: 46.8123, lon: -71.2145 });
  });
});

