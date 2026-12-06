/**
 * Aggregate impact page. Design doc §11.
 *
 * Renders only running totals — there is no per-user record behind any number
 * here, and no way to query an individual's activity out of it. Narrow
 * breakdowns pass through small-number suppression before display, because a
 * specific cancer type in a specific country at a count of one or two can
 * identify a person even with no name attached.
 */

import { useEffect, useState } from 'react';
import { loadImpactMetrics, type ImpactMetrics } from '@/lib/firestoreData';
import { suppressSmall, SUPPRESSION_THRESHOLD } from '@/lib/metrics';
import type { Strings } from './strings';
import { FEEDBACK_QUESTIONS, type FeedbackQuestion } from '../../functions/src/feedback';
import { Icon } from './Icon';

const GROUP_LABELS: Record<string, string> = {
  lung: 'Lung',
  breast: 'Breast',
  pancreatic: 'Pancreatic',
  colorectal: 'Colorectal',
  gastric: 'Gastric',
  prostate: 'Prostate',
  ovarian: 'Ovarian',
  melanoma: 'Melanoma',
  renal: 'Kidney',
  bladder: 'Bladder',
  leukemia: 'Blood cancers',
  cns: 'Brain & CNS',
  other: 'Other / not categorized',
};

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <div className="stat-v">{value.toLocaleString()}</div>
      <div className="stat-l">{label}</div>
    </div>
  );
}

function Breakdown({ title, entries }: { title: string; entries: Array<[string, number]> }) {
  if (entries.length === 0) return null;
  const max = Math.max(...entries.map(([, n]) => n), 1);

  return (
    <div style={{ marginTop: 22 }}>
      <h2 className="impact-sub">{title}</h2>
      <div style={{ marginTop: 10 }}>
        {entries.map(([key, count]) => (
          <div key={key} className="bar-row">
            <div className="bar-label">{GROUP_LABELS[key] ?? key}</div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${Math.max(3, (count / max) * 100)}%` }} />
            </div>
            <div className="bar-count">{suppressSmall(count)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Results-page feedback: each question's answers with counts, then the
 *  same answers split by who is searching. Totals only (feedback.ts). */
function FeedbackTotals({ t, metrics }: { t: Strings; metrics: ImpactMetrics }) {
  const count = (key: string, source: Record<string, number>) => Number(source[key] ?? 0);
  const questions = Object.keys(FEEDBACK_QUESTIONS) as FeedbackQuestion[];
  const roles = FEEDBACK_QUESTIONS.role;
  return (
    <div className="impact-feedback">
      <h2 className="impact-sub">{t.impactFeedbackTitle}</h2>
      <p className="muted">{t.impactFeedbackResponses(count('responses', metrics.feedback))}</p>
      {questions.map((q) => (
        <div key={q} className="impact-fb-q">
          <h3>{t.fbQuestion[q]}</h3>
          <ul>
            {FEEDBACK_QUESTIONS[q].map((a) => (
              <li key={a}>
                <span>{t.fbAnswer[q][a as never]}</span>
                <strong>{count(`${q}_${a}`, metrics.feedback)}</strong>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <h3>{t.impactFeedbackByRole}</h3>
      <div className="impact-fb-table-wrap" tabIndex={0} role="region" aria-label={t.impactFeedbackByRole}>
        <table className="impact-fb-table">
          <thead>
            <tr>
              <th><span className="sr">{t.impactFeedbackAnswer}</span></th>
              {roles.map((r) => <th key={r}>{t.fbAnswer.role[r]}</th>)}
            </tr>
          </thead>
          <tbody>
            {/* Each question gets a heading row: several answer to more than
                one question ("Yes", "No"), so a bare answer row was ambiguous. */}
            {questions.filter((q) => q !== 'role').flatMap((q) => [
              <tr key={q} className="impact-fb-group">
                <th scope="rowgroup" colSpan={roles.length + 1}>{t.fbQuestion[q]}</th>
              </tr>,
              ...FEEDBACK_QUESTIONS[q].map((a) => (
                <tr key={`${q}_${a}`}>
                  <th scope="row">{t.fbAnswer[q][a as never]}</th>
                  {roles.map((r) => <td key={r}>{count(`${r}__${q}_${a}`, metrics.feedbackByRole)}</td>)}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Impact({ t }: { t: Strings }) {
  const [metrics, setMetrics] = useState<ImpactMetrics | null>(null);

  useEffect(() => {
    void loadImpactMetrics().then(setMetrics);
  }, []);

  if (!metrics) {
    return (
      <div className="card">
        <p className="muted">{t.impactLoading}</p>
      </div>
    );
  }

  const groups = Object.entries(metrics.cancerGroups).sort((a, b) => b[1] - a[1]);
  const countries = Object.entries(metrics.countries).sort((a, b) => b[1] - a[1]);
  const isEmpty = metrics.sessionsCompleted === 0 && metrics.siteVisits === 0;

  return (
    <>
      <div className="section-head">
        <h1>{t.impactTitle}</h1>
      </div>
      <p className="muted" style={{ marginTop: 6 }}>{t.impactSubtitle}</p>

      <div className="card">
        {isEmpty ? (
          <p className="muted">{t.impactEmpty}</p>
        ) : (
          <div className="stats">
            <Stat value={metrics.siteVisits} label={t.impactVisits} />
            <Stat value={metrics.sessionsCompleted} label={t.impactSessions} />
            <Stat value={metrics.trialsSurfaced} label={t.impactTrials} />
            <Stat value={metrics.grantsSurfaced} label={t.impactGrants} />
          </div>
        )}

        {metrics.sessionsCompleted > 0 && (
          <>
            <Breakdown title={t.impactByCancer} entries={groups} />
            <Breakdown title={t.impactByCountry} entries={countries} />
          </>
        )}

        {(metrics.feedback.responses ?? 0) > 0 && <FeedbackTotals t={t} metrics={metrics} />}

        <div className="note info" style={{ marginTop: 22 }}>
          <span className="ico"><Icon name="lock" /></span>
          <span>
            <strong>{t.impactPrivacyTitle}</strong>{' '}
            {t.impactPrivacyBody(SUPPRESSION_THRESHOLD)}
          </span>
        </div>
      </div>
    </>
  );
}
