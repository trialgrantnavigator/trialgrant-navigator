/**
 * Patient geocoding from a bundled, offline US ZIP/city centroid table.
 * Design doc §5.2 privacy stance preserved exactly: no geocoding *service* is
 * called, keyed or otherwise. `public/geo/us-zips.json` is a static file this
 * app already ships — the patient's location text never leaves the device to
 * resolve it, it is matched entirely in memory against a table the app
 * downloaded before any search ran.
 *
 * Source: GeoNames.org postal code data (CC BY 4.0 — https://www.geonames.org),
 * trimmed to ZIP, city, state, and centroid latitude/longitude.
 *
 * This closes the actual gap in `geo.ts`'s pool-anchoring approach: distance
 * math (`distanceMiles`) and site coordinates (from ClinicalTrials.gov) were
 * already real, but the *patient's* coordinate only ever existed by chance,
 * when a retrieved trial happened to have a site in their exact city. A
 * patient anywhere a trial wasn't already recruiting got no coordinate and no
 * miles at all. This table gives (almost) every US ZIP and city a coordinate
 * independent of what got retrieved.
 */

import { distanceMiles, extractUsZip, normalizeToken, type LatLon } from './geo';

export type ZipRow = [zip: string, city: string, state: string, lat: number, lon: number];

let table: Promise<ZipRow[]> | null = null;
let zipIndex: Map<string, LatLon> | null = null;
let cityIndex: Map<string, LatLon> | null = null;

export async function loadZipTable(): Promise<ZipRow[]> {
  if (!table) {
    table = fetch('/geo/us-zips.json')
      .then((res) => {
        if (!res.ok) throw new Error(`us-zips.json: ${res.status}`);
        return res.json() as Promise<ZipRow[]>;
      })
      .catch((err) => {
        table = null; // don't cache a failed fetch — a later search may succeed
        throw err;
      });
  }
  return table;
}

function cityKey(city: string, state: string): string {
  return `${normalizeToken(city)}|${normalizeToken(state)}`;
}

function buildIndexes(rows: ZipRow[]): void {
  zipIndex = new Map();
  cityIndex = new Map();
  for (const [zip, city, state, lat, lon] of rows) {
    zipIndex.set(zip, { lat, lon });
    // First occurrence wins — good enough for a city-level centroid, and
    // deterministic, which is what every other resolver in this app requires.
    const key = cityKey(city, state);
    if (!cityIndex.has(key)) cityIndex.set(key, { lat, lon });
  }
}

/** Same-named places all within this distance count as one place (as in
 *  cityGeocode.ts). */
const SAME_PLACE_MILES = 50;

/**
 * A city typed with no state. Found from a real search (Connor, 2026-10-06):
 * "Bainbridge Island" (and "Seattle") got no coordinate at all, because this
 * used to require a state, which only came from a typed state or a retrieved
 * trial site in that same city. No trial recruits on Bainbridge Island, so
 * no distances, and Seattle trials weren't treated as near.
 *
 * Still never guesses across state lines: the most specific name wins
 * ("Bainbridge Island" over "Bainbridge"), and it resolves only when every
 * place with that name is in one area. "Springfield" or a bare "Bainbridge"
 * (Georgia, Ohio, New York...) stays null.
 */
function cityWithoutState(rows: ZipRow[], tokens: Set<string>): LatLon | null {
  let best: ZipRow[] = [];
  let bestLength = 0;
  for (const row of rows) {
    const cityTokens = normalizeToken(row[1]).split(' ').filter(Boolean);
    if (cityTokens.length === 0 || !cityTokens.every((part) => tokens.has(part))) continue;
    if (cityTokens.length > bestLength) {
      best = [row];
      bestLength = cityTokens.length;
    } else if (cityTokens.length === bestLength) {
      best.push(row);
    }
  }
  const first = best[0];
  if (!first) return null;
  const anchor = { lat: first[3], lon: first[4] };
  const onePlace = best.every((row) => distanceMiles(anchor, { lat: row[3], lon: row[4] }) <= SAME_PLACE_MILES);
  return onePlace ? anchor : null;
}

/**
 * Resolves free-text patient location to a centroid coordinate, entirely from
 * the bundled table. A typed ZIP resolves directly. A typed city resolves
 * against the state when one is known (from a typed ZIP, a typed state name,
 * or the retrieved site pool), and without one only when the name belongs to
 * a single place (`cityWithoutState`); a city name shared across states is
 * never guessed. Returns null, never a guess, when nothing matches safely.
 */
export async function geocodeFromTable(locationText: string, state: string | null): Promise<LatLon | null> {
  const zip = extractUsZip(locationText);

  let rows: ZipRow[];
  try {
    rows = await loadZipTable();
  } catch {
    return null; // offline, or the asset failed to load — degrade to no coordinate
  }
  if (!zipIndex || !cityIndex) buildIndexes(rows);

  if (zip && zipIndex?.has(zip)) return zipIndex.get(zip) ?? null;

  const tokens = new Set(normalizeToken(locationText).split(' ').filter((t) => t.length > 1));
  if (!state) return cityWithoutState(rows, tokens);

  for (const [zipCode, city, rowState] of rows) {
    if (normalizeToken(rowState) !== normalizeToken(state)) continue;
    const cityTokens = normalizeToken(city).split(' ').filter(Boolean);
    if (cityTokens.length > 0 && cityTokens.every((part) => tokens.has(part))) {
      return zipIndex?.get(zipCode) ?? null;
    }
  }
  return null;
}
