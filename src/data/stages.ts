/** The stage options on the search form. Labels live in strings.ts (stageNames). */
export const STAGES = ['Stage I', 'Stage II', 'Stage III', 'Stage IV', 'Not applicable'] as const;

/**
 * A stage as shown in the screen's language (Muse, 2026-12-03: "Stage IV"
 * stayed English in the Spanish results summary). English shows the stage
 * as read; Spanish uses the form's own names, and "Estadio" for a substage
 * the form doesn't list ("Stage IIB" -> "Estadio IIB").
 */
export function stageLabel(stage: string, names: Record<string, string>, language: 'en' | 'es'): string {
  if (language !== 'es') return stage;
  return names[stage] ?? stage.replace(/^Stage\b/, 'Estadio');
}
