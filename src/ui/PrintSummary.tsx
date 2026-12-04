/**
 * Printable / save-as-PDF summary, rendered hidden and revealed only by print CSS.
 *
 * A printed page is stripped of every contextual cue the app provides — no
 * banners, no expandable caveats, nobody to ask. It also carries more apparent
 * authority than a screen simply by being on paper in a doctor's hands. So the
 * disclaimer leads rather than trails, identifiers are absent, and the trial
 * entries state registry facts rather than recommendations.
 */

import { formatSiteDistance } from '@/lib/trialLogistics';
import type { PatientProfile } from '@/types';
import { primarySite } from '@/lib/retrieval';
import { buildQuestions } from '@/lib/printSummary';
import { stageLabel } from '@/data/stages';
import type { PipelineResult } from '@/lib/pipeline';
import type { Strings } from './strings';

export function PrintSummary({
  profile,
  result,
  t,
  language,
}: {
  profile: PatientProfile;
  result: PipelineResult;
  t: Strings;
  /** The language on screen, not the one the search ran in (2026-12-03). */
  language: 'en' | 'es';
}) {
  const groups = buildQuestions({ profile, result, language });
  const printed = new Date().toISOString().slice(0, 10);

  return (
    <div className="print-only">
      <div className="print-head">
        <h1>{t.printTitle}</h1>
        <p className="print-disclaimer">{t.printDisclaimer}</p>
      </div>

      <section>
        <h2>{t.printProfile}</h2>
        <table className="print-kv">
          <tbody>
            <tr><th>{t.fieldCancerType}</th><td>{profile.cancerType || '—'}</td></tr>
            <tr><th>{t.fieldStage}</th><td>{profile.cancerStage ? stageLabel(profile.cancerStage, t.stageNames, language) : '—'}</td></tr>
            <tr><th>{t.fieldAge}</th><td>{profile.age ?? '—'}</td></tr>
            <tr>
              <th>{t.fieldBiomarkers}</th>
              <td>{profile.biomarkers.join(', ') || '—'}</td>
            </tr>
            <tr>
              <th>{t.fieldPriorLines}</th>
              <td>
                {profile.priorTherapyLines === null
                  ? t.printNotStated
                  : profile.priorTherapyLines}
                {profile.priorTreatments ? ` — ${profile.priorTreatments}` : ''}
              </td>
            </tr>
            <tr><th>{t.fieldLocation}</th><td>{profile.locationText || (t.countryNames[profile.country] ?? profile.country)}</td></tr>
          </tbody>
        </table>
        <p className="print-note">{t.printGeneratedOn(printed)}</p>
      </section>

      <section>
        <h2>{t.printTrials(result.report.kept.length)}</h2>
        {result.report.kept.length === 0 ? (
          <p>{t.printNoTrials}</p>
        ) : (
          <ol className="print-list">
            {result.report.kept.map((item) => {
              const site = primarySite(item.candidate);
              return (
                <li key={item.trial.candidateId}>
                  <div className="print-trial-title">{item.trial.title}</div>
                  <div className="print-meta">
                    {[item.trial.nctId ?? item.candidate.localTrialId, item.trial.phase]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {site && (
                    <div className="print-meta">
                      {[site.facility, site.city, site.state, site.country]
                        .filter(Boolean)
                        .join(', ')}
                      {site.distanceMiles !== null
                        ? ` — ${formatSiteDistance(site.distanceMiles, t.siteSameCity)}`
                        : ''}
                    </div>
                  )}
                  {item.trial.studyUrl && <div className="print-url">{item.trial.studyUrl}</div>}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {result.grants.length > 0 && (
        <section>
          <h2>{t.printGrants(result.grants.length)}</h2>
          <ol className="print-list">
            {result.grants.map(({ grant, distanceCheck }) => (
              <li key={grant.grantId}>
                <div className="print-trial-title">{grant.programName}</div>
                <div className="print-meta">
                  {grant.organization}
                  {grant.maxGrantAmount > 0
                    ? ` — up to ${grant.currency} ${grant.maxGrantAmount.toLocaleString()}`
                    : ''}
                </div>
                {distanceCheck === 'unverified' && (
                  <div className="print-meta">{t.printDistanceUnverified}</div>
                )}
                <div className="print-url">{grant.applicationUrl}</div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="print-questions">
        <h2>{t.printQuestions}</h2>
        <p className="print-note">{t.printQuestionsIntro}</p>
        {groups.map((group) => (
          <div key={group.heading} className="print-qgroup">
            <h3>{group.heading}</h3>
            <ul className="print-list">
              {group.questions.map((q) => (
                <li key={q}>
                  <span className="print-check" aria-hidden="true" /> {q}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p className="print-footer">{t.printFooter}</p>
    </div>
  );
}
