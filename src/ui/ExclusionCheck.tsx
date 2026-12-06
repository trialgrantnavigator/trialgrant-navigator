/**
 * Exclusion self-check modal.
 *
 * The criteria block on the card shows a trial's requirements; this lets
 * someone actually work through the exclusions one at a time, which is where
 * trials turn people away in practice.
 *
 * Two things in the design are load-bearing and should survive any redesign.
 * The warning sits above the list, not under the result, because it has to be
 * read before the answers are given rather than after a conclusion has already
 * formed. And the cleared state — every item marked "does not apply" — is
 * written as carefully as the flagged state: it must never read as a green
 * light, since the requirements a patient cannot self-assess are exactly the
 * ones missing from their own reckoning. See `lib/exclusionCheck.ts` for why
 * no verdict is produced at all.
 */

import { useState } from 'react';
import {
  buildQuestionList,
  summarizeExclusions,
  type ExclusionAnswer,
  type ExclusionAnswers,
} from '@/lib/exclusionCheck';
import type { Strings } from './strings';
import { Icon } from './Icon';

const CHOICES: ExclusionAnswer[] = ['applies', 'unsure', 'does_not_apply'];

export function ExclusionCheck({
  items,
  answers,
  onAnswersChange,
  trialTitle,
  trialId,
  studyUrl,
  onAskDoctor,
  t,
  onClose,
}: {
  items: string[];
  answers: ExclusionAnswers;
  onAnswersChange: (next: ExclusionAnswers) => void;
  trialTitle: string;
  trialId: string;
  studyUrl?: string;
  /** Flagged criteria, verbatim, for the clinician draft. */
  onAskDoctor: (questions: string[]) => void;
  t: Strings;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const summary = summarizeExclusions(items, answers);

  const label: Record<ExclusionAnswer, string> = {
    applies: t.exclApplies,
    unsure: t.exclUnsure,
    does_not_apply: t.exclDoesNotApply,
  };

  async function copyQuestions() {
    const text = buildQuestionList(
      items,
      answers,
      { trialTitle, trialId, studyUrl },
      {
        heading: t.exclQHeading,
        preamble: t.exclQPreamble,
        appliesHeading: t.exclQApplies,
        unsureHeading: t.exclQUnsure,
        source: t.exclQSource,
      },
    );
    if (text.length === 0) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="x" onClick={onClose} aria-label={t.close}>×</button>
        <h2>{t.exclTitle}</h2>
        <p className="muted">{t.exclIntro}</p>

        <div className="note warn" style={{ marginTop: 14 }}>
          <span className="ico"><Icon name="alert" /></span>
          <span>
            <strong>{t.exclWarnTitle}</strong>
            {t.exclWarnBody}
          </span>
        </div>

        <p className="excl-progress">{t.exclProgress(summary.answered, summary.total)}</p>

        <ol className="excl-list">
          {items.map((item, index) => (
            <li key={item.slice(0, 64)}>
              {/* Verbatim, like the card's criteria block — a paraphrase that
                  dropped a qualifier would change what is being answered. */}
              <p className="excl-text">{item}</p>
              <div className="excl-choices" role="group" aria-label={item.slice(0, 64)}>
                {CHOICES.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className={`excl-choice ${choice} ${answers[index] === choice ? 'on' : ''}`}
                    aria-pressed={answers[index] === choice}
                    onClick={() =>
                      onAnswersChange(
                        answers[index] === choice
                          ? Object.fromEntries(
                              Object.entries(answers).filter(([k]) => Number(k) !== index),
                            )
                          : { ...answers, [index]: choice },
                      )
                    }
                  >
                    {label[choice]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ol>

        {summary.flagged > 0 && (
          <div className="note warn">
            <span className="ico"><Icon name="pencil" /></span>
            <span>
              <strong>{t.exclFlaggedTitle(summary.flagged)} </strong>
              {t.exclFlaggedBody}
            </span>
          </div>
        )}

        {/* Deliberately not styled as a success state. */}
        {summary.allCleared && (
          <div className="note">
            <span className="ico">ⓘ</span>
            <span>
              <strong>{t.exclClearedTitle} </strong>
              {t.exclClearedBody}
            </span>
          </div>
        )}

        <div className="actions" style={{ marginTop: 14 }}>
          <button
            className="btn primary"
            disabled={summary.flagged === 0}
            onClick={() =>
              onAskDoctor(
                items.filter(
                  (_, i) => answers[i] === 'applies' || answers[i] === 'unsure',
                ),
              )
            }
          >
            {t.exclAskDoctor}
          </button>
          <button
            className="btn ghost"
            disabled={summary.flagged === 0}
            onClick={() => void copyQuestions()}
          >
            {copied ? <><Icon name="check" size={14} /> {t.exclCopied}</> : t.exclCopyQuestions}
          </button>
          {summary.answered > 0 && (
            <button className="btn ghost" onClick={() => onAnswersChange({})}>
              {t.exclReset}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
