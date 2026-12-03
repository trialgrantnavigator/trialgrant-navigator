/**
 * Which people-to-talk-to lines (data/trialHelp.ts) to show for a search:
 * those for the patient's country and cancer type, the ones specific to the
 * cancer first, then the general line for the country. Nothing for a country
 * we haven't checked a line for: an empty section is better than a line
 * that doesn't serve them.
 */
import { TRIAL_HELP, type TrialHelpService } from '@/data/trialHelp';
import type { PatientProfile } from '@/types';
import { matchesCancer, matchesCountry } from './gates/grantFilter';

const isGeneral = (service: TrialHelpService) => service.eligible_cancers.includes('All Cancers');

export function trialHelpFor(profile: PatientProfile, services: TrialHelpService[] = TRIAL_HELP): TrialHelpService[] {
  const matched = services.filter((s) => matchesCountry(s, profile) && matchesCancer(s, profile));
  return [...matched.filter((s) => !isGeneral(s)), ...matched.filter(isGeneral)];
}
