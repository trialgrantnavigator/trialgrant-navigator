/**
 * ISRCTN registry shapes. Design doc §6 Layer 2 (UK registry, gated).
 *
 * ISRCTN's public search API (isrctn.com/api/query) returns XML, not JSON, and
 * has no field that maps cleanly onto ClinicalTrials.gov's `overallStatus`
 * enum — recruiting status must be derived from `recruitmentStart`/
 * `recruitmentEnd` against today's date, overridden by `recruitmentStatusOverride`
 * when the registry has manually flagged a trial (e.g. "Stopped", "Suspended")
 * ahead of what the dates alone would say. Confirmed live: most trials carry no
 * override; a real minority do, and trusting dates alone would have called
 * those still open.
 *
 * There is also no structured, organ-specific condition list like
 * ClinicalTrials.gov's `conditionsModule.conditions` — only a broad top-level
 * `diseaseClass1` ("Cancer") that does not distinguish organs at all. The one
 * organ-specific signal ISRCTN exposes is `conditions.condition.description`,
 * a free-text field, newline-separated per condition for basket trials. That
 * free text is what `isrctnNormalize` feeds into `TrialCandidate.conditions`
 * for the organ lock to read — imperfect, but the alternative (leaving
 * `conditions` empty) would make the organ lock unable to judge ISRCTN trials
 * at all, which defaults to *keeping* them rather than excluding them. Real,
 * searchable text is the safer failure mode.
 *
 * Only the fields the pipeline actually reads are modelled.
 */

export interface IsrctnTrialCentre {
  name?: string;
  city?: string;
  state?: string;
  country?: string;
  zip?: string;
}

export interface IsrctnAgeLimit {
  '@_value'?: string;
  '@_unit'?: string;
  '#text'?: string;
}

export interface IsrctnIntervention {
  phase?: string;
}

export interface IsrctnConditionEntry {
  description?: string;
}

/** The shape after `fast-xml-parser` — one `<trial>` element. */
export interface IsrctnTrial {
  '@_publicIdentifierCanonical'?: string;
  '@_lastUpdated'?: string;
  trialDescription?: {
    title?: string;
    scientificTitle?: string;
    plainEnglishSummary?: string;
  };
  externalRefs?: {
    clinicalTrialsGovNumber?: string;
  };
  trialDesign?: {
    primaryStudyDesign?: string;
    overallEndDate?: string;
  };
  interventions?: {
    intervention?: IsrctnIntervention | IsrctnIntervention[];
  };
  participants?: {
    recruitmentCountries?: { country?: string | string[] };
    trialCentres?: { trialCentre?: IsrctnTrialCentre | IsrctnTrialCentre[] };
    inclusion?: string;
    exclusion?: string;
    lowerAgeLimit?: IsrctnAgeLimit | string;
    upperAgeLimit?: IsrctnAgeLimit | string;
    gender?: string;
    recruitmentStart?: string;
    recruitmentEnd?: string;
    recruitmentStatusOverride?: string;
  };
  conditions?: {
    condition?: IsrctnConditionEntry | IsrctnConditionEntry[];
  };
}

export interface IsrctnQuery {
  /** Free text or `field:value` Essie-style term, e.g. `condition:"pancreatic cancer"`. */
  q: string;
  limit?: number;
}
