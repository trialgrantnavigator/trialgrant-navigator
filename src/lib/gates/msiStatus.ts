/**
 * MSI gate (Connor's MSI-high beta search, 2026-10-12): microsatellite
 * status works like a gene result, but no gate read it, so an MSI-high
 * patient was shown "Non-MSI-H/dMMR" and "microsatellite stable" trials.
 * Both directions, on title and conditions only, like the other gates:
 *  - MSI-H or dMMR patient: hide a trial that names only microsatellite-
 *    stable disease (MSS, microsatellite stable, pMMR, non-MSI-H);
 *  - MSS or pMMR patient: hide a trial that names only MSI-H/dMMR.
 * A trial naming both stays, and an "MSI-H or TMB-high" trial stays for a
 * TMB-high patient. "Non-MSI-H/dMMR" is a stable-disease phrase, not an
 * MSI-high one.
 */

import { organsIn } from '@/lib/gates/organProfiles';
import type { TrialCandidate } from '@/types';

const STABLE = /\bMSS\b|microsatellite[- ]stable|\bpMMR\b|mismatch[- ]repair[- ]proficient|proficient mismatch[- ]repair|non[- ]?MSI[- ]?H\b|\bMSI[- ]?(?:low|L)\b/i;
const NEGATED_HIGH = /non[- ]?MSI[- ]?H(?:igh)?(?:\s*\/\s*dMMR)?|non[- ]?dMMR/gi;
const NEGATED_HIGH_ANY = new RegExp(NEGATED_HIGH.source, 'i');
const HIGH = /\bMSI[- ]?H(?:igh)?\b|microsatellite instability[- ]high|high microsatellite instability|\bdMMR\b|mismatch[- ]repair[- ]deficien\w*|deficient mismatch[- ]repair/i;
const TMB_HIGH = /\bTMB[- ]?H(?:igh)?\b|tumou?r mutational burden[- ]high|high tumou?r mutational burden/i;

export function evaluateMsiStatus(
  candidate: TrialCandidate,
  patientBiomarkers: string[],
  /** For baskets: a group for the patient's cancer with no MSI requirement. */
  patientCancerType = '',
): 'compatible' | 'mismatch' {
  const markers = patientBiomarkers.map((m) => m.trim().toUpperCase());
  const patientHigh = markers.some((m) => m === 'MSI-H' || m === 'DMMR');
  const patientStable = markers.some((m) => m === 'MSS' || m === 'PMMR');
  if (patientHigh === patientStable) return 'compatible';

  // A true basket (3+ cancer types), with no MSI wording in its title, that
  // lists the patient's cancer as its own entry without an MSI requirement
  // has a group that may not need one (NX-1607: "Gastric Cancer" beside
  // "Microsatellite Stable Colorectal Carcinoma"; first real-trial scan).
  // A single-disease trial ("mCRC" | "MSS mCRC") stays subject to the gate.
  const mentionsMsi = (t: string) => STABLE.test(t) || HIGH.test(t.replace(NEGATED_HIGH, ' ')) || NEGATED_HIGH_ANY.test(t);
  const organs = organsIn(patientCancerType);
  const organTypes = new Set(candidate.conditions.flatMap((c) => [...organsIn(c)]));
  const ownGroup = candidate.conditions.some((c) => [...organsIn(c)].some((o) => organs.has(o)) && !mentionsMsi(c));
  if (organTypes.size >= 3 && !mentionsMsi(candidate.title) && ownGroup) return 'compatible';

  const text = [candidate.title, candidate.conditions.join(' | ')].join(' | ');
  const stable = STABLE.test(text);
  const high = HIGH.test(text.replace(NEGATED_HIGH, ' '));

  if (patientHigh) return stable && !high ? 'mismatch' : 'compatible';
  if (!high || stable) return 'compatible';
  if (markers.includes('TMB-HIGH') && TMB_HIGH.test(text)) return 'compatible';
  return 'mismatch';
}
