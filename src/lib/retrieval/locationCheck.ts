/**
 * Whether the typed location can be placed, checked on the form before a
 * search runs (Megan's beta feedback, 2026-10-14). She typed "6966z" on
 * purpose: the search ran, and the only sign was an amber box on the results
 * page, easy to miss when going quickly, with no distances and no "near you".
 *
 * The same on-device lookups the search itself uses (proximity.ts
 * resolveLocation), so the form and the results never disagree: the bundled
 * US ZIP/city table, or the country's city table. Nothing is sent anywhere.
 * When a table cannot load, the check says "unchecked" and never blocks.
 */

import type { PatientProfile } from '@/types';
import { geocodeCity, loadCityTable } from './cityGeocode';
import { placeOptions, suggestLocation } from './citySuggest';
import { resolvePatientLocation } from './geo';
import { geocodeFromTable, loadZipTable } from './zipGeocode';

export type LocationCheck =
  /** Placed: the search will have distances. */
  | { kind: 'ok' }
  /** A name several places share ("Springfield"): ask which. */
  | { kind: 'choose'; options: string[] }
  /** Not found; a near spelling when there is exactly one. */
  | { kind: 'unknown'; suggestion: string | null }
  /** No table to check against (offline, unsupported country). */
  | { kind: 'unchecked' };

export async function checkLocation(
  countryCode: PatientProfile['countryCode'],
  locationText: string,
): Promise<LocationCheck> {
  const text = locationText.trim();
  if (!text) return { kind: 'unchecked' };

  try {
    if (countryCode === 'US') await loadZipTable();
    else if (/^[A-Z]{2}$/.test(countryCode)) await loadCityTable(countryCode);
    else return { kind: 'unchecked' };
  } catch {
    return { kind: 'unchecked' };
  }

  const options = await placeOptions(countryCode, text);
  if (options.length >= 2) return { kind: 'choose', options };

  const coords =
    countryCode === 'US'
      ? await geocodeFromTable(text, resolvePatientLocation(text, [], { countryCode }).state)
      : await geocodeCity(countryCode, text);
  if (coords) return { kind: 'ok' };

  return { kind: 'unknown', suggestion: await suggestLocation(countryCode, text) };
}
