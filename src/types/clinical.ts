/**
 * Internal normalized types. Everything downstream of retrieval — the safety
 * gates, the LLM prompt, the UI — reads these, never raw registry payloads.
 */

export type OutputLanguage = 'en' | 'es';

export type TravelWillingness = 'willing_with_grant' | 'strictly_local';

export type BiologicalSex = 'female' | 'male' | 'intersex' | 'unspecified';

export type PatientRelationship = 'self' | 'caregiver' | 'family_member' | 'clinician' | 'other';

/** Clinical intake, after extraction and user correction. Never persisted server-side. */
/** Stated plainly in the report. Stays in the browser: see gates/healthExclusion.ts. */
export interface HealthFindings {
  hiv: boolean;
  /** Percent. Null when not stated, or stated more than one way. */
  ejectionFraction: number | null;
}

export interface PatientProfile {
  relationship: PatientRelationship;
  age: number | null;
  biologicalSex: BiologicalSex;
  cancerType: string;
  cancerStage: string;
  biomarkers: string[];
  /** Completed lines of systemic therapy. Null when the user did not say. */
  priorTherapyLines: number | null;
  /** Free text, e.g. "FOLFIRINOX, then gemcitabine/nab-paclitaxel". */
  priorTreatments: string;
  /**
   * The report says the cancer grew on a treatment it names: at least one
   * prior line, count unknown. See `extractProgressedOnTreatment`. Absent
   * means not known, never "untreated".
   */
  progressedOnTreatment?: boolean;
  healthFindings?: HealthFindings;
  country: string;
  countryCode: string;
  locationText: string;
  travelWillingness: TravelWillingness;
  language: OutputLanguage;
}

/**
 * Which pool a candidate came from. The registry verification gate checks
 * returned IDs against *both* pools — design doc §6 Layer 4 recommendation 1.
 */
export type CandidateSource = 'clinicaltrials_gov' | 'nci_ctrp' | 'isrctn' | 'firestore_supplemental';

/** Retrieval tier that surfaced the candidate. Design doc §6 Layer 2. */
export type RetrievalTier =
  | 'tier0_local'
  | 'tier0_local_condition'
  | 'tierA_national'
  | 'tierB_indication'
  | 'tierC_pantumor';

export interface TrialSite {
  facility: string;
  city: string;
  state: string | null;
  country: string;
  countryCode: string;
  postalCode: string | null;
  status: string;
  /** Registry coordinates, when supplied. Enables real distance without geocoding. */
  lat: number | null;
  lon: number | null;
  /** Miles from the patient, when both ends are known. Null when not computable. */
  distanceMiles: number | null;
  /** True when this site is actively recruiting AND near the patient. §6 Layer 3. */
  isLocalRecruiting: boolean;
  /** The site's own coordinator, when the registry lists one. */
  contact?: TrialContact | null;
}

/** A published study contact. Public registry data, shown as-is. */
export interface TrialContact {
  name: string | null;
  phone: string | null;
  email: string | null;
}

/**
 * A normalized trial candidate.
 *
 * `conditions` is the structured condition list as reported by the source
 * registry. The organ lock checks this field, never LLM-generated rationale
 * text — design doc §6 Layer 4 recommendation 3. Keeping it structured is what
 * makes the gate language-independent, so it must survive normalization intact.
 */
export interface TrialCandidate {
  /** Stable key for verification. NCT ID where one exists, else the local registry ID. */
  candidateId: string;
  nctId: string | null;
  localTrialId: string | null;
  source: CandidateSource;
  /**
   * Other registries that returned this same trial. `source` names where the
   * record shown came from; this names who else listed it, which is the part a
   * reader wants when asking how corroborated a result is.
   */
  corroboratedBy?: CandidateSource[];
  tiers: RetrievalTier[];
  title: string;
  phase: string;
  studyType: string;
  /** TREATMENT, SUPPORTIVE_CARE, DIAGNOSTIC… Empty when the registry omits it. */
  primaryPurpose: string;
  /** Structured eligibility bounds, null when the registry does not state them. */
  minAgeYears: number | null;
  maxAgeYears: number | null;
  /** 'ALL' | 'FEMALE' | 'MALE'. */
  eligibleSex: string;
  /** Free-text inclusion/exclusion criteria, as published by the registry. */
  eligibilityCriteria: string;
  conditions: string[];
  biomarkers: string[];
  recruitingStatus: string;
  briefSummary: string;
  sites: TrialSite[];
  studyUrl: string;
  /** Present on Firestore-sourced records only; surfaced to users as a freshness note. §3.3. */
  lastSyncedUtc: string | null;
  /** The sponsor's central contact, used when the nearest site lists none. */
  centralContact?: TrialContact | null;
  /** 'YYYY-MM' or 'YYYY-MM-DD': when the study team last confirmed the recruiting status. */
  statusVerified?: string | null;
  synthetic: boolean;
}

/** A grant that passed the deterministic eligibility filter. §3.4 recommendation 3. */
export interface GrantCandidate {
  grantId: string;
  organization: string;
  programName: string;
  description: string;
  applicationUrl: string;
  contactEmail: string;
  coveredExpenses: string[];
  currency: string;
  maxGrantAmount: number;
  minDistanceMiles: number;
  lastVerified: string;
  /** Page each claim was read from. Empty on fabricated records. */
  sourceUrl: string;
  /** How much of the record was actually verified. See GrantDoc. */
  verificationStatus: 'verified' | 'needs_review' | 'discontinued' | 'synthetic';
  /** Caveat shown to the user for anything not fully verified. */
  statusNote: string;
  /** Spanish for what the card shows; read it through grantText(). */
  es?: { description: string; coveredExpenses: string[]; statusNote: string };
  synthetic: boolean;
}

/**
 * Outcome of the client-side redaction pass.
 *
 * Three states, deliberately. A binary success/failure lets an unrecognized
 * report format render the same reassuring banner as a successful scrub, which
 * is a false-safety signal — design doc §4 recommendation 3.
 */
export type RedactionOutcome =
  /** Known format, identifiers found and removed. */
  | 'redacted'
  /** Known format, no identifiers present to remove. */
  | 'recognized_nothing_found'
  /** Format not recognized. UI must warn and require manual review. */
  | 'format_unrecognized'
  /**
   * Not a report at all: a short plain description, which the form invites.
   * Still never a success banner; the UI asks the person to delete any name
   * or address they typed.
   */
  | 'description';

export interface RedactionResult {
  outcome: RedactionOutcome;
  scrubbedText: string;
  /** Field labels actually redacted, e.g. ['PATIENT NAME', 'MRN']. Drives the Scrub Receipt. */
  redactedFields: string[];
  /** Matches found by the shape-based fallback pass rather than a known label. §4 recommendation 2. */
  heuristicMatches: string[];
  extracted: ExtractedDemographics;
}

/** Clinically necessary values pulled before redaction strips their source text. §4. */
export interface ExtractedDemographics {
  age: number | null;
  biologicalSex: BiologicalSex | null;
  cancerType: string | null;
  cancerStage: string | null;
  biomarkers: string[];
  /** Only when the report states it outright; see `extractPriorTherapyLines`. */
  priorTherapyLines: number | null;
  /** Named treatments the clinical history says were given. */
  priorTreatments: string[];
  /** The history says the cancer grew on a named treatment. */
  progressedOnTreatment: boolean;
  healthFindings: HealthFindings;
  /** One of the app's own supported country names, when the text names it. */
  country: string | null;
  /** Who the text is written by, when it says ("my mom has"); null means it does not. */
  relationship: PatientRelationship | null;
  /** Where a short description says the patient lives, as written and not yet
   *  checked against the place tables; see placeFromText.ts. Null for reports. */
  locationMention: string | null;
}
