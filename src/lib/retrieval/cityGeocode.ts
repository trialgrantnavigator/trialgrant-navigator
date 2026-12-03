/**
 * Patient geocoding outside the US, from bundled offline city tables
 * (public/geo/cities-<cc>.json, built by scripts/buildCityTables.mjs from
 * GeoNames, CC BY 4.0). Same privacy stance as zipGeocode.ts: the table is a
 * static file the app downloads; the patient's location text is matched on
 * the device and never sent anywhere.
 *
 * Found from a real search (Connor, "Whistler, CA", 2026-10-02): outside the
 * US the only way to place a patient was a retrieved trial site in their own
 * town, so anywhere without one got "Distances could not be worked out".
 *
 * Blank beats wrong, as in geo.ts: a town name shared by places far apart
 * ("Richmond" is in British Columbia, Ontario, Quebec, and Alberta) only
 * resolves when the patient named the province or state, or when every
 * same-named place is close together. Otherwise this returns null rather
 * than pick one and put every mile figure on the page in the wrong place.
 */

import { distanceMiles, type LatLon } from './geo';

/** [name, asciiName ('' when the same), region, lat, lon, population], largest first. */
export type CityRow = [string, string, string, number, number, number];

/** Province/state abbreviations people commonly type, by country. */
export const REGION_CODES: Record<string, Record<string, string>> = {
  CA: {
    AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
    NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories',
    NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec',
    SK: 'Saskatchewan', YT: 'Yukon',
  },
  AU: {
    NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia',
    SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory',
    NT: 'Northern Territory',
  },
};

/** Same-named places all within this distance count as one place. */
const SAME_PLACE_MILES = 50;

/** Lowercase, accents removed, punctuation to spaces: "München" → "munchen". */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function words(value: string): string[] {
  return fold(value).split(' ').filter(Boolean);
}

/** The region the patient named, in full or (CA, AU) as a last-word code. */
function namedRegion(text: string, countryCode: string, rows: CityRow[]): string | null {
  const tokens = new Set(words(text));
  const regionNames = [...new Set(rows.map((row) => row[2]).filter(Boolean))];
  const full = regionNames
    .filter((name) => words(name).every((part) => tokens.has(part)))
    .sort((a, b) => words(b).length - words(a).length)[0];
  if (full) return full;
  const code = /(?:^|[\s,])([A-Za-z]{2,3})\.?\s*$/.exec(text)?.[1]?.toUpperCase();
  return (code && REGION_CODES[countryCode]?.[code]) ?? null;
}

/** Pure matching step, separated from loading so it can be tested directly. */
export function matchCity(rows: CityRow[], text: string, countryCode: string): LatLon | null {
  const tokens = new Set(words(text));
  if (tokens.size === 0) return null;
  const region = namedRegion(text, countryCode, rows);
  // The words that named the province don't also count as a city name:
  // "Richmond, Quebec" used to match Quebec City as well as Richmond and,
  // the two being far apart, resolve to nothing (found 2026-10-06; "QC"
  // worked). Falls back to every word, so "Quebec City" itself still works.
  if (region) {
    const regionWords = new Set(words(region));
    const cityTokens = new Set([...tokens].filter((token) => !regionWords.has(token)));
    if (cityTokens.size > 0 && cityTokens.size < tokens.size) {
      const withoutRegion = bestMatch(rows, cityTokens, region);
      if (withoutRegion.length > 0) return resolve(withoutRegion);
    }
  }
  return resolve(bestMatch(rows, tokens, region));
}

function resolve(best: CityRow[]): LatLon | null {
  const top = best[0]; // rows are largest-first, so this is the biggest match
  if (!top) return null;
  const topCoords = { lat: top[3], lon: top[4] };
  const spread = best.every((row) => distanceMiles(topCoords, { lat: row[3], lon: row[4] }) <= SAME_PLACE_MILES);
  return spread ? topCoords : null;
}

/** Rows whose name is made of the typed words, most specific name only. */
function bestMatch(rows: CityRow[], tokens: Set<string>, region: string | null): CityRow[] {
  let best: CityRow[] = [];
  let bestLength = 0;
  for (const row of rows) {
    if (region && row[2] !== region) continue;
    const nameWords = [words(row[0]), row[1] ? words(row[1]) : []].find(
      (candidate) => candidate.length > 0 && candidate.join('').length >= 3 && candidate.every((w) => tokens.has(w)),
    );
    if (!nameWords) continue;
    // The most specific name wins: "Newcastle upon Tyne" over "Newcastle".
    if (nameWords.length > bestLength) {
      best = [row];
      bestLength = nameWords.length;
    } else if (nameWords.length === bestLength) {
      best.push(row);
    }
  }
  return best;
}

/** Bump when the tables are rebuilt. Part of the URL, so a CDN or browser
 *  copy of an older table, or of the HTML fallback a request can get while a
 *  deploy is still switching over (seen on a preview, 2026-10-02; /geo/ is
 *  cached for a day), is never reused. */
const TABLE_VERSION = '2026-10-02';

const tables = new Map<string, Promise<CityRow[]>>();

export function loadCityTable(countryCode: string): Promise<CityRow[]> {
  const key = countryCode.toLowerCase();
  let table = tables.get(key);
  if (!table) {
    table = fetch(`/geo/cities-${key}.json?v=${TABLE_VERSION}`).then((res) => {
      if (!res.ok) throw new Error(`cities-${key}.json: ${res.status}`);
      return res.json() as Promise<CityRow[]>;
    });
    // Don't cache a failure; a later search may succeed.
    table.catch(() => tables.delete(key));
    tables.set(key, table);
  }
  return table;
}

/** Null when the country has no table, it fails to load, or nothing matches safely. */
export async function geocodeCity(countryCode: string, locationText: string): Promise<LatLon | null> {
  if (!/^[A-Z]{2}$/.test(countryCode) || countryCode === 'US') return null;
  try {
    return matchCity(await loadCityTable(countryCode), locationText, countryCode);
  } catch {
    return null;
  }
}
