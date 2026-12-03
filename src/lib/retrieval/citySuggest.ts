/**
 * "Did you mean Melbourne?" for a city the geocoders could not place.
 *
 * Found from a real search (Connor, 2026-10-06): the Australian sample with
 * "Melborne" typed as the city got no coordinate, so every distance was blank
 * and the only hint was "Check the city or ZIP code you entered."
 *
 * Blank beats wrong: this never corrects anything by itself. It offers one
 * suggestion, which the patient has to accept, and only when exactly one
 * place is the closest spelling and that spelling actually resolves (so a
 * misspelled "Richmond", which exists in four Canadian provinces, gets no
 * suggestion rather than a guess). Matched on device against the same
 * offline tables as cityGeocode.ts / zipGeocode.ts; nothing is sent anywhere.
 */

import { loadCityTable, matchCity, type CityRow } from './cityGeocode';
import { geocodeFromTable, loadZipTable, type ZipRow } from './zipGeocode';
import { normalizeToken } from './geo';

/** Lowercase, accents removed, punctuation to spaces (as cityGeocode's fold). */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Typos allowed: none under 5 letters (too many short names are one letter
 *  apart), one up to 8, two from 9. "melborne" -> "melbourne" is one. */
function allowedEdits(length: number): number {
  if (length < 5) return 0;
  return length < 9 ? 1 : 2;
}

/** Optimal string alignment distance (Levenshtein plus adjacent swaps), or
 *  max + 1 as soon as it is clearly over `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    rows.push([i]);
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        rows[0]![j] = j;
        continue;
      }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, rows[i - 2]![j - 2]! + 1);
      }
      rows[i]![j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (i > 0 && rowMin > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

/** The typed city (before any comma) and whatever followed it. */
function splitCity(text: string): { city: string; rest: string } {
  const comma = text.indexOf(',');
  return comma === -1
    ? { city: text.trim(), rest: '' }
    : { city: text.slice(0, comma).trim(), rest: text.slice(comma) };
}

/**
 * The closest names to `typed`, keyed by the folded name so the same name in
 * several rows counts once. Empty unless something is within the allowed
 * number of edits; more than one key means a tie, which gets no suggestion.
 */
function closest<T>(typed: string, items: Iterable<[folded: string, item: T]>): Map<string, T> {
  const max = allowedEdits(typed.length);
  let best = max + 1;
  const found = new Map<string, T>();
  if (max === 0) return found;
  for (const [folded, item] of items) {
    if (folded === typed) return new Map(); // spelled right; the problem is something else
    const d = editDistance(typed, folded, Math.min(best, max));
    if (d > max || d > best) continue;
    if (d < best) {
      best = d;
      found.clear();
    }
    if (!found.has(folded)) found.set(folded, item);
  }
  return found;
}

/** Outside the US: suggestion from that country's GeoNames table. */
export function suggestFromCityRows(rows: CityRow[], text: string, countryCode: string): string | null {
  const { city, rest } = splitCity(text);
  const typed = fold(city);
  if (!typed) return null;
  function* names(): Generator<[string, string]> {
    for (const row of rows) {
      yield [fold(row[0]), row[0]];
      if (row[1]) yield [fold(row[1]), row[1]];
    }
  }
  const found = closest(typed, names());
  if (found.size !== 1) return null;
  const suggestion = `${[...found.values()][0]}${rest}`;
  return matchCity(rows, suggestion, countryCode) ? suggestion : null;
}

/** US: suggestion from the ZIP/city table, as "City, State" so it resolves
 *  without guessing a state. A name in several states is a tie. */
export async function suggestFromZipRows(rows: ZipRow[], text: string): Promise<string | null> {
  const { city } = splitCity(text);
  const typed = fold(city);
  if (!typed || /\d/.test(typed)) return null;
  function* places(): Generator<[string, string]> {
    for (const [, name, state] of rows) yield [fold(name), `${name}|${state}`];
  }
  // Key by name+state here: the same name in two states is two places.
  const max = allowedEdits(typed.length);
  let best = max + 1;
  const found = new Set<string>();
  for (const [folded, place] of places()) {
    if (folded === typed) return null;
    const d = editDistance(typed, folded, Math.min(best, max));
    if (d > max || d > best) continue;
    if (d < best) {
      best = d;
      found.clear();
    }
    found.add(`${folded}|${normalizeToken(place.split('|')[1]!)}|${place}`);
  }
  if (max === 0 || found.size !== 1) return null;
  const [name, state] = [...found][0]!.split('|').slice(2);
  const suggestion = `${name}, ${state}`;
  return (await geocodeFromTable(suggestion, state!)) ? suggestion : null;
}

/** How many "Which one?" choices to offer at most. */
const MAX_OPTIONS = 4;

/**
 * "There's more than one Springfield. Which one?" A city name that is spelled
 * right but belongs to places in different states or provinces gets no
 * coordinate (blank beats wrong), so offer the places to pick from instead.
 * Biggest first: population outside the US; in the US, where the table has
 * none, the number of ZIP codes (Springfield, Illinois has 35, Springfield,
 * Maine 1). Every option is checked to resolve on its own.
 */
export function placeOptionsFromCityRows(rows: CityRow[], text: string, countryCode: string): string[] {
  const { city } = splitCity(text);
  const typed = fold(city);
  if (!typed || text.includes(',')) return []; // a region was given; not ambiguous by name
  const byRegion = new Map<string, { name: string; population: number }>();
  for (const row of rows) {
    if (fold(row[0]) !== typed && fold(row[1]) !== typed) continue;
    const seen = byRegion.get(row[2]);
    if (!seen || row[5] > seen.population) byRegion.set(row[2], { name: row[0], population: row[5] });
  }
  if (byRegion.size < 2) return [];
  return [...byRegion.entries()]
    .sort((a, b) => b[1].population - a[1].population)
    .map(([region, { name }]) => `${name}, ${region}`)
    .filter((option) => matchCity(rows, option, countryCode) !== null)
    .slice(0, MAX_OPTIONS);
}

export async function placeOptionsFromZipRows(rows: ZipRow[], text: string): Promise<string[]> {
  const { city } = splitCity(text);
  const typed = fold(city);
  if (!typed || /\d/.test(typed) || text.includes(',')) return [];
  const byState = new Map<string, { name: string; zips: number }>();
  for (const [, name, state] of rows) {
    if (fold(name) !== typed) continue;
    const seen = byState.get(state);
    byState.set(state, { name, zips: (seen?.zips ?? 0) + 1 });
  }
  if (byState.size < 2) return [];
  const ranked = [...byState.entries()]
    .sort((a, b) => b[1].zips - a[1].zips)
    .map(([state, { name }]) => ({ state, option: `${name}, ${state}` }))
    .slice(0, MAX_OPTIONS);
  const checked = await Promise.all(ranked.map(async ({ state, option }) => ((await geocodeFromTable(option, state)) ? option : null)));
  return checked.filter((option): option is string => option !== null);
}

/** Choices for a city name shared by several places; empty when there's no
 *  such ambiguity (or the table can't load). */
export async function placeOptions(countryCode: string, text: string): Promise<string[]> {
  try {
    if (countryCode === 'US') return await placeOptionsFromZipRows(await loadZipTable(), text);
    if (!/^[A-Z]{2}$/.test(countryCode)) return [];
    return placeOptionsFromCityRows(await loadCityTable(countryCode), text, countryCode);
  } catch {
    return [];
  }
}

/** Null when there is no single clear suggestion, or the table can't load. */
export async function suggestLocation(countryCode: string, text: string): Promise<string | null> {
  try {
    if (countryCode === 'US') return await suggestFromZipRows(await loadZipTable(), text);
    if (!/^[A-Z]{2}$/.test(countryCode)) return null;
    return suggestFromCityRows(await loadCityTable(countryCode), text, countryCode);
  } catch {
    return null;
  }
}
