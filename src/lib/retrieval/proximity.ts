/**
 * Site-level recruitment, distance, and proximity tagging. Design doc §6 Layer 3.
 *
 * Rewritten after a measured failure: a Chicago patient was shown the Tucson
 * site of a trial that was recruiting at the University of Chicago, and the
 * Anchorage site of a 219-site trial with two Illinois locations. The cause was
 * picking the *first* open site rather than the *nearest* one, compounded by
 * proximity matching that only compared tokens — so a typed ZIP matched nothing
 * unless it was byte-identical to the site's own.
 *
 * For an app whose premise is that distance should not decide treatment, naming
 * the wrong site is close to the worst available failure, so selection now runs
 * on real coordinates where they exist and on an explicit locality hierarchy
 * where they do not.
 */

import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import {
  distanceMiles,
  normalizeToken,
  resolvePatientLocation,
  stateFromUsZip,
  type LatLon,
  type ResolvedLocation,
} from './geo';
import { geocodeFromTable } from './zipGeocode';
import { geocodeCity } from './cityGeocode';
import { placeOptions } from './citySuggest';

const OPEN_SITE_STATUSES = new Set(['recruiting', 'not_yet_recruiting', 'enrolling_by_invitation']);

/** Within this radius a site is described to the patient as local. */
export const LOCAL_RADIUS_MILES = 60;

export function isSiteOpen(site: TrialSite): boolean {
  return OPEN_SITE_STATUSES.has(site.status);
}

/** Collects every site across the pool, so the patient can be anchored from one. */
export function allSites(candidates: TrialCandidate[]) {
  return candidates.flatMap((candidate) =>
    candidate.sites.map((site) => ({
      city: site.city,
      state: site.state,
      postalCode: site.postalCode,
      coords: site.lat !== null && site.lon !== null ? { lat: site.lat, lon: site.lon } : null,
    })),
  );
}

/**
 * Resolves the patient's coordinate two ways and prefers the broader one: the
 * bundled ZIP/city table (`zipGeocode.ts`) covers almost every US ZIP and city
 * regardless of what happened to be retrieved, so it is tried first; the
 * retrieved-site anchor (`resolvePatientLocation`) — a real site's coordinate
 * in the patient's own city — still runs as a fallback for whatever the table
 * cannot place (a non-US location, an obscure place, the table failing to
 * load). Neither call transmits the patient's location anywhere; the table is
 * a static asset already on the device.
 */
export async function resolveLocation(
  profile: PatientProfile,
  candidates: TrialCandidate[],
): Promise<ResolvedLocation> {
  // A name shared by places in different states or provinces, typed with
  // none: don't borrow a location from whichever trial site has that name.
  // Found 2026-10-06: a bare "Springfield" anchored to a Springfield,
  // Illinois site, so a patient in Springfield, Missouri would have seen
  // Illinois sites as "Your city" and every distance wrong. Results asks
  // "Which one?" instead (citySuggest.placeOptions).
  if ((await placeOptions(profile.countryCode, profile.locationText)).length >= 2) {
    return { city: null, state: null, coords: null, ambiguous: true };
  }
  const pooled = resolvePatientLocation(profile.locationText, allSites(candidates), {
    countryCode: profile.countryCode,
  });
  // The US ZIP/city table for US searches, the per-country GeoNames city
  // tables everywhere else (cityGeocode.ts). Either way, matched on device.
  const tableCoords =
    profile.countryCode === 'US'
      ? await geocodeFromTable(profile.locationText, pooled.state)
      : await geocodeCity(profile.countryCode, profile.locationText);
  return { ...pooled, coords: tableCoords ?? pooled.coords };
}

/**
 * The patient's coordinate from the bundled tables alone, before anything is
 * retrieved, so the "near you" searches can ask ClinicalTrials.gov for a real
 * radius instead of a city name (query.ts). Null, never a guess, when the
 * place is not found or its name belongs to several places.
 */
export async function geocodePatient(profile: PatientProfile): Promise<LatLon | null> {
  if (profile.locationText.trim().length === 0) return null;
  if ((await placeOptions(profile.countryCode, profile.locationText)).length >= 2) return null;
  if (profile.countryCode !== 'US') return geocodeCity(profile.countryCode, profile.locationText);
  const typedState = resolvePatientLocation(profile.locationText, [], { countryCode: 'US' }).state;
  return geocodeFromTable(profile.locationText, typedState);
}

/**
 * Textual locality match, used when coordinates are unavailable on either side.
 * A typed US ZIP now resolves to its state, which is what makes "60661" match an
 * Illinois site instead of silently matching nothing.
 */
export function isSiteNearPatient(
  site: TrialSite,
  locationText: string,
  /** The state already resolved for this patient, when the caller has one —
   *  see `resolvePatientLocation`. Same reasoning as there: a city name alone
   *  cannot disambiguate a same-named city in a different state, so a city
   *  match is only trusted when no known state contradicts it. */
  typedState?: string | null,
): boolean {
  const text = normalizeToken(locationText);
  if (text.length === 0) return false;
  const tokens = new Set(text.split(' ').filter((t) => t.length > 1));

  const stateAgrees = !typedState || !site.state || normalizeToken(site.state) === normalizeToken(typedState);

  const cityTokens = normalizeToken(site.city).split(' ').filter(Boolean);
  if (cityTokens.length > 0 && cityTokens.every((part) => tokens.has(part)) && stateAgrees) return true;

  if (site.postalCode && tokens.has(site.postalCode.toLowerCase())) return true;

  const zipState = stateFromUsZip(locationText);
  if (zipState && site.state && normalizeToken(zipState) === normalizeToken(site.state)) return true;

  return false;
}

/**
 * Ranking key for a site, lowest first. Distance wins when known; otherwise an
 * explicit locality hierarchy stands in for it.
 *
 * Found live: a Fayetteville, AR patient's top result for a KRAS G12D trial
 * showed "The University of Tokyo Hospital" as its site, even though the same
 * trial has a recruiting site in Fort Smith, AR, 49 miles away. The fallback
 * tiers below used to return bare 1-5, compared directly against a real
 * computed mile distance -- so a site whose distance couldn't be computed
 * (no registry coordinates, as with many international sites) always sorted
 * ahead of a real nearby site more than 5 miles away, which is nearly every
 * genuinely local site given the 60-mile local radius. The offset keeps the
 * same relative ordering among no-distance sites while guaranteeing any site
 * with a real computed distance always outranks one without.
 */
const UNKNOWN_DISTANCE_RANK_OFFSET = 1_000;

function siteRank(site: TrialSite, profile: PatientProfile, resolved: ResolvedLocation): number {
  if (!isSiteOpen(site)) return 1_000_000;
  if (site.distanceMiles !== null) return site.distanceMiles;

  if (resolved.city && normalizeToken(site.city) === normalizeToken(resolved.city)) return UNKNOWN_DISTANCE_RANK_OFFSET + 1;
  if (!resolved.ambiguous && isSiteNearPatient(site, profile.locationText, resolved.state)) return UNKNOWN_DISTANCE_RANK_OFFSET + 2;
  if (resolved.state && site.state && normalizeToken(site.state) === normalizeToken(resolved.state)) return UNKNOWN_DISTANCE_RANK_OFFSET + 3;
  if (site.countryCode === profile.countryCode) return UNKNOWN_DISTANCE_RANK_OFFSET + 4;
  return UNKNOWN_DISTANCE_RANK_OFFSET + 5;
}

export function tagLocalSites(
  candidate: TrialCandidate,
  profile: PatientProfile,
  resolved?: ResolvedLocation,
): TrialCandidate {
  const location = resolved ?? { city: null, state: null, coords: null };

  const sites = candidate.sites.map((site) => {
    const coords = site.lat !== null && site.lon !== null ? { lat: site.lat, lon: site.lon } : null;
    const miles = location.coords && coords ? distanceMiles(location.coords, coords) : null;

    const isLocal =
      isSiteOpen(site) &&
      site.countryCode === profile.countryCode &&
      (miles !== null
        ? miles <= LOCAL_RADIUS_MILES
        : !location.ambiguous && isSiteNearPatient(site, profile.locationText, location.state));

    return { ...site, distanceMiles: miles, isLocalRecruiting: isLocal };
  });

  // Nearest first, so `primarySite` and the card both name the closest option.
  const ordered = [...sites].sort((a, b) => siteRank(a, profile, location) - siteRank(b, profile, location));
  return { ...candidate, sites: ordered };
}

export function hasOpenSiteInCountry(candidate: TrialCandidate, countryCode: string): boolean {
  return candidate.sites.some((site) => isSiteOpen(site) && site.countryCode === countryCode);
}

/**
 * The site to feature: sites are already ordered nearest-first by
 * `tagLocalSites`. A nearby site open now beats a closer one that has not
 * started, since that is where the patient could actually enroll.
 */
export function primarySite(candidate: TrialCandidate): TrialSite | null {
  const nearest = candidate.sites.find(isSiteOpen);
  if (nearest?.isLocalRecruiting && nearest.status !== 'recruiting') {
    const openNow = candidate.sites.find((site) => site.isLocalRecruiting && site.status === 'recruiting');
    if (openNow) return openNow;
  }
  return nearest ?? candidate.sites[0] ?? null;
}

/** Which label a nearby site earns. `isLocalRecruiting` means near and open,
 *  and open includes sites not yet recruiting, so the card must not say
 *  "Recruiting" of those (Muse test, 2026-11-06). */
export function nearSiteLabel(site: TrialSite): 'localSite' | 'localSiteNotYet' | 'localSiteInvitation' {
  if (site.status === 'not_yet_recruiting') return 'localSiteNotYet';
  if (site.status === 'enrolling_by_invitation') return 'localSiteInvitation';
  return 'localSite';
}

/** Distance to the nearest open site, when computable. Feeds the grant filter (§3.4.2). */
export function nearestSiteMiles(candidate: TrialCandidate): number | null {
  const distances = candidate.sites
    .filter((site) => isSiteOpen(site) && site.distanceMiles !== null)
    .map((site) => site.distanceMiles as number);
  return distances.length > 0 ? Math.min(...distances) : null;
}
