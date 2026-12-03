/**
 * Fills the Location field from where a short description says the patient
 * lives (extract.ts extractLocationMention), matched on the device against
 * the same bundled tables as the form's own check. Nothing is sent anywhere.
 *
 * Blank beats wrong, and more sharply here: a blank Location only makes the
 * patient type it (Find Trials waits for it), while a wrong one quietly moves
 * every distance on the page. Being in a table is not enough. "Florida" and
 * "Maine" are towns in New York, "Canada" is one in Kentucky, "Sydney" is one
 * in Florida, and "Nancy" and "Duke" are places too. So:
 *
 * - The whole name has to be a place, not some of its words: the geocoders
 *   read "Lake Michigan" as the town of Michigan, ND.
 * - A name several states share stays blank, as checkLocation would ask
 *   ("Springfield", and also "Houston" or "Boston"); the patient picks.
 * - With no state, the place must be big enough that the bare name means it:
 *   a real town with one ZIP code is 13,603 of the 14,556 single-state names,
 *   and those are where the collisions above live.
 * - Every answer must pass checkLocation, so the form never rejects what it
 *   was filled with.
 */

import { COUNTRIES } from '@/data/countries';
import { extractCountry } from '@/lib/redaction/extract';
import { fold, loadCityTable, REGION_CODES, type CityRow } from './cityGeocode';
import { normalizeToken, stateFromUsCode, US_STATE_NAMES } from './geo';
import { checkLocation } from './locationCheck';
import { loadZipTable, type ZipRow } from './zipGeocode';

const MIN_ZIPS_WITHOUT_STATE = 3;
const MIN_POPULATION_WITHOUT_REGION = 5000;

/** A US city that shares its name with a place of 50,000+ people in another
 *  country the site serves: with no country in the text, "Vancouver" is as
 *  likely British Columbia. placeFromText.test.ts re-derives this list from
 *  the tables, so a rebuild cannot leave it stale. */
export const SHARED_WITH_A_CITY_ABROAD = ['vancouver', 'oviedo', 'niagara falls', 'woburn'];
/** The one such name found outside the tables (checked against 230 big
 *  world cities, 2026-11-06). */
const CAPITAL_ABROAD = 'panama city';

/** The first word of something that is not "town, state", though Southeastern,
 *  PA, West, TX, Central, SC, Lake, MI and George, WA are all real: "I live in
 *  Southeastern Pennsylvania", "East Texas", "on Lake Michigan", and George
 *  Washington, a hospital (found in the sweep of real trial sites). */
const NOT_THE_TOWN = /^(?:(?:north|south|east|west)(?:ern|east|west|eastern|western)?|central|upstate|downstate|rural|lake|mount|port|fort|river|bay|island|george)$/;

const US_NAMES = /^(?:USA?|America|United States)$/;
const NEW_YORK_CITY = /^(?:NYC|New York City)$/;

interface Reading {
  city: string;
  region: string | null;
}

/** "Chicago, IL" reads one way; "Chicago IL" has to be tried with the last
 *  words as a state, since "Salt Lake City" must not lose its "City". */
function readings(mention: string): Reading[] {
  const [head, region] = mention.split(/,\s*/) as [string, string | undefined];
  if (region) return [{ city: head, region: region.replace(/\.$/, '') }];
  const words = head.split(' ');
  const options: Reading[] = [{ city: head, region: null }];
  for (let k = 1; k <= 3 && k < words.length; k++) {
    options.push({ city: words.slice(0, -k).join(' '), region: words.slice(-k).join(' ') });
  }
  return options;
}

function usState(region: string): string | null {
  const name = US_STATE_NAMES.find((state) => normalizeToken(state) === normalizeToken(region));
  return name ?? stateFromUsCode(region.replace(/\./g, ''));
}

function fromZipRows(rows: ZipRow[], { city, region }: Reading, countryNamed: boolean): string | null {
  if (NEW_YORK_CITY.test(city)) return 'New York, New York';
  const key = normalizeToken(city);
  if (NOT_THE_TOWN.test(key)) return null;
  const same = rows.filter((row) => normalizeToken(row[1]) === key);
  const first = same[0];
  if (!first) return null;

  if (region && !US_NAMES.test(region.replace(/\./g, ''))) {
    const state = usState(region);
    const row = state ? same.find((candidate) => candidate[2] === state) : undefined;
    return row ? `${row[1]}, ${row[2]}` : null;
  }
  if (new Set(same.map((row) => row[2])).size !== 1) return null;
  if (same.length < MIN_ZIPS_WITHOUT_STATE) return null;
  if (US_STATE_NAMES.some((state) => normalizeToken(state) === key)) return null;
  if (!countryNamed && (SHARED_WITH_A_CITY_ABROAD.includes(key) || key === CAPITAL_ABROAD)) return null;
  return `${first[1]}, ${first[2]}`;
}

function fromCityRows(rows: CityRow[], { city, region }: Reading, countryCode: string): string | null {
  const key = fold(city);
  const same = rows.filter((row) => fold(row[0]) === key || fold(row[1]) === key);
  const first = same[0]; // largest first
  if (!first) return null;
  const countryName = COUNTRIES.find(([, code]) => code === countryCode)?.[0];
  if (region && extractCountry(region) !== countryName) {
    const named = fold(REGION_CODES[countryCode]?.[region.toUpperCase()] ?? region);
    const row = same.find((candidate) => fold(candidate[2]) === named);
    return row ? `${row[0]}, ${row[2]}` : null;
  }
  if (new Set(same.map((row) => row[2])).size !== 1 || first[5] < MIN_POPULATION_WITHOUT_REGION) return null;
  return [first[0], first[2]].filter(Boolean).join(', ');
}

/**
 * The form-ready place for a mention, or null. `countryNamed` is whether the
 * text itself named the country; if not, countryCode is only what the form
 * happens to be set to, which is the United States by default.
 */
export async function placeFromMention(mention: string, countryCode: string, countryNamed: boolean): Promise<string | null> {
  const places = new Set<string>();
  try {
    for (const reading of readings(mention)) {
      const place =
        countryCode === 'US'
          ? fromZipRows(await loadZipTable(), reading, countryNamed || US_NAMES.test(reading.region?.replace(/\./g, '') ?? ''))
          : /^[A-Z]{2}$/.test(countryCode) && !(reading.region && US_NAMES.test(reading.region.replace(/\./g, '')))
            ? fromCityRows(await loadCityTable(countryCode), reading, countryCode)
            : null;
      if (place) places.add(place);
    }
  } catch {
    return null; // no table: the patient types it, as before
  }
  const [place, ...others] = [...places];
  if (!place || others.length > 0) return null;
  return (await checkLocation(countryCode, place)).kind === 'ok' ? place : null;
}
