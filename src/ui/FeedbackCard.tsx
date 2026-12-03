/**
 * Optional, tap-only feedback at the end of the results (feedback.ts has the
 * questions and why there is no text box). Answers are sent once, as part of
 * the anonymous running totals, and shown on the Impact page.
 */

import { useState } from 'react';
import { FEEDBACK_QUESTIONS, type FeedbackAnswers, type FeedbackQuestion } from '../../functions/src/feedback';
import { reportFeedback } from '@/lib/metrics';
import { getAppCheckToken } from '@/lib/firebase';
import type { Strings } from './strings';

const ORDER: FeedbackQuestion[] = ['helpful', 'role', 'plan', 'travel'];

export function FeedbackCard({ t, showTravel }: { t: Strings; showTravel: boolean }) {
  const [answers, setAnswers] = useState<FeedbackAnswers>({});
  const [sent, setSent] = useState(false);
  const questions = ORDER.filter((q) => q !== 'travel' || showTravel);

  if (sent) {
    return (
      <section className="card feedback-card" aria-live="polite">
        <p className="feedback-thanks">{t.fbThanks}</p>
      </section>
    );
  }

  return (
    <section className="card feedback-card">
      <h3>{t.fbTitle}</h3>
      <p className="muted">{t.fbIntro}</p>
      {questions.map((question) => (
        <fieldset key={question} className="feedback-q">
          <legend>{t.fbQuestion[question]}</legend>
          <div className="feedback-options">
            {FEEDBACK_QUESTIONS[question].map((answer) => {
              const on = answers[question] === answer;
              return (
                <button
                  key={answer}
                  type="button"
                  aria-pressed={on}
                  className={on ? 'on' : ''}
                  onClick={() => setAnswers((prev) => ({ ...prev, [question]: on ? undefined : answer }))}
                >
                  {t.fbAnswer[question][answer as never]}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <button
        className="btn primary"
        disabled={!Object.values(answers).some(Boolean)}
        onClick={() => {
          void reportFeedback({
            answers,
            baseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
            getAppCheckToken,
          });
          setSent(true);
        }}
      >
        {t.fbSend}
      </button>
    </section>
  );
}
