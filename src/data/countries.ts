/**
 * Supported countries: [display name, ISO code].
 *
 * The single source for both the intake form's dropdown and the free-text
 * extraction that detects a country mentioned in a pasted report or a
 * plain-language description -- kept in one place for the same reason
 * CANONICAL_ORGAN_LABEL is: two independently maintained lists are how a
 * name and a match silently drift apart.
 */
export const COUNTRIES = [
  ['United States', 'US'],
  ['Ireland', 'IE'],
  ['United Kingdom', 'GB'],
  ['Australia', 'AU'],
  ['New Zealand', 'NZ'],
  ['Germany', 'DE'],
  ['France', 'FR'],
  ['Spain', 'ES'],
  ['Italy', 'IT'],
  ['Netherlands', 'NL'],
  ['Canada', 'CA'],
] as const;

/**
 * Countries the site offers. US only at launch (Connor,
 * 2026-12-07): learn from one country first, and stay clear of EU and UK
 * health-data rules. COUNTRIES stays the full list so a country named in a
 * report or description is still recognized, and the person is told it
 * isn't covered yet, rather than searched as if they lived in the US
 * (blank beats wrong). To add a country back, add its code here.
 */
export const OFFERED_COUNTRY_CODES: readonly string[] = ['US'];

export const OFFERED_COUNTRIES = COUNTRIES.filter(([, code]) => OFFERED_COUNTRY_CODES.includes(code));

export function isOfferedCountry(name: string): boolean {
  return OFFERED_COUNTRIES.some(([offered]) => offered === name);
}
