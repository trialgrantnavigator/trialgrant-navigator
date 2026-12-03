/**
 * "What this trial involves", without AI: the trial's own ClinicalTrials.gov
 * record, fetched straight from the browser (as searches already are) and
 * shown as the registry states it.
 *
 * Replaced an AI rewording (2026-10-08, Connor). A 30-trial test showed the
 * rewording helped on jargon-heavy records but took over 45 seconds on 3 of
 * 30 (so a visitor saw nothing) and left gaps on 9; the registry's own
 * fields answer the questions people worry about most (placebo? chosen by
 * chance? what phase means) instantly, for free, and can't be wrong. The AI
 * version is in git history (commit "Explain: group labels quoted in the
 * prompt…") if it's wanted back.
 */

const FIELDS = [
  'protocolSection.statusModule.lastUpdatePostDateStruct',
  'protocolSection.designModule',
  'protocolSection.armsInterventionsModule',
].join(',');

export interface CtgovDetailsRecord {
  protocolSection?: {
    statusModule?: { lastUpdatePostDateStruct?: { date?: string } };
    designModule?: {
      phases?: string[];
      designInfo?: { allocation?: string; maskingInfo?: { masking?: string } };
      enrollmentInfo?: { count?: number; type?: string };
    };
    armsInterventionsModule?: {
      armGroups?: Array<{ label?: string; type?: string; description?: string; interventionNames?: string[] }>;
      interventions?: Array<{ type?: string; name?: string }>;
    };
  };
}

export interface TrialDetails {
  /** e.g. ['PHASE2', 'PHASE3']; empty when the registry gives none. */
  phases: string[];
  /** 'RANDOMIZED' | 'NON_RANDOMIZED' | 'NA', or null when not stated. */
  allocation: string | null;
  /** True only when the record names a placebo; false means none is listed. */
  placebo: boolean;
  /** 'NONE' | 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE', or null when not stated. */
  masking: string | null;
  enrollment: { count: number; estimated: boolean } | null;
  lastUpdate: string | null;
  /** Each group as the registry words it. */
  groups: { label: string; description: string; interventions: string[] }[];
}

export function trialDetails(record: CtgovDetailsRecord): TrialDetails {
  const p = record.protocolSection ?? {};
  const design = p.designModule ?? {};
  const arms = p.armsInterventionsModule ?? {};
  const placeboText = [
    ...(arms.interventions ?? []).flatMap((i) => [i.type ?? '', i.name ?? '']),
    ...(arms.armGroups ?? []).flatMap((a) => [a.type ?? '', a.label ?? '', ...(a.interventionNames ?? [])]),
  ].join(' ');
  const count = design.enrollmentInfo?.count;
  return {
    phases: (design.phases ?? []).filter((phase) => phase !== 'NA'),
    allocation: design.designInfo?.allocation ?? null,
    placebo: /placebo/i.test(placeboText),
    masking: design.designInfo?.maskingInfo?.masking ?? null,
    enrollment:
      typeof count === 'number' && count > 0 ? { count, estimated: design.enrollmentInfo?.type !== 'ACTUAL' } : null,
    lastUpdate: p.statusModule?.lastUpdatePostDateStruct?.date ?? null,
    groups: (arms.armGroups ?? [])
      .filter((a) => a.label)
      .map((a) => ({
        label: a.label ?? '',
        description: (a.description ?? '').trim(),
        // "Drug: Carboplatin" reads as a list of what's given; keep the
        // registry's own names, minus the type prefix.
        interventions: (a.interventionNames ?? []).map((n) => n.replace(/^[A-Za-z ]+:\s*/, '')),
      })),
  };
}

export async function fetchTrialDetails(nctId: string, signal?: AbortSignal): Promise<TrialDetails | null> {
  try {
    const response = await fetch(`https://clinicaltrials.gov/api/v2/studies/${nctId}?fields=${FIELDS}`, { signal });
    if (!response.ok) return null;
    return trialDetails((await response.json()) as CtgovDetailsRecord);
  } catch {
    return null;
  }
}
