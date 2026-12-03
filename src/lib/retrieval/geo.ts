/**
 * Geographic resolution for site selection and distance. Design doc §5.2, §6 Layer 3.
 *
 * No geocoding service is called. Two reasons: a keyless external geocoder would
 * mean transmitting the patient's location to a third party, which contradicts
 * the privacy claim in §4; and adding a keyed one reintroduces exactly the
 * credential problem §5.2 removed.
 *
 * Instead the patient is anchored from data already in hand — ClinicalTrials.gov
 * returns a `geoPoint` for every site, so a site in the patient's own city gives
 * a usable coordinate for free — with a US ZIP-prefix table as a fallback for
 * state-level matching when only a postcode was typed.
 */

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_MILES = 3958.8;

export function distanceMiles(a: LatLon, b: LatLon): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * US ZIP prefix (first three digits) ranges by state.
 *
 * Deliberately incomplete. Ranges that straddle a state border, or that I could
 * not state with confidence, are omitted entirely rather than approximated — an
 * absent entry falls back to city-name matching, whereas a wrong entry would
 * confidently tag a distant site as local, which is the failure this whole
 * change exists to fix.
 */
const ZIP3_RANGES: Array<[number, number, string]> = [
  [10, 27, 'Massachusetts'],
  [28, 29, 'Rhode Island'],
  [30, 38, 'New Hampshire'],
  [39, 49, 'Maine'],
  [50, 59, 'Vermont'],
  [60, 69, 'Connecticut'],
  [70, 89, 'New Jersey'],
  [100, 149, 'New York'],
  [150, 196, 'Pennsylvania'],
  [197, 199, 'Delaware'],
  [200, 205, 'District of Columbia'],
  [206, 219, 'Maryland'],
  [220, 246, 'Virginia'],
  [247, 268, 'West Virginia'],
  [270, 289, 'North Carolina'],
  [290, 299, 'South Carolina'],
  [300, 319, 'Georgia'],
  [320, 349, 'Florida'],
  [350, 369, 'Alabama'],
  [370, 385, 'Tennessee'],
  [386, 397, 'Mississippi'],
  [400, 427, 'Kentucky'],
  [430, 459, 'Ohio'],
  [460, 479, 'Indiana'],
  [480, 499, 'Michigan'],
  [500, 528, 'Iowa'],
  [530, 549, 'Wisconsin'],
  [550, 567, 'Minnesota'],
  [570, 577, 'South Dakota'],
  [580, 588, 'North Dakota'],
  [590, 599, 'Montana'],
  [600, 629, 'Illinois'],
  [630, 658, 'Missouri'],
  [660, 679, 'Kansas'],
  [680, 693, 'Nebraska'],
  [700, 714, 'Louisiana'],
  [716, 729, 'Arkansas'],
  [730, 749, 'Oklahoma'],
  [750, 799, 'Texas'],
  [800, 816, 'Colorado'],
  [820, 831, 'Wyoming'],
  [832, 838, 'Idaho'],
  [840, 847, 'Utah'],
  [850, 865, 'Arizona'],
  [870, 884, 'New Mexico'],
  [889, 898, 'Nevada'],
  [900, 961, 'California'],
  [967, 968, 'Hawaii'],
  [970, 979, 'Oregon'],
  [980, 994, 'Washington'],
  [995, 999, 'Alaska'],
];

/**
 * Every state name ZIP3_RANGES already maps to, deduplicated. Not a separate
 * list to maintain — reusing this is what lets a typed state name be
 * recognised even when the retrieved candidate pool contains no site in that
 * state at all, which the pool-based fallback below cannot do by itself.
 */
export const US_STATE_NAMES = [...new Set(ZIP3_RANGES.map(([, , name]) => name))];

/** The bare 5-digit ZIP in free text, when there is one — shared so the ZIP
 *  centroid lookup in `zipGeocode.ts` parses text the same way this does. */
export function extractUsZip(text: string): string | null {
  return /\b(\d{5})(?:-\d{4})?\b/.exec(text)?.[1] ?? null;
}

export function stateFromUsZip(text: string): string | null {
  const zip = extractUsZip(text);
  if (!zip) return null;
  const prefix = Number.parseInt(zip.slice(0, 3), 10);
  if (!Number.isFinite(prefix)) return null;
  const found = ZIP3_RANGES.find(([lo, hi]) => prefix >= lo && prefix <= hi);
  return found ? found[2] : null;
}

/** USPS two-letter codes for every state ZIP3_RANGES names. */
const US_STATE_CODES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

/**
 * A two-letter state code written the usual way, as the last word of the
 * location ("Galena, IL", "Galena IL 61036"). Only at the end: two-letter
 * codes are also ordinary words ("in", "or", "me", "hi"), and "Grove City in
 * PA" must read as Pennsylvania, not Indiana. The caller applies this only
 * for US searches, since the same letters are country codes elsewhere
 * ("Vancouver, CA" is Canada, not California).
 */
export function stateFromUsCode(text: string): string | null {
  const code = /(?:^|[\s,])([A-Za-z]{2})\.?(?:\s+\d{5}(?:-\d{4})?)?\s*$/.exec(text)?.[1];
  return code ? (US_STATE_CODES[code.toUpperCase()] ?? null) : null;
}

/**
 * Short forms before a name, written out the way the place tables and most
 * registry sites spell them ("Saint Louis"). Found 2026-10-14: "St. Louis,
 * MO" (a beta sample profile), "St. Paul", "Ft. Worth" and "Mt. Pleasant"
 * could not be placed, so those searches had no distances at all. Only
 * before another word: a final "MT" is Montana.
 */
const SHORT_FORMS: Record<string, string> = { st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' };

export function normalizeToken(value: string): string {
  const words = value
    .toLowerCase()
    // "Coeur d'Alene" is one word to the tables: a space left a one-letter
    // "d" that typed text drops (tokens under two letters are ignored).
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ');
  return words.map((word, i) => (i < words.length - 1 && SHORT_FORMS[word]) || word).join(' ');
}

export interface ResolvedLocation {
  /** City name the patient typed, when one was recognisable. */
  city: string | null;
  /** State, either typed or derived from a US ZIP. */
  state: string | null;
  /** Coordinates, anchored from a known site in the same city. */
  coords: LatLon | null;
  /** The typed name belongs to several places and no state/province was
   *  given ("Springfield"): nothing may be treated as near by name alone. */
  ambiguous?: boolean;
}

export interface SiteLike {
  city: string;
  state: string | null;
  postalCode: string | null;
  coords: LatLon | null;
}

/**
 * Works out where the patient is from their free text plus the sites already
 * retrieved. A site in the same city supplies real coordinates, which is what
 * makes true distance possible without any geocoding call.
 */
export function resolvePatientLocation(
  locationText: string,
  sites: SiteLike[],
  options: { countryCode?: string } = {},
): ResolvedLocation {
  const text = normalizeToken(locationText);
  if (text.length === 0) return { city: null, state: null, coords: null };

  const tokens = new Set(text.split(' ').filter((t) => t.length > 1));

  // Resolved before city matching, not after: a same-named city in a state
  // the patient did not type must not win an anchor just because it appeared
  // first in the retrieved pool. There really is a Bloomington in Illinois,
  // Indiana, and Minnesota — a patient in Bloomington, Indiana was once
  // silently anchored to a trial site's Bloomington, Illinois coordinates,
  // 194 miles away, because this function trusted the city name alone. Every
  // downstream "near you" flag and mile figure inherited the wrong anchor,
  // with nothing in the UI to reveal the mismatch.
  const zipState = stateFromUsZip(locationText);
  // A state name typed in full, checked against every US state directly
  // rather than only against states already present in the retrieved pool —
  // otherwise a search that only retrieved the wrong-state same-named city
  // (no correct-state site anywhere in the pool to compare against) could not
  // detect the mismatch at all, and the original bug would persist in a
  // narrower shape.
  const namedState = US_STATE_NAMES.find((name) =>
    normalizeToken(name).split(' ').every((part) => tokens.has(part)),
  );
  // Found from a real search ("Whistler, CA", 2026-10-02): a state code was
  // never read as a state, so "Bloomington, IN" had no state to check the
  // anchor against (the bug above, back again) and a town with no trial site
  // got no distance at all. US only; see stateFromUsCode.
  const codeState = options.countryCode === 'US' ? stateFromUsCode(locationText) : null;
  // A typed code before a state name found among the words: in
  // "Washington, DC" and "Kansas City, MO" the name is part of the city
  // (2026-10-14: both had no distances).
  const typedState =
    zipState ??
    codeState ??
    namedState ??
    (sites.find((s) => s.state && normalizeToken(s.state).split(' ').every((p) => tokens.has(p)))
      ?.state ?? null);

  let city: string | null = null;
  let coords: LatLon | null = null;

  for (const site of sites) {
    const siteCity = normalizeToken(site.city);
    if (siteCity.length === 0) continue;

    const exactZip = site.postalCode !== null && tokens.has(site.postalCode.toLowerCase());
    const cityNamed = siteCity.split(' ').every((part) => tokens.has(part));
    // Only enforced when a state was actually determinable from what the
    // patient typed (or from a ZIP). A bare city name with no state given is
    // unchanged — there is no state to disagree with, so the ambiguity that
    // remains is a limitation, not a silent wrong answer.
    const stateAgrees = !typedState || !site.state || normalizeToken(site.state) === normalizeToken(typedState);

    if (exactZip || (cityNamed && stateAgrees)) {
      city = site.city;
      if (site.coords) {
        coords = site.coords;
        break;
      }
    }
  }

  return { city, state: typedState, coords };
}
