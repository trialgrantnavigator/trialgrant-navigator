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
