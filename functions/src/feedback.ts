/**
 * The results-page feedback questions: the single list both the server's
 * allowlist and the page's buttons are built from, so they can't drift.
 *
 * Tap-only by design (Connor, 2026-10-06). No free text, because a text box
 * that saves to our database is the first place a patient's diagnosis or
 * name could end up stored on our side; written feedback goes by email
 * (FloatingHelp.tsx). Answers are stored only as running totals, like the
 * search counters (§11): one count per answer, plus each answer broken down
 * by who is searching. Nothing per person, nothing per search.
 *
 * Imported by the web app too (src/ui/FeedbackCard.tsx), so this file must
 * stay plain TypeScript with no imports.
 */

export const FEEDBACK_QUESTIONS = {
  helpful: ['more', 'same', 'less', 'first'],
  role: ['self', 'family', 'professional'],
  plan: ['yes', 'maybe', 'no'],
  travel: ['yes', 'not_needed', 'no', 'not_looked'],
} as const;

export type FeedbackQuestion = keyof typeof FEEDBACK_QUESTIONS;
export type FeedbackAnswers = {
  [Q in FeedbackQuestion]?: (typeof FEEDBACK_QUESTIONS)[Q][number];
};

/** Keeps only known questions with known answers; anything else is dropped. */
export function cleanFeedback(raw: unknown): FeedbackAnswers {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out as FeedbackAnswers;
  for (const [question, allowed] of Object.entries(FEEDBACK_QUESTIONS)) {
    const value = (raw as Record<string, unknown>)[question];
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) out[question] = value;
  }
  return out as FeedbackAnswers;
}
