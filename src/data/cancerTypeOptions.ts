/**
 * Suggested cancer types for the intake field's ghost-text autocomplete.
 *
 * Derived from CANONICAL_ORGAN_LABEL, not a second hand-written list: that
 * map is also what the ClinicalTrials.gov query builder reads, and the two
 * previously drifting apart (checked only by a test, not enforced) is
 * exactly the kind of thing worth making structurally impossible instead.
 *
 * A datalist, not a dropdown: the field stays free text, so a pasted
 * report's extracted diagnosis and a rare or compound type someone types
 * themselves both still work exactly as before. This only helps the common
 * case -- someone starting to type sees the canonical spelling and can
 * accept it.
 */
import { CANONICAL_ORGAN_LABEL } from '@/lib/gates/organProfiles';

export const CANCER_TYPE_OPTIONS: string[] = Object.values(CANONICAL_ORGAN_LABEL);
