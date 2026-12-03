/**
 * Raw Firestore document shapes.
 *
 * Field names and casing are preserved exactly as documented in design doc §3,
 * including the inconsistent casing, so that real scraped data can be swapped in
 * without a migration. Normalization to internal types happens in one place
 * (see `normalizeSupplementalTrial` / `normalizeGrant`), not at call sites.
 */

/** Fields tolerated as either a delimited string or an array in scraped data. */
export type LooseStringList = string | string[] | null | undefined;

/**
 * Enrollment status, tracked separately from `Stage` (which is cancer stage,
 * not trial status). Design doc §3.3 recommendation.
 */
export type RecruitingStatus =
  | 'recruiting'
  | 'not_yet_recruiting'
  | 'active_not_recruiting'
  | 'suspended'
  | 'completed'
  | 'withdrawn'
  | 'unknown';

/** A document in the `supplemental_trials` collection. Design doc §3.3. */
export interface SupplementalTrialDoc {
  id: string;
  biomarkers: LooseStringList;
  Cancer_group: string;
  Cancer_type: string;
  Country: string;
  Country_code: string;
  indication: string;
  Last_synced_utc: string;
  Line_of_therapy: string;
  Local_trial_id: string;
  nct_id: string | null;
  Phase: string;
  Primary_facility: string;
  Purpose: string;
  Purpose_summary: string;
  Registry: string;
  Source: string;
  Source_registry: string;
  Source_Type: string;
  Stage: string;
  Study_type: string;
  Subtypes_and_indications: LooseStringList;
  Title: string;

  /** Added per design doc §3.3 — enrollment status distinct from `Stage`. */
  recruiting_status: RecruitingStatus;

  /** True for fabricated seed records. Absent/false on real data. */
  synthetic?: boolean;
}

/** A document in the `grants` collection. Design doc §3.4. */
export interface GrantDoc {
  id: string;
  organization: string;
  program_name: string;
  description: string;
  application_url: string;
  contact_email: string;
  covered_expenses: string[];
  currency: string;
  eligible_cancers: string[];
  eligible_countries: string[];
  max_grant_amount: number;
  min_distance_miles: number;

  /** Added per design doc §3.4 — grants have no freshness field otherwise. */
  last_verified: string;

  /**
   * The page each claim on this record was read from.
   *
   * Required on real records and load-bearing, not decorative: the sweep that
   * produced them found three of seventeen organisations dead or materially
   * changed (Lazarex closed, Colorectal Cancer Alliance ended its Blue Hope
   * award, Macmillan Grants no longer national). Without a source URL a stale
   * record cannot be re-checked, only re-researched from scratch.
   */
  source_url?: string;

  /**
   * How much of this record was actually read from the source.
   *
   * `verified`      — every populated field was read from `source_url`.
   * `needs_review`  — the programme is real but some fields could not be read
   *                   and were left empty rather than guessed. Shown to users
   *                   with a caveat.
   * `discontinued`  — the programme has closed or materially changed. Retained
   *                   deliberately: a patient who has heard of a programme is
   *                   better served by "this closed" than by silence.
   */
  verification_status?: 'verified' | 'needs_review' | 'discontinued';

  /** Plain-language note for `needs_review` and `discontinued` records. */
  status_note?: string;

  /**
   * Spanish for the three fields above that people read on the card.
   *
   * An added block rather than `{ en, es }` in place, as trialHelp.ts has it,
   * because grants live in Firestore: the English fields keep their shape, so
   * a bundle already in someone's browser keeps working whichever of the
   * seed and the deploy happens first. Matching reads the English fields
   * (coversTravel, isChildSpecific), so those stay the source of truth.
   */
  es?: {
    description: string;
    covered_expenses: string[];
    status_note?: string;
  };

  /** True for fabricated seed records. Absent/false on real data. */
  synthetic?: boolean;
}
