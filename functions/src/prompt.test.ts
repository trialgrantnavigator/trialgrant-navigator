import { describe, expect, it } from 'vitest';
import {
  MatchResponseParseError,
  SYSTEM_INSTRUCTION,
  buildPrompt,
  parseMatchResponse,
  type BuildPromptInput,
} from './prompt.js';

const INPUT: BuildPromptInput = {
  profile: {
    age: 60,
    biologicalSex: 'female',
    cancerType: 'Pancreatic Ductal Adenocarcinoma',
    cancerStage: 'Stage IV',
    biomarkers: ['KRAS G12D'],
    country: 'United States',
    locationText: 'Boston, MA 02115',
  },
  candidates: [
    {
      candidateId: 'NCT-SYN-10001',
      nctId: 'NCT-SYN-10001',
      title: 'A Study of a KRAS G12D Inhibitor',
      phase: 'Phase 1/Phase 2',
      conditions: ['Pancreatic Ductal Adenocarcinoma'],
      biomarkers: ['KRAS G12D'],
      briefSummary: 'Evaluates a mutant-selective inhibitor.',
      primaryFacility: 'Harborview Cancer Institute',
      isLocalRecruiting: true,
    },
  ],
  eligibleGrants: [
    { grantId: 'meridian_travel_trust', organization: 'Meridian Patient Travel Trust', programName: 'Trial Access Travel Grant' },
  ],
  language: 'en',
};

describe('system instruction', () => {
  it('states the grounding directives §6 Layer 1 requires', () => {
    expect(SYSTEM_INSTRUCTION).toMatch(/Never invent, alter, complete, or correct an identifier/i);
    expect(SYSTEM_INSTRUCTION).toMatch(/anatomical lock/i);
    expect(SYSTEM_INSTRUCTION).toMatch(/Do not decide grant eligibility/i);
  });

  it('forbids asserting patient eligibility', () => {
    // §1's conservative-matching principle: the tool surfaces possibilities, it
    // does not tell a patient they qualify for anything.
    expect(SYSTEM_INSTRUCTION).toMatch(/Do not state or imply that the patient is eligible/i);
  });

  it('states biomarker relevance outranks locality, not just a bare local preference', () => {
    // Found via a deliberate recheck (Profile #2): a trial with a genuine
    // biomarker match ranked #1 by the deterministic scorer -- passing every
    // safety gate -- still wasn't selected. The old wording ("Prefer trials
    // with a site marked LOCAL") gave the model an unconditional local
    // preference with nothing telling it a biomarker match should win first.
    expect(SYSTEM_INSTRUCTION).toMatch(/never drop or demote a genuine biomarker match/i);
    expect(SYSTEM_INSTRUCTION).toMatch(/Among trials of comparable relevance, prefer one with a site marked LOCAL/i);
  });
});

describe('buildPrompt', () => {
  it('includes the patient profile', () => {
    const prompt = buildPrompt(INPUT);
    expect(prompt).toContain('Pancreatic Ductal Adenocarcinoma');
    expect(prompt).toContain('Stage IV');
    expect(prompt).toContain('KRAS G12D');
  });

  it('lists candidates with their identifiers and structured conditions', () => {
    const prompt = buildPrompt(INPUT);
    expect(prompt).toContain('ID: NCT-SYN-10001');
    expect(prompt).toContain('CONDITIONS: Pancreatic Ductal Adenocarcinoma');
  });

  it('marks a local recruiting site', () => {
    expect(buildPrompt(INPUT)).toContain('[LOCAL RECRUITING SITE]');
  });

  it('presents grants as pre-screened and order-only', () => {
    const prompt = buildPrompt(INPUT);
    expect(prompt).toMatch(/PRE-SCREENED GRANTS/);
    expect(prompt).toMatch(/already eligible; order only/i);
  });

  it('switches output language', () => {
    expect(buildPrompt({ ...INPUT, language: 'es' })).toContain('OUTPUT LANGUAGE: Spanish');
    expect(buildPrompt(INPUT)).toContain('OUTPUT LANGUAGE: English');
  });

  it('handles an empty candidate list without emitting a malformed section', () => {
    const prompt = buildPrompt({ ...INPUT, candidates: [], eligibleGrants: [] });
    expect(prompt).toContain('CANDIDATE TRIALS (0)');
    expect(prompt).toContain('none');
  });

  it('does not include a missing age as the string "null"', () => {
    const prompt = buildPrompt({ ...INPUT, profile: { ...INPUT.profile, age: null } });
    expect(prompt).toContain('Age: not provided');
  });

  it('does not assert a stage when none was given, rather than sending an empty value', () => {
    // The intake form used to default its stage dropdown to 'Stage IV', so an
    // unstated stage silently reached this exact prompt as fact. Now that the
    // form defaults to blank, this must read honestly rather than as "Stage: ".
    const prompt = buildPrompt({ ...INPUT, profile: { ...INPUT.profile, cancerStage: '' } });
    expect(prompt).toContain('Stage: not stated');
  });
});

describe('parseMatchResponse', () => {
  const valid = JSON.stringify({
    patientSummary: 'Stage IV pancreatic adenocarcinoma with KRAS G12D.',
    matchedTrials: [
      {
        candidateId: 'NCT-SYN-10001',
        nctId: 'NCT-SYN-10001',
        title: 'A Study of a KRAS G12D Inhibitor',
        phase: 'Phase 1/Phase 2',
        rating: 'STRONG CANDIDATE',
        rationale: 'Targets the driver mutation.',
        hospital: 'Harborview Cancer Institute',
        studyUrl: '',
      },
    ],
    grantOrder: ['meridian_travel_trust'],
  });

  it('parses a well-formed response', () => {
    const parsed = parseMatchResponse(valid);
    expect(parsed.matchedTrials).toHaveLength(1);
    expect(parsed.grantOrder).toEqual(['meridian_travel_trust']);
  });

  it('tolerates markdown code fences', () => {
    expect(parseMatchResponse(`\`\`\`json\n${valid}\n\`\`\``).matchedTrials).toHaveLength(1);
  });

  it('rejects non-JSON rather than returning a partial result', () => {
    expect(() => parseMatchResponse('I found some trials for you!')).toThrow(MatchResponseParseError);
  });

  it('rejects a response missing the matchedTrials array', () => {
    expect(() => parseMatchResponse('{"patientSummary":"x"}')).toThrow(MatchResponseParseError);
  });

  it('drops an entry with no identifier', () => {
    const payload = JSON.stringify({
      matchedTrials: [{ title: 'Unnamed trial', rationale: 'Looks promising' }],
      grantOrder: [],
    });
    expect(parseMatchResponse(payload).matchedTrials).toHaveLength(0);
  });

  it('coerces missing string fields to empty rather than undefined', () => {
    const payload = JSON.stringify({ matchedTrials: [{ candidateId: 'NCT-SYN-1' }], grantOrder: [] });
    const trial = parseMatchResponse(payload).matchedTrials[0];
    expect(trial?.rationale).toBe('');
    expect(trial?.nctId).toBeNull();
  });

  it('ignores non-string entries in grantOrder', () => {
    const payload = JSON.stringify({ matchedTrials: [], grantOrder: ['a', 42, null, 'b'] });
    expect(parseMatchResponse(payload).grantOrder).toEqual(['a', 'b']);
  });
});
