import { describe, expect, it } from 'vitest';
import {
  DRAFT_SYSTEM_INSTRUCTION,
  DraftParseError,
  buildDraftPrompt,
  parseDraftResponse,
  type DraftContext,
} from './draftPrompt.js';

const BASE: DraftContext = {
  kind: 'clinician',
  language: 'en',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D'],
  priorTherapyLines: 2,
  trialTitle: 'A Phase 2 Study of VS-7375',
  trialId: 'NCT07644559',
  trialUrl: 'https://clinicaltrials.gov/study/NCT07644559',
  trialSite: 'Northwestern Memorial Hospital, Chicago',
};

describe('draft system instruction', () => {
  it('forbids asserting eligibility', () => {
    // The patient sends this under their own name to someone who will act on
    // it, so an eligibility claim the app cannot support is the core risk.
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/Never state or imply that the patient is eligible/i);
  });

  it('forbids inventing identifying or clinical details', () => {
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/Never invent a name, date of birth, contact detail/i);
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/placeholders/i);
  });

  it('forbids implying the trial was vetted or endorsed', () => {
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/checked, approved, endorsed, or recommended/i);
  });

  it('requires disclosing that this came from a registry search tool', () => {
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/public registry search tool/i);
  });

  it('forbids clinical opinion and pressure language', () => {
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/Never recommend a treatment/i);
    expect(DRAFT_SYSTEM_INSTRUCTION).toMatch(/No pressure, no urgency/i);
  });
});

describe('buildDraftPrompt', () => {
  it('includes the trial details for a clinician draft', () => {
    const prompt = buildDraftPrompt(BASE);
    expect(prompt).toContain('NCT07644559');
    expect(prompt).toContain('A Phase 2 Study of VS-7375');
    expect(prompt).toMatch(/oncologist or care team/i);
  });

  it('carries flagged exclusion criteria through as questions, not as a verdict', () => {
    const prompt = buildDraftPrompt({
      ...BASE,
      exclusionQuestions: [
        'Have known active CNS metastases and/or carcinomatous meningitis.',
        'Have significant cardiovascular disease.',
      ],
    });
    expect(prompt).toContain('carcinomatous meningitis');
    expect(prompt).toContain('significant cardiovascular disease');
    // The instruction that keeps a self-marked checkbox from becoming a
    // statement of ineligibility in an email sent under the patient's name.
    expect(prompt).toMatch(/do NOT conclude the\s+patient is ineligible/i);
    expect(prompt).toMatch(/Do NOT state that any of them applies/i);
  });

  it('leaves the prompt untouched when nothing was flagged', () => {
    expect(buildDraftPrompt(BASE)).not.toMatch(/EXCLUSION CRITERIA THE PATIENT/);
    expect(buildDraftPrompt({ ...BASE, exclusionQuestions: [] })).not.toMatch(
      /EXCLUSION CRITERIA THE PATIENT/,
    );
  });

  it('never attaches exclusion questions to a grant draft', () => {
    const prompt = buildDraftPrompt({
      ...BASE,
      kind: 'grant',
      programName: 'Trial Access Travel Grant',
      exclusionQuestions: ['Have known active CNS metastases.'],
    });
    expect(prompt).not.toContain('CNS metastases');
  });

  it('includes the programme details for a grant draft', () => {
    const prompt = buildDraftPrompt({
      ...BASE,
      kind: 'grant',
      programName: 'Trial Access Travel Grant',
      organization: 'Meridian Patient Travel Trust',
    });
    expect(prompt).toContain('Trial Access Travel Grant');
    expect(prompt).toContain('Meridian Patient Travel Trust');
    expect(prompt).toMatch(/financial assistance program/i);
  });

  it('states plainly that the patient is not claiming eligibility', () => {
    expect(buildDraftPrompt(BASE)).toMatch(/not claiming to be eligible/i);
    expect(buildDraftPrompt({ ...BASE, kind: 'grant' })).toMatch(/Do not claim they qualify/i);
  });

  it('warns the model not to assume untreated when prior therapy was not stated', () => {
    const prompt = buildDraftPrompt({ ...BASE, priorTherapyLines: null });
    expect(prompt).toMatch(/not stated — do not assume untreated/i);
  });

  it('carries the stated prior therapy through', () => {
    expect(buildDraftPrompt(BASE)).toMatch(/Prior lines of therapy: 2/);
  });

  it('switches language', () => {
    expect(buildDraftPrompt({ ...BASE, language: 'es' })).toContain('LANGUAGE: Spanish');
    expect(buildDraftPrompt(BASE)).toContain('LANGUAGE: English');
  });

  it('never fabricates a value for a missing field', () => {
    const sparse = buildDraftPrompt({
      ...BASE,
      trialTitle: undefined,
      trialSite: undefined,
      biomarkers: [],
    });
    expect(sparse).toMatch(/Title: not stated/);
    expect(sparse).toMatch(/Site listed: not stated/);
    expect(sparse).toMatch(/Biomarkers: none stated/);
  });
});

describe('parseDraftResponse', () => {
  const valid = JSON.stringify({ subject: 'Trial to review', body: 'Dear [Doctor], …' });

  it('parses a well-formed draft', () => {
    expect(parseDraftResponse(valid)).toEqual({ subject: 'Trial to review', body: 'Dear [Doctor], …' });
  });

  it('tolerates code fences', () => {
    expect(parseDraftResponse(`\`\`\`json\n${valid}\n\`\`\``).subject).toBe('Trial to review');
  });

  it('rejects non-JSON rather than sending prose as an email body', () => {
    expect(() => parseDraftResponse("Here's your email!")).toThrow(DraftParseError);
  });

  it('rejects a draft with no body', () => {
    expect(() => parseDraftResponse('{"subject":"Hi","body":""}')).toThrow(DraftParseError);
  });

  it('tolerates a missing subject but keeps the body', () => {
    expect(parseDraftResponse('{"body":"Dear [Doctor]"}')).toEqual({ subject: '', body: 'Dear [Doctor]' });
  });
});
