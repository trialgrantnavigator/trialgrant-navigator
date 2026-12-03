/**
 * Outreach draft generation — clinician inquiry and grant-program inquiry.
 *
 * The constraint that shapes this whole file: a drafted email is sent by the
 * patient, under their own name, to someone who will act on it. So the draft
 * must never assert something the app cannot know.
 *
 * Concretely, it must not claim the patient is eligible, must not recommend a
 * treatment, must not invent a name, contact detail, or clinical history, and
 * must not imply the trial was vetted by anyone. It asks the recipient to
 * assess — which is the true and useful thing a patient can say.
 *
 * Pure functions, no I/O, so both halves are testable without a key.
 */

export type DraftKind = 'clinician' | 'grant';

export interface DraftContext {
  kind: DraftKind;
  language: 'en' | 'es';
  /** Cancer type, stage and biomarkers as entered. Never a name or contact detail. */
  cancerType: string;
  cancerStage: string;
  biomarkers: string[];
  priorTherapyLines: number | null;
  /** Trial drafts only. */
  trialTitle?: string;
  trialId?: string;
  trialUrl?: string;
  trialSite?: string;
  /**
   * Exclusion criteria the patient marked as possibly applying to them, or was
   * unsure about, in the self-check. Their own words are never added — these
   * are the trial's published criteria, verbatim. Trial drafts only.
   */
  exclusionQuestions?: string[];
  /** Grant drafts only. */
  programName?: string;
  organization?: string;
}

export const DRAFT_SYSTEM_INSTRUCTION = `You draft short, plain, respectful emails on behalf of a cancer patient or their caregiver. The patient will review, fill in their own details, and send it themselves.

ABSOLUTE RULES:
1. Never state or imply that the patient is eligible for anything. Eligibility is for the recipient to assess. Ask, do not assert.
2. Never recommend a treatment, rank options, or give clinical opinion.
3. Never invent a name, date of birth, contact detail, medical record number, hospital, or any clinical fact you were not given. Use square-bracket placeholders the patient fills in, such as [Your name] and [Your phone number].
4. Never claim the trial or program has been checked, approved, endorsed, or recommended by anyone.
5. Say plainly that the patient found this through a public registry search tool, so the recipient knows where it came from and can weigh it accordingly.
6. Keep it short — under 200 words. Busy clinicians and small non-profits read short emails.
7. Be warm but not effusive. No pressure, no urgency language, no emotional appeals.
8. Write in the requested language, using US spelling when that language is English.

Return strict JSON only, no code fences:
{"subject": string, "body": string}`;

function patientBlock(ctx: DraftContext): string {
  const lines = [
    `Diagnosis: ${ctx.cancerType || 'not stated'}`,
    `Stage: ${ctx.cancerStage || 'not stated'}`,
    `Biomarkers: ${ctx.biomarkers.length > 0 ? ctx.biomarkers.join(', ') : 'none stated'}`,
    `Prior lines of therapy: ${
      ctx.priorTherapyLines === null ? 'not stated — do not assume untreated' : ctx.priorTherapyLines
    }`,
  ];
  return lines.join('\n');
}

/**
 * The exclusion criteria the patient flagged in the self-check, as questions
 * for the clinician.
 *
 * Framed as "raise these as questions", never as "the patient is excluded":
 * the self-check reaches no verdict precisely because most of these need a
 * clinician to settle, and a draft that announced the patient was ineligible
 * would launder a guess into a statement sent under their own name. Empty
 * string when nothing was flagged, so the prompt is unchanged for everyone who
 * did not use the self-check.
 */
function exclusionBlock(ctx: DraftContext): string {
  const questions = ctx.exclusionQuestions ?? [];
  if (questions.length === 0) return '';

  const list = questions.map((q) => `- ${q}`).join('\n');
  return `
EXCLUSION CRITERIA THE PATIENT WANTS TO ASK ABOUT
These are the trial's own published exclusion criteria. The patient marked
them as possibly applying to them, or was unsure. Ask the clinician to check
each one. Do NOT state that any of them applies, and do NOT conclude the
patient is ineligible — the patient marked these without clinical assessment,
and several may need test results to answer.
${list}
`;
}

export function buildDraftPrompt(ctx: DraftContext): string {
  const language = ctx.language === 'es' ? 'Spanish' : 'English';

  if (ctx.kind === 'grant') {
    return `LANGUAGE: ${language}
TASK: Draft an email from a patient (or their caregiver) to a financial assistance program, asking whether they might qualify and what the application involves.

PROGRAM
Name: ${ctx.programName ?? 'not stated'}
Organization: ${ctx.organization ?? 'not stated'}

PATIENT SITUATION (only what was entered — do not add to it)
${patientBlock(ctx)}

The patient is considering traveling for a clinical trial and wants to know about travel or lodging support. Ask about eligibility, what documentation is needed, and typical timelines. Do not claim they qualify.`;
  }

  return `LANGUAGE: ${language}
TASK: Draft an email from a patient (or their caregiver) to their own oncologist or care team, asking them to review a clinical trial the patient found and say whether it is worth pursuing.

TRIAL
Title: ${ctx.trialTitle ?? 'not stated'}
Registry ID: ${ctx.trialId ?? 'not stated'}
Registry link: ${ctx.trialUrl || 'not available'}
Site listed: ${ctx.trialSite ?? 'not stated'}

PATIENT SITUATION (only what was entered — do not add to it)
${patientBlock(ctx)}
${exclusionBlock(ctx)}
The patient wants their clinician's view on whether this is a realistic option, what would rule them out, and what the next step would be. The patient is not claiming to be eligible.`;
}

export interface ParsedDraft {
  subject: string;
  body: string;
}

export class DraftParseError extends Error {}

/**
 * Strict about shape, tolerant about fences. A half-understood draft is worse
 * than none here, because the patient may send it without reading closely.
 */
export function parseDraftResponse(raw: string): ParsedDraft {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new DraftParseError('Draft response was not valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new DraftParseError('Draft response was not a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const subject = typeof record.subject === 'string' ? record.subject.trim() : '';
  const body = typeof record.body === 'string' ? record.body.trim() : '';

  if (body.length === 0) throw new DraftParseError('Draft response contained no body.');

  return { subject, body };
}
