/**
 * Contraindication gate. Design doc §6 Layer 4, gate 3.
 *
 * This gate necessarily reads the model's own generated text — its purpose is to
 * catch a trial the model itself flagged as a poor fit while still returning it.
 * That makes it the one gate the §6 rec 2 language problem genuinely applies to,
 * since a rationale written in Spanish will not contain "mismatch" or
 * "contraindicated". Both languages are therefore matched, with diacritics
 * stripped so `contraindicación` and `contraindicacion` behave identically.
 *
 * It is a backstop, not a primary defence. The organ lock reads structured data
 * and does not depend on this gate catching anything.
 */

import { stripDiacritics } from './organProfiles';

const CONTRAINDICATION_TERMS: string[] = [
  // English
  'mismatch',
  'contraindicat',
  'ineligible',
  'not eligible',
  'does not match',
  'does not meet',
  'excluded',
  'exclusion criteria',
  'not appropriate',
  'not suitable',
  'unsuitable',
  // Spanish
  'discrepancia',
  'no coincide',
  'contraindicad',
  'contraindicacion',
  'inelegible',
  'no elegible',
  'no cumple',
  'excluido',
  'excluida',
  'criterios de exclusion',
  'no apropiado',
  'no adecuado',
];

export interface ContraindicationResult {
  flagged: boolean;
  /** Which term fired, for the dropped-trial report. */
  matchedTerm: string | null;
}

/**
 * Biomarker names that contain a contraindication term without meaning one,
 * removed before the scan. "Mismatch repair" (dMMR/pMMR) is the colorectal
 * and endometrial biomarker; matching "mismatch" inside it removed
 * NCT05855200, the top match for an MSI-H/dMMR colon cancer patient, on
 * live runs where the AI happened to spell dMMR out (Profile #2,
 * 2026-10-03). Only the phrase itself is removed, so a real "mismatch"
 * written alongside it still flags. Matched after diacritics are stripped
 * and the text lowercased.
 */
const BENIGN_PHRASES: RegExp[] = [
  /mis-?match[- ]repair/g,
  // Spanish: "reparación de discrepancias" (diacritics already stripped).
  /reparacion de (?:las )?discrepancias/g,
];

export function evaluateContraindication(...texts: string[]): ContraindicationResult {
  let haystack = stripDiacritics(texts.join(' \n ')).toLowerCase();
  for (const phrase of BENIGN_PHRASES) haystack = haystack.replace(phrase, ' ');

  for (const term of CONTRAINDICATION_TERMS) {
    if (haystack.includes(term)) return { flagged: true, matchedTerm: term };
  }
  return { flagged: false, matchedTerm: null };
}
