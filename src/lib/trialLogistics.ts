/**
 * The practical "what now" details for a single trial card: who to call, how
 * far it is, whether the registry record is overdue for a check, and which
 * travel programs this particular trial's distance qualifies for.
 *
 * Each helper returns null (or nothing) when it has nothing true and specific
 * to say, so the card only grows a line when the line carries information —
 * an empty or generic line on every card is clutter, not help.
 */

import type { EligibleGrant } from '@/lib/gates';
import type { GrantCandidate, TrialCandidate, TrialContact, TrialSite } from '@/types';

export interface StudyContact {
  contact: TrialContact;
  /** 'site' is the coordinator at the featured site; 'sponsor' the central line. */
  scope: 'site' | 'sponsor';
}

/**
 * The nearest site's own coordinator first — they can answer about that
 * location — falling back to the sponsor's central contact.
 */
export function studyContact(candidate: TrialCandidate, site: TrialSite | null): StudyContact | null {
  if (site?.contact) return { contact: site.contact, scope: 'site' };
  if (candidate.centralContact) return { contact: candidate.centralContact, scope: 'sponsor' };
  return null;
}

/**
 * The contact's name, only when it reads as a name. Registries sometimes put
 * a whole instruction in this field ("Trial questions or participation
 * questions: 1-877-…"), which would read as noise on a card.
 */
export function displayContactName(name: string | null): string | null {
  if (!name) return null;
  if (name.length > 40 || /\d{3}/.test(name) || /[:(]/.test(name)) return null;
  return name;
}

/**
 * ClinicalTrials.gov requires a recruiting study to re-confirm its record at
 * least every 12 months, so that is the threshold — the registry's own
 * standard, not one invented here. Returns the months overdue-ness only when
 * the record is past it.
 */
export const STALE_AFTER_MONTHS = 12;

export function staleStatus(
  statusVerified: string | null | undefined,
  today: Date = new Date(),
): { monthsAgo: number; verified: Date } | null {
  const match = /^(\d{4})-(\d{2})/.exec(statusVerified ?? '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const monthsAgo = (today.getFullYear() - year) * 12 + (today.getMonth() + 1 - month);
  if (monthsAgo < STALE_AFTER_MONTHS) return null;
  return { monthsAgo, verified: new Date(year, month - 1, 1) };
}

export function formatMiles(miles: number): string {
  if (miles < 1) return '<1 mi';
  return `${Math.round(miles)} mi`;
}

/**
 * ClinicalTrials.gov's site coordinates are the center of the site's city,
 * not the hospital: all 74 Chicago site entries in one pancreatic query
 * shared 41.85003,-87.65005 (checked 2026-10-06; Madison, WI the same). A
 * patient who types "Chicago" geocodes to that same point, so every Chicago
 * hospital measured 0 miles and showed "<1 mi", University of Chicago in
 * Hyde Park included. Under a mile apart, the honest statement is "same
 * city", so say that instead of a distance. The card already names the
 * site's city just before this label, so it doesn't repeat it.
 */
export const SAME_CITY_MILES = 1;

export function formatSiteDistance(miles: number, sameCityLabel: string): string {
  if (miles < SAME_CITY_MILES) return sameCityLabel;
  return formatMiles(miles);
}

/**
 * Travel programs whose minimum distance this trial's featured site meets.
 *
 * Only distance-gated programs are named here: ones with no distance rule
 * apply equally to every trial, already appear once in the assistance list,
 * and repeating them on every card would add the same line ten times. Closed
 * and fabricated programs are never suggested, and with no measured distance
 * nothing is claimed — the card says nothing rather than guess.
 */
export function travelHelpForTrial(
  grants: EligibleGrant[],
  miles: number | null,
): GrantCandidate[] {
  if (miles === null) return [];
  return grants
    .map((g) => g.grant)
    .filter(
      (grant) =>
        grant.minDistanceMiles > 0 &&
        miles >= grant.minDistanceMiles &&
        grant.verificationStatus !== 'discontinued' &&
        !grant.synthetic,
    );
}
