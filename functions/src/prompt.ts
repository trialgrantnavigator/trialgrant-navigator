/**
 * Gemini prompt construction and response parsing. Design doc §6 Layer 1.
 *
 * Pure functions with no I/O, so both halves are testable without a key.
 *
 * The prompt states the grounding directives, but nothing here relies on the
 * model obeying them — every directive that matters is independently enforced by
 * the deterministic gates in §6 Layer 4, which run after the response arrives
 * and cannot be overridden by it. The instructions improve the first draft; they
 * are not the safety mechanism.
 */

export interface PromptCandidate {
  /** Deterministic pre-screen of the published criteria against prior therapy. */
  lineOfTherapyFit?: string;
  lineOfTherapyEvidence?: string | null;
  eligibilityCriteria?: string;
  candidateId: string;
  nctId: string | null;
  title: string;
  phase: string;
  conditions: string[];
  biomarkers: string[];
  briefSummary: string;
  primaryFacility: string;
  isLocalRecruiting: boolean;
}

export interface PromptGrant {
  grantId: string;
  organization: string;
  programName: string;
}

export interface PromptProfile {
  priorTherapyLines?: number | null;
  priorTreatments?: string;
  age: number | null;
  biologicalSex: string;
  cancerType: string;
  cancerStage: string;
  biomarkers: string[];
  country: string;
  locationText: string;
}

export interface BuildPromptInput {
  profile: PromptProfile;
  candidates: PromptCandidate[];
  eligibleGrants: PromptGrant[];
  language: 'en' | 'es';
}

export const SYSTEM_INSTRUCTION = `You are the matching engine for TrialGrant Navigator, a free, non-profit tool that helps cancer patients and their families find clinical trials and financial assistance.

GROUNDING RULES — these are absolute:
1. Select trials ONLY from the CANDIDATE TRIALS list provided in this message. Never invent, alter, complete, or correct an identifier. If you are unsure of an identifier, omit the trial entirely.
2. Enforce a strict anatomical lock. Do not select a trial whose conditions are for a different organ or cancer type than the patient's diagnosis, even when biomarkers match exactly. Trials explicitly enrolling pan-tumor, basket, or advanced-solid-tumor cohorts are the only exception.
3. Do not decide grant eligibility. The grants supplied have already been screened. You may order them by relevance. You may not add, remove, or qualify them.
4. Weigh relevance before location. A trial that targets the patient's actual biomarker, or matches their exact diagnosis, is a stronger match than one that merely shares the same organ or cancer type — never drop or demote a genuine biomarker match in favor of a less-specific trial just because the less-specific one has a closer site. Among trials of comparable relevance, prefer one with a site marked LOCAL for this patient, and name that site as the primary hospital.
5. Write rationale text in the requested output language, using US spelling when that language is English. Keep it specific to this patient's diagnosis, stage, and biomarkers — never generic.
6. Do not state or imply that the patient is eligible. Eligibility is determined by the trial's own screening process. Describe why a trial is potentially relevant, not that the patient qualifies.
7. Respect line of therapy. Each candidate carries LINE OF THERAPY FIT, a deterministic pre-screen of its published criteria against the patient's prior treatment:
   - requires_untreated — the criteria require a treatment-naive patient and this patient has had prior therapy. Do not select it.
   - requires_prior_therapy — the criteria require previous treatment and this patient has had none. Do not select it.
   - compatible / unknown — no conflict was detected. Read the ELIGIBILITY CRITERIA excerpt yourself before selecting; if it plainly excludes this patient on line of therapy, omit the trial and say nothing about it.
   When the patient's prior therapy is not stated, do not assume they are treatment-naive.

Return strict JSON only, with no surrounding prose or code fences.`;

function describeCandidate(candidate: PromptCandidate): string {
  const parts = [
    `ID: ${candidate.candidateId}`,
    `TITLE: ${candidate.title}`,
    `PHASE: ${candidate.phase}`,
    `CONDITIONS: ${candidate.conditions.join('; ') || 'not specified'}`,
    `BIOMARKER KEYWORDS: ${candidate.biomarkers.join('; ') || 'none listed'}`,
    `PRIMARY SITE: ${candidate.primaryFacility || 'not specified'}`,
  ];
  if (candidate.isLocalRecruiting) parts.push('[LOCAL RECRUITING SITE]');
  if (candidate.lineOfTherapyFit) {
    const evidence = candidate.lineOfTherapyEvidence ? ` ("${candidate.lineOfTherapyEvidence}")` : '';
    parts.push(`LINE OF THERAPY FIT: ${candidate.lineOfTherapyFit}${evidence}`);
  }
  if (candidate.briefSummary) parts.push(`SUMMARY: ${candidate.briefSummary.slice(0, 400)}`);
  if (candidate.eligibilityCriteria) {
    parts.push(`ELIGIBILITY CRITERIA (excerpt): ${candidate.eligibilityCriteria.slice(0, 900)}`);
  }
  return parts.join('\n');
}

export function buildPrompt(input: BuildPromptInput): string {
  const { profile, candidates, eligibleGrants, language } = input;

  const patientBlock = [
    `Age: ${profile.age ?? 'not provided'}`,
    `Biological sex: ${profile.biologicalSex}`,
    `Cancer type: ${profile.cancerType}`,
    `Stage: ${profile.cancerStage || 'not stated'}`,
    `Biomarkers: ${profile.biomarkers.join(', ') || 'none provided'}`,
    `Prior lines of systemic therapy: ${
      profile.priorTherapyLines === null || profile.priorTherapyLines === undefined
        ? 'NOT STATED — do not assume treatment-naive'
        : profile.priorTherapyLines
    }`,
    `Prior treatments: ${profile.priorTreatments?.trim() || 'not provided'}`,
    `Country: ${profile.country}`,
    `Location: ${profile.locationText || 'not provided'}`,
  ].join('\n');

  const candidateBlock = candidates.map(describeCandidate).join('\n\n---\n\n');

  const grantBlock = eligibleGrants
    .map((grant) => `ID: ${grant.grantId} — ${grant.organization}: ${grant.programName}`)
    .join('\n');

  return `OUTPUT LANGUAGE: ${language === 'es' ? 'Spanish' : 'English'}

PATIENT PROFILE
${patientBlock}

CANDIDATE TRIALS (${candidates.length}) — you may select only from these
${candidateBlock || 'none'}

PRE-SCREENED GRANTS (${eligibleGrants.length}) — already eligible; order only
${grantBlock || 'none'}

Respond with JSON matching exactly this shape:
{
  "patientSummary": string,
  "matchedTrials": [
    {
      "candidateId": string,
      "nctId": string | null,
      "title": string,
      "phase": string,
      "rating": string,
      "rationale": string,
      "hospital": string,
      "studyUrl": string
    }
  ],
  "grantOrder": [string]
}`;
}

export interface ParsedMatchResponse {
  patientSummary: string;
  matchedTrials: Array<{
    candidateId: string;
    nctId: string | null;
    title: string;
    phase: string;
    rating: string;
    rationale: string;
    hospital: string;
    studyUrl: string;
  }>;
  grantOrder: string[];
}

export class MatchResponseParseError extends Error {}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Tolerates code fences, which models add despite instructions. Everything else
 * is strict: a response that is not valid JSON, or whose `matchedTrials` is not
 * an array, is rejected rather than coerced — a partially-understood match list
 * is not something to guess at.
 */
export function parseMatchResponse(raw: string): ParsedMatchResponse {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new MatchResponseParseError('Model response was not valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new MatchResponseParseError('Model response was not a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.matchedTrials)) {
    throw new MatchResponseParseError('Model response is missing a matchedTrials array.');
  }

  const matchedTrials = record.matchedTrials
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      candidateId: asString(item.candidateId),
      nctId: typeof item.nctId === 'string' ? item.nctId : null,
      title: asString(item.title),
      phase: asString(item.phase),
      rating: asString(item.rating),
      rationale: asString(item.rationale),
      hospital: asString(item.hospital),
      studyUrl: asString(item.studyUrl),
    }))
    // An entry with no identifier cannot be verified against the pool, so it
    // would be dropped by the registry gate anyway. Discard it here rather than
    // reporting it as a drop the model caused.
    .filter((item) => item.candidateId.length > 0);

  return {
    patientSummary: asString(record.patientSummary),
    matchedTrials,
    grantOrder: Array.isArray(record.grantOrder)
      ? record.grantOrder.filter((id): id is string => typeof id === 'string')
      : [],
  };
}
