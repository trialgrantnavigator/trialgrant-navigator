/**
 * Tests for patient-location resolution.
 *
 * Written after a real, patient-facing bug: a search from Bloomington,
 * Indiana anchored to a retrieved trial site's Bloomington, Illinois
 * coordinates — a genuinely different city 194 miles away — because the city
 * name alone matched and nothing checked the state. Every downstream "near
 * you" flag and mile figure inherited the wrong anchor silently: a site 194
 * miles from the patient's real location was marked "Recruiting near you",
 * while a genuinely local site 46 miles away was not.
 *
 * There is a real Bloomington in Illinois, Indiana, and Minnesota — this is
 * not a contrived edge case.
 */

import { describe, expect, it } from 'vitest';
import { resolvePatientLocation, stateFromUsZip, type SiteLike } from './geo';

const BLOOMINGTON_IL: SiteLike = {
  city: 'Bloomington', state: 'Illinois', postalCode: '61701',
  coords: { lat: 40.4842, lon: -88.9937 },
};
const BLOOMINGTON_IN: SiteLike = {
  city: 'Bloomington', state: 'Indiana', postalCode: '47401',
  coords: { lat: 39.1653, lon: -86.5264 },
};
const PEORIA_IL: SiteLike = {
  city: 'Peoria', state: 'Illinois', postalCode: '61602', coords: null,
};

describe('resolvePatientLocation — same-named city in a different state', () => {
  it('anchors to the Bloomington matching the typed state, not whichever appears first in the pool', () => {
    // Illinois first in the pool — a naive "first city-name match wins" would
    // anchor here, which is exactly the bug this guards against.
    const resolved = resolvePatientLocation('Bloomington, Indiana', [BLOOMINGTON_IL, BLOOMINGTON_IN]);
    expect(resolved.coords).toEqual(BLOOMINGTON_IN.coords);
    expect(resolved.state).toBe('Indiana');
  });

  it('does not anchor at all when only the wrong-state city is in the pool', () => {
    // No coordinates is honestly "unknown distance"; the wrong coordinates
    // are a confident, silent wrong answer — worse than admitting the gap.
    const resolved = resolvePatientLocation('Bloomington, Indiana', [BLOOMINGTON_IL]);
    expect(resolved.coords).toBeNull();
  });

  it('still anchors correctly when the right-state site appears first', () => {
    const resolved = resolvePatientLocation('Bloomington, Indiana', [BLOOMINGTON_IN, BLOOMINGTON_IL]);
    expect(resolved.coords).toEqual(BLOOMINGTON_IN.coords);
  });

  it('resolves the state from a typed ZIP the same way', () => {
    const resolved = resolvePatientLocation('47401', [BLOOMINGTON_IL, BLOOMINGTON_IN]);
    expect(resolved.coords).toEqual(BLOOMINGTON_IN.coords);
    expect(resolved.state).toBe('Indiana');
  });
});

describe('resolvePatientLocation — unchanged behaviour when no state is determinable', () => {
  it('still anchors on a bare city name with no state or ZIP typed', () => {
    // Nothing to disambiguate with, so the pre-existing (single-site)
    // behaviour holds rather than refusing to anchor at all.
    const resolved = resolvePatientLocation('Bloomington', [BLOOMINGTON_IL]);
    expect(resolved.coords).toEqual(BLOOMINGTON_IL.coords);
  });

  it('still resolves a typed state name against an unrelated site list', () => {
    const resolved = resolvePatientLocation('Peoria, Illinois', [PEORIA_IL]);
    expect(resolved.city).toBe('Peoria');
    expect(resolved.state).toBe('Illinois');
  });

  it('returns nothing for empty location text', () => {
    expect(resolvePatientLocation('', [BLOOMINGTON_IL])).toEqual({ city: null, state: null, coords: null });
  });
});

describe('stateFromUsZip (unchanged — regression guard)', () => {
  it('maps a Bloomington, Indiana ZIP to Indiana', () => {
    expect(stateFromUsZip('47401')).toBe('Indiana');
  });
});

// Found 2026-10-02 from Connor's search "Whistler, CA": two-letter state
// codes ("IN", "IL", "CA"), the way most people write a US city, were not
// recognized as a state at all. With no state, the Bloomington guard above
// had nothing to check against, and a small town with no trial site got no
// distance. US-only, because the same letters are also country codes
// ("Vancouver, CA" is Canada).
describe('resolvePatientLocation: two-letter US state codes', () => {
  it('anchors "Bloomington, IN" to Indiana even when Illinois comes first in the pool', () => {
    const resolved = resolvePatientLocation('Bloomington, IN', [BLOOMINGTON_IL, BLOOMINGTON_IN], { countryCode: 'US' });
    expect(resolved.state).toBe('Indiana');
    expect(resolved.coords).toEqual(BLOOMINGTON_IN.coords);
  });

  it('reads the state for a town with no trial site, so the ZIP/city table can place it', () => {
    expect(resolvePatientLocation('Galena, IL', [], { countryCode: 'US' }).state).toBe('Illinois');
    expect(resolvePatientLocation('Galena IL 61036', [], { countryCode: 'US' }).state).toBe('Illinois');
    expect(resolvePatientLocation('Whistler, ca', [], { countryCode: 'US' }).state).toBe('California');
  });

  it('does not read a code as a US state outside the US', () => {
    const VANCOUVER_BC: SiteLike = {
      city: 'Vancouver', state: 'British Columbia', postalCode: null, coords: { lat: 49.26, lon: -123.12 },
    };
    const resolved = resolvePatientLocation('Vancouver, CA', [VANCOUVER_BC], { countryCode: 'CA' });
    expect(resolved.state).toBe(null);
    expect(resolved.coords).toEqual(VANCOUVER_BC.coords);
  });

  it('only reads a code at the end of the text, not a two-letter word elsewhere', () => {
    expect(resolvePatientLocation('Grove City in PA', [], { countryCode: 'US' }).state).toBe('Pennsylvania');
    expect(resolvePatientLocation('Springfield', [], { countryCode: 'US' }).state).toBe(null);
  });
});
