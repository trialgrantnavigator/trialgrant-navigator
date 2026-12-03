/**
 * Raw Firestore documents -> normalized internal types.
 *
 * This is the only place that reads the §3 field names. Everything downstream
 * works with the normalized shapes, so when real scraped data arrives with
 * quirks the raw types tolerate, the fix lands here rather than at call sites.
 */

import type {
  GrantCandidate,
  GrantDoc,
  LooseStringList,
  SupplementalTrialDoc,
  TrialCandidate,
  TrialSite,
} from '@/types';
import { REGISTRIES, type RegistryKey } from '@/data/registries';

/**
 * Scraped list fields arrive as either an array or a delimited string, and §3.3
 * does not specify which. Accept both rather than guessing.
 */
export function toStringList(value: LooseStringList): string[] {
  if (value == null) return [];
  const parts = Array.isArray(value) ? value : value.split(/[,;|]/);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

function registryUrl(doc: SupplementalTrialDoc): string {
  // A fabricated record must never link to a real-looking registry page — a user
  // following it would land on someone else's study or a dead record.
  if (doc.synthetic) return '';

  const key = (Object.keys(REGISTRIES) as RegistryKey[]).find(
    (k) => REGISTRIES[k].registry === doc.Registry,
  );
  if (!key) return '';
  return REGISTRIES[key].urlTemplate.replace('{id}', encodeURIComponent(doc.Local_trial_id));
}

/**
 * `conditions` is assembled from the structured cancer-type and subtype fields
 * only — never from `indication` or `Purpose`, which §3.3 documents as free
 * text. The organ lock reads this field, so keeping free text out of it is what
 * keeps that gate deterministic and language-independent (§6 Layer 4 rec 3).
 */
export function normalizeSupplementalTrial(doc: SupplementalTrialDoc): TrialCandidate {
  const conditions = [doc.Cancer_type, ...toStringList(doc.Subtypes_and_indications)]
    .map((condition) => condition.trim())
    .filter((condition) => condition.length > 0);

  const site: TrialSite = {
    facility: doc.Primary_facility,
    city: '',
    state: null,
    country: doc.Country,
    countryCode: doc.Country_code,
    postalCode: null,
    status: doc.recruiting_status,
    // National registry records carry no coordinates.
    lat: null,
    lon: null,
    distanceMiles: null,
    // Proximity is computed in Phase 3 against the patient's location; a
    // normalized record on its own has no patient to be near.
    isLocalRecruiting: false,
  };

  return {
    candidateId: doc.nct_id ?? doc.Local_trial_id,
    nctId: doc.nct_id,
    localTrialId: doc.Local_trial_id,
    source: 'firestore_supplemental',
    tiers: [],
    title: doc.Title,
    phase: doc.Phase,
    studyType: doc.Study_type,
    // National registries in the supplemental set do not expose structured
    // purpose or eligibility bounds, so these stay unset rather than guessed.
    primaryPurpose: '',
    minAgeYears: null,
    maxAgeYears: null,
    eligibleSex: 'ALL',
    eligibilityCriteria: '',
    conditions: [...new Set(conditions)],
    biomarkers: toStringList(doc.biomarkers),
    recruitingStatus: doc.recruiting_status,
    briefSummary: doc.Purpose_summary,
    sites: [site],
    studyUrl: registryUrl(doc),
    lastSyncedUtc: doc.Last_synced_utc,
    synthetic: doc.synthetic === true,
  };
}

export function normalizeGrant(doc: GrantDoc): GrantCandidate {
  return {
    grantId: doc.id,
    organization: doc.organization,
    programName: doc.program_name,
    description: doc.description,
    applicationUrl: doc.application_url,
    contactEmail: doc.contact_email,
    coveredExpenses: toStringList(doc.covered_expenses),
    currency: doc.currency,
    maxGrantAmount: doc.max_grant_amount,
    minDistanceMiles: doc.min_distance_miles,
    lastVerified: doc.last_verified,
    sourceUrl: doc.source_url ?? '',
    // Fabricated records are their own category: they are not "unverified real
    // data", and conflating the two would let synthetic entries render with a
    // caveat that implies they describe something that exists.
    verificationStatus: doc.synthetic === true ? 'synthetic' : doc.verification_status ?? 'needs_review',
    statusNote: doc.status_note ?? '',
    ...(doc.es && {
      es: {
        description: doc.es.description ?? '',
        coveredExpenses: toStringList(doc.es.covered_expenses),
        statusNote: doc.es.status_note ?? '',
      },
    }),
    synthetic: doc.synthetic === true,
  };
}

/**
 * The words a program card shows in the language on screen. Each field falls
 * back to English on its own, so a missing translation shows the English
 * rather than a blank. A Spanish list that doesn't match the English one in
 * length is treated as missing: half a list would hide what a program covers.
 */
export function grantText(
  grant: GrantCandidate,
  language: 'en' | 'es',
): Pick<GrantCandidate, 'description' | 'coveredExpenses' | 'statusNote'> {
  const es = language === 'es' ? grant.es : undefined;
  return {
    description: es?.description || grant.description,
    coveredExpenses:
      es?.coveredExpenses.length === grant.coveredExpenses.length ? es.coveredExpenses : grant.coveredExpenses,
    statusNote: es?.statusNote || grant.statusNote,
  };
}
