/**
 * The phase line on each trial card: the phase, then what that phase means
 * in a few words (Connor, 2026-10-12). A card used to say only "Phase 1",
 * with the meaning behind Details, so it could read as "first choice".
 * The full sentence stays in "What this trial involves" (TrialExplainer).
 */

import type { Strings } from './strings';

export function phaseLine(phase: string, t: Strings): { label: string; meaning: string | null } {
  const value = phase.trim();
  if (value === '' || /^not applicable$/i.test(value)) return { label: t.phaseNone, meaning: null };
  if (/^early phase 1$/i.test(value)) return { label: t.phaseEarly, meaning: t.phaseShort.EARLY_PHASE1 ?? null };

  const numbers = [...value.matchAll(/phase\s*(\d)/gi)].map((m) => m[1]);
  const key = numbers.join('/');
  const meaning = t.phaseShort[key];
  if (numbers.length === 0 || !meaning) return { label: value, meaning: null };
  return { label: t.explainPhase(key), meaning };
}
