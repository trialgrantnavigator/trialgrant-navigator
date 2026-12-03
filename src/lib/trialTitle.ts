/**
 * A registry title with its opening boilerplate removed, for the results
 * cards only. "A Study to Evaluate the Effectiveness and Safety of
 * Setidegrasib, Given With..." reads as "Setidegrasib, Given With...".
 *
 * Trimming only, never rewording (Connor, 2026-10-02): a plain-language
 * rewrite risks a confidently wrong summary of a trial someone may act on,
 * which is the "blank beats wrong" standard from redaction/extract.ts. So
 * this removes a fixed, allowlisted lead-in and nothing else. Anything it
 * does not recognize word for word is left as the registry wrote it, and
 * the full official title still goes into the doctor message, the printout,
 * and the registry link.
 */

/** Words allowed before "study" in a lead-in: articles, phase, and common
 *  design adjectives. Any other word there means this isn't boilerplate. */
const LEAD_WORD =
  /^(?:a|an|the|phase|[0-4]|[0-4]?[ab]|i{1,3}|iv|i{1,3}\/i{1,3}|[0-4]\/[0-4]|randomi[sz]ed|open[- ]label|multi[- ]?cent(?:er|re)|multi[- ]?national|single[- ]arm|double[- ]blind|placebo[- ]controlled|pilot|clinical|first[- ]in[- ]human|global|prospective|interventional|non[- ]randomi[sz]ed|dose[- ]escalation|dose[- ]expansion)$/i;

/** "study"/"trial" and the verb or preposition that follows it. */
const STUDY_HEAD =
  /^(?:study|trial)\s+(?:of|to\s+(?:evaluate|assess|investigate|compare|test|determine|explore|examine|study)|evaluating|assessing|investigating|comparing|testing)\s+/i;

/** "the safety and efficacy of", "the effectiveness of", and so on. */
const MEASURE =
  /^(?:the\s+)?(?:(?:safety|efficacy|effectiveness|tolerability|pharmacokinetics|pharmacodynamics|activity|feasibility|preliminary\s+efficacy|anti-?tumou?r\s+activity)(?:,\s*|\s+and\s+|\s*,\s*and\s+)?)+\s*of\s+/i;

/** Shorter than this after trimming, the original is clearer. */
const MIN_REMAINDER = 20;

export function displayTrialTitle(title: string): string {
  // Registry spacing quirks, "( RASolute 305 )", tidied regardless.
  const original = title.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();

  const studyAt = original.search(/\b(?:study|trial)\b/i);
  if (studyAt < 0) return original;

  const lead = original.slice(0, studyAt).trim().replace(/,/g, ' ');
  const leadWords = lead.length > 0 ? lead.split(/\s+/) : [];
  if (!leadWords.every((word) => LEAD_WORD.test(word))) return original;

  const afterLead = original.slice(studyAt);
  const head = STUDY_HEAD.exec(afterLead);
  if (!head) return original;

  let rest = afterLead.slice(head[0].length);
  const measure = MEASURE.exec(rest);
  if (measure) rest = rest.slice(measure[0].length);

  if (rest.length < MIN_REMAINDER) return original;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
