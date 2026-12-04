/**
 * Results rendering. Carries three obligations from earlier phases:
 *  - §6.1  counts, never identities, and the three empty outcomes distinguished
 *  - §6 rec 4  a check that did not run must not read as a check that passed
 *  - §3.4.2  the grant distance state must be surfaced, not hidden
 */

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  buildDirectionsUrl,
  coversTravel,
  type EligibleGrant,
  type GateReport,
  type KeptTrial,
} from '@/lib/gates';
import { fetchPublicationSummary, nearSiteLabel, primarySite, type PublicationSummary } from '@/lib/retrieval';
import { stageLabel } from '@/data/stages';
import { parseCriteria, hasCriteria } from '@/lib/criteria';
import { exclusionItems, summarizeExclusions, type ExclusionAnswers } from '@/lib/exclusionCheck';
import {
  displayContactName,
  formatSiteDistance,
  staleStatus,
  studyContact,
  travelHelpForTrial,
} from '@/lib/trialLogistics';
import { groupTrials, flattenGroups, type TrialGroupKey } from '@/lib/matching/grouping';
import { filterOptions, matchesFilter, type TrialFilter } from '@/lib/matching/filters';
import { ratingLabel, toRatingTier } from '@/lib/matching/rating';
import { biomarkerHits } from '@/lib/matching/score';
import { displayTrialTitle } from '@/lib/trialTitle';
import type { PipelineResult, ResultSummary } from '@/lib/pipeline';
import { placeOptions, suggestLocation } from '@/lib/retrieval/citySuggest';
import { FeedbackCard } from './FeedbackCard';
import { healthCoverage } from '@/lib/healthCoverage';
import { trialHelpFor } from '@/lib/trialHelp';
import { isLiveSite } from '@/lib/liveSite';
import { grantText } from '@/lib/normalize';
import type { PatientProfile, TrialCandidate } from '@/types';
import { PrintSummary } from './PrintSummary';
import { DraftModal } from './DraftModal';
import { ExclusionCheck } from './ExclusionCheck';
import { TrialExplainer } from './TrialExplainer';
import { phaseLine } from './phaseLabel';
import type { DraftRequest } from '@/types';
import type { MatchDegradeReason } from '@/lib/matching/proxyProvider';
import type { Strings } from './strings';

const PAGE = 10;

type IconName = 'pin' | 'phone' | 'mail' | 'route' | 'bookmark' | 'check' | 'print' | 'arrow';
const ICON_PATHS: Record<IconName, ReactNode> = {
  pin: (<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>),
  route: <path d="M3 11l18-8-8 18-2-8z" />,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  print: (<><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

/** Stroke icons in place of emoji glyphs, which the site copy rules rule out. */
/**
 * Internal diagnostic, shown only when the page address carries `?diag`.
 * Patients never see it: §6.1 (confirmed by Connor) reports removed trials
 * as a count, never by name, so a trial a safety check flagged isn't
 * presented as something to pursue. Added 2026-10-03 to find out why
 * NCT05855200 (Profile #2) is sometimes removed on Connor's live runs, a
 * behavior that only shows on the real AI path, which no automated test
 * here can reach. English only and unstyled on purpose: it is a tool, not
 * site copy.
 */
function showDiagnostics(): boolean {
  try {
    return new URLSearchParams(window.location.search).has('diag');
  } catch {
    return false;
  }
}

function DroppedDiagnostics({ dropped }: { dropped: PipelineResult['report']['dropped'] }) {
  return (
    <div className="muted" data-testid="dropped-diagnostics">
      <p>
        <strong>Diagnostic (only shown with ?diag): {dropped.length} removed by safety checks</strong>
      </p>
      {dropped.map((d) => (
        <p key={`${d.trial.candidateId}-${d.reason}`}>
          {d.trial.nctId} · {d.reason} · {d.detail}
          <br />
          AI rating: {d.trial.rating || '(none)'}
          <br />
          Explanation: {d.trial.rationale || '(none)'}
        </p>
      ))}
    </div>
  );
}

function Icon({ name }: { name: IconName }) {
  return (
    <svg className="ico-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

/** Dialable digits only; an extension is dropped rather than mis-dialed. */
function telHref(phone: string): string {
  const main = phone.split(/\s*ext\.?\s*/i)[0] ?? phone;
  return main.replace(/[^\d+]/g, '');
}

/**
 * Which registry (or registries) to show. A trial listed in more than one is
 * a stronger result than one listed in only one, which is why every source
 * that named it — not just `candidate.source` — is shown.
 */
function sourceLabel(candidate: TrialCandidate, t: Strings): string {
  const labels: Record<'clinicaltrials_gov' | 'nci_ctrp' | 'isrctn', string> = {
    clinicaltrials_gov: t.srcCtgov,
    nci_ctrp: t.srcNci,
    isrctn: t.srcIsrctn,
  };
  const sources = new Set<'clinicaltrials_gov' | 'nci_ctrp' | 'isrctn'>();
  if (candidate.source !== 'firestore_supplemental') sources.add(candidate.source);
  for (const s of candidate.corroboratedBy ?? []) {
    if (s !== 'firestore_supplemental') sources.add(s);
  }
  return [...sources].map((s) => labels[s]).join(' + ');
}

/**
 * Three lines at most until opened. Registry titles run to eight lines on a
 * phone (Connor, 2026-11-04: one pushed the hospital off the first screen).
 * Shortened by hiding, never by rewording: the words stay the registry's
 * (lib/trialTitle.ts), and screen readers get them all either way. The toggle
 * appears only when the title really is cut, measured rather than guessed from
 * its length, since that depends on the screen width and the font.
 */
function TrialTitle({ title, t }: { title: string; t: Strings }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const element = heading.current;
    if (!element || expanded) return;
    const measure = () => setClipped(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, title]);

  const toggle = () => setExpanded((value) => !value);
  return (
    <>
      <h3
        ref={heading}
        className={`trial-title${expanded ? '' : ' clamped'}${clipped ? ' can-toggle' : ''}`}
        onClick={clipped ? toggle : undefined}
      >
        {title}
      </h3>
      {clipped && (
        <button type="button" className="title-toggle" aria-expanded={expanded} onClick={toggle}>
          {expanded ? t.titleShowLess : t.titleShowFull}
        </button>
      )}
    </>
  );
}

function TrialCard({
  item,
  t,
  isLead,
  organLockApplied,
  patientLocation,
  onDraft,
  language,
  grants,
  isNew,
  patientCountryCode,
  profile,
}: {
  item: KeptTrial;
  /** Not seen the last time this saved search ran. */
  isNew: boolean;
  patientCountryCode: string;
  t: Strings;
  /** Top-ranked and better than the weakest tier. See the call site. */
  isLead: boolean;
  organLockApplied: boolean;
  patientLocation: string;
  onDraft: (request: DraftRequest) => void;
  language: 'en' | 'es';
  /** Programs that already passed the grant filter for this patient. */
  grants: EligibleGrant[];
  /** So the "Biomarker match" badge can require a real overlap, not just the model's wording. */
  profile: PatientProfile;
}) {
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  // Collapsed by default so a phone shows several trials per screen instead
  // of one and a half; everything that was on the card is one tap away.
  const [open, setOpen] = useState(false);
  // Held on the card rather than in the modal so answers survive closing it.
  // Session-only by design: nothing about what a patient believes applies to
  // them is written to storage or sent anywhere.
  const [exclOpen, setExclOpen] = useState(false);
  const [exclAnswers, setExclAnswers] = useState<ExclusionAnswers>({});
  const { trial, candidate } = item;
  const hasBiomarkerHit = biomarkerHits(profile, candidate).length > 0;

  // Fetched after the card renders, never before: this is corroborating
  // context for a result the patient already has, not something to make them
  // wait on. A synthetic demo trial has no real NCT ID to look up, and null
  // covers that the same way it covers "not found yet" and "none linked".
  const [publications, setPublications] = useState<PublicationSummary | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!candidate.synthetic && trial.nctId) {
      void fetchPublicationSummary(trial.nctId).then((result) => {
        if (!cancelled) setPublications(result);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [trial.nctId, candidate.synthetic]);
  const site = primarySite(candidate);
  const criteria = parseCriteria(candidate.eligibilityCriteria);
  const exclusions = exclusionItems(candidate.eligibilityCriteria);
  const contact = studyContact(candidate, site);
  const contactName = contact ? displayContactName(contact.contact.name) : null;
  const stale = staleStatus(candidate.statusVerified);
  const miles = site?.distanceMiles ?? null;
  // Programs were matched to the patient's own country, so they say nothing
  // about getting to a site abroad — Hope Lodge will not house anyone in Aarhus.
  const travelHelp =
    site && site.countryCode === patientCountryCode ? travelHelpForTrial(grants, miles) : [];
  const exclSummary = summarizeExclusions(exclusions, exclAnswers);
  const firstExclusion = criteria.findIndex((section) => section.kind === 'exclusion');
  const isNear = Boolean(site?.isLocalRecruiting);
  const destination = site ? [site.facility, site.city, site.country].filter(Boolean).join(', ') : '';
  const directions = buildDirectionsUrl(patientLocation, destination);

  const detailsId = `trial-details-${candidate.candidateId}`;
  const draftForThisTrial = () =>
    onDraft({
      kind: 'clinician',
      language: 'en',
      cancerType: '',
      cancerStage: '',
      biomarkers: [],
      priorTherapyLines: null,
      // The full registry title, not the trimmed card title: this is what a
      // doctor will search for.
      trialTitle: trial.title,
      trialId: trial.nctId ?? candidate.localTrialId ?? '',
      trialUrl: trial.studyUrl,
      trialSite: site ? [site.facility, site.city].filter(Boolean).join(', ') : '',
    });

  return (
    <article className={isLead ? 'trial lead' : 'trial'}>
      <div className="trial-chips">
        {isNew && <span className="new-badge">{t.newBadge}</span>}
        {isNear && site && (
          <span className={site.status === 'recruiting' ? 'near' : 'near later'}>{t[nearSiteLabel(site)]}</span>
        )}
        <span className={`badge rate-${toRatingTier(trial.rating, hasBiomarkerHit)}`}>
          {ratingLabel(toRatingTier(trial.rating, hasBiomarkerHit), language)}
        </span>
      </div>

      {/* The registry's own title with only its fixed opening boilerplate
          removed (see lib/trialTitle.ts). Never reworded. */}
      <TrialTitle title={displayTrialTitle(trial.title)} t={t} />

      {/* The phase and what it means, on the card itself (phaseLabel.ts). */}
      {(() => {
        const { label, meaning } = phaseLine(trial.phase, t);
        return (
          <p className="phase-line">
            <strong>{label}</strong>
            {meaning && <> · {meaning}</>}
          </p>
        );
      })()}

      <div className="meta">
        {trial.nctId ?? candidate.localTrialId}
        {/* Observational studies are filtered out upstream, so "Interventional"
            was on every card and told the reader nothing. Shown only when it
            is something else, such as expanded access. */}
        {candidate.studyType && candidate.studyType !== 'INTERVENTIONAL' && (
          <>
            <span className="dot">•</span>
            {candidate.studyType.replace(/_/g, ' ')}
          </>
        )}
        {/* Which registry this record came from; a trial listed in both is a
            stronger result than one listed in only one. */}
        <span className="dot">•</span>
        <span className="src" title={t.srcLabel}>
          {sourceLabel(candidate, t)}
        </span>
      </div>

      {site && (
        <div className="site">
          <Icon name="pin" />
          <div className="site-body">
            <div className="val">{site.facility || site.city}</div>
            <div className="site-where">
              {[site.city, site.state, site.country].filter(Boolean).join(', ')}
              {miles !== null && (
                <>
                  {' · '}
                  <strong className="site-miles">{formatSiteDistance(miles, t.siteSameCity)}</strong>
                </>
              )}
            </div>
            {/* Only when a real program already matched to this patient
                (country, cancer type, age) also covers a trip this long. See
                travelHelpForTrial; with no such program, nothing is said. */}
            {travelHelp.length > 0 && <div className="site-travel-hint">{t.travelMayHelp}</div>}
          </div>
        </div>
      )}

      {/* §6 rec 4: a check that did not run must not read as one that passed,
          so this stays on the collapsed card, not behind "See details". */}
      {!organLockApplied && (
        <div className="screen">
          <span aria-hidden="true">!</span>
          <span>{t.screenNotRun}</span>
        </div>
      )}

      <div className="trial-actions">
        <button
          className="btn primary"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t.hideDetails : t.seeDetails}
        </button>
        <button className="btn ghost" onClick={draftForThisTrial}>
          {t.askDoctor}
        </button>
      </div>

      {open && (
        <div className="trial-details" id={detailsId}>
          <div className="rationale">
            <div className="lbl">{t.rationaleTitle}</div>
            <p>{trial.rationale}</p>
          </div>

          {/* Registry trials only: this is the ClinicalTrials.gov record, so a
              trial without an NCT ID (or a synthetic demo one) has none. */}
          {trial.nctId && !candidate.synthetic && (
            <TrialExplainer nctId={trial.nctId} t={t} />
          )}

          {(contact || directions) && (
            <div className="trial-contact">
              {contact && (
                <div className="trial-contact-who">
                  <span className="site-extra-lbl">
                    {contact.scope === 'site' ? t.contactSite : t.contactSponsor}
                  </span>
                  {contactName && <span>{contactName}</span>}
                  {contact.contact.phone && <span>{contact.contact.phone}</span>}
                  {contact.contact.email && <span className="trial-contact-email">{contact.contact.email}</span>}
                </div>
              )}
              <div className="contact-buttons">
                {contact?.contact.phone && (
                  <a className="btn ghost" href={`tel:${telHref(contact.contact.phone)}`}>
                    <Icon name="phone" />
                    {t.callAction}
                  </a>
                )}
                {contact?.contact.email && (
                  <a className="btn ghost" href={`mailto:${contact.contact.email}`} target="_blank" rel="noreferrer">
                    <Icon name="mail" />
                    {t.emailAction}
                  </a>
                )}
                {directions && (
                  <a className="btn ghost" href={directions} target="_blank" rel="noreferrer">
                    <Icon name="route" />
                    {t.viewRoute}
                  </a>
                )}
              </div>
            </div>
          )}

          {travelHelp.length > 0 && (
            <div className="site-travel">
              <span className="site-extra-lbl">{t.travelHelpLbl}</span>
              <span>{t.travelHelpBody(travelHelp.map((g) => g.programName))}</span>
            </div>
          )}
          {/* The trial's own published requirements, verbatim. Collapsed by
              default, and never summarised: someone may rule a trial out from
              this, so a paraphrase that dropped a qualifier would cost more than
              unformatted text. */}
          {hasCriteria(candidate.eligibilityCriteria) && (
            <div className="criteria">
              <div className="criteria-head">
                <button
                  className="criteria-toggle"
                  onClick={() => setCriteriaOpen((v) => !v)}
                  aria-expanded={criteriaOpen}
                >
                  <span className="chev" aria-hidden="true">{criteriaOpen ? '▾' : '▸'}</span>
                  {criteriaOpen ? t.criteriaHide : t.criteriaToggle}
                </button>
                {/* The self-check result stays visible with the list collapsed, so
                    someone who used it can see where they left off at a glance. */}
                {exclSummary.answered > 0 && (
                  <span className={`excl-chip ${exclSummary.flagged > 0 ? 'flagged' : ''}`}>
                    {exclSummary.allCleared
                      ? t.exclCardCleared
                      : t.exclCardSummary(exclSummary.flagged, exclSummary.total)}
                  </span>
                )}
              </div>

              {criteriaOpen && (
                <div className="criteria-body">
                  <p className="criteria-intro">{t.criteriaIntro}</p>
                  {criteria.map((section, i) => (
                    <div
                      key={`${section.kind ?? 'plain'}-${i}`}
                      className={`criteria-group ${section.kind ?? 'plain'}`}
                    >
                      <div className="lbl">
                        {section.kind === 'inclusion'
                          ? t.criteriaInclusion
                          : section.kind === 'exclusion'
                            ? t.criteriaExclusion
                            : t.criteriaUnlabelled}
                      </div>
                      <ul>
                        {section.items.map((line) => <li key={line.slice(0, 48)}>{line}</li>)}
                      </ul>
                      {/* One entry point for the criteria: the self-check is offered
                          where someone is already reading the exclusions, rather than
                          as a second control on the card for the same text. */}
                      {i === firstExclusion && exclusions.length > 0 && (
                        <button className="btn ghost sm excl-open" onClick={() => setExclOpen(true)}>
                          {t.exclToggle}
                        </button>
                      )}
                    </div>
                  ))}
                  {trial.studyUrl && (
                    <a className="criteria-full" href={trial.studyUrl} target="_blank" rel="noreferrer">
                      {t.criteriaFull}
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {exclOpen && (
            <ExclusionCheck
              items={exclusions}
              answers={exclAnswers}
              onAnswersChange={setExclAnswers}
              trialTitle={trial.title}
              trialId={trial.nctId ?? candidate.localTrialId ?? ''}
              studyUrl={trial.studyUrl}
              onAskDoctor={(questions) => {
                setExclOpen(false);
                onDraft({
                  kind: 'clinician',
                  language: 'en',
                  cancerType: '',
                  cancerStage: '',
                  biomarkers: [],
                  priorTherapyLines: null,
                  trialTitle: trial.title,
                  trialId: trial.nctId ?? candidate.localTrialId ?? '',
                  trialUrl: trial.studyUrl,
                  trialSite: site ? [site.facility, site.city].filter(Boolean).join(', ') : '',
                  exclusionQuestions: questions,
                });
              }}
              t={t}
              onClose={() => setExclOpen(false)}
            />
          )}

          {stale && (
            <div className="screen stale">
              <span aria-hidden="true">!</span>
              <span>
                {t.staleStatus(
                  stale.verified.toLocaleDateString(language === 'es' ? 'es' : 'en-US', {
                    month: 'short',
                    year: 'numeric',
                  }),
                )}
              </span>
            </div>
          )}

          {candidate.lastSyncedUtc && (
            <div className="screen">
                        <span>{t.registrySynced(candidate.lastSyncedUtc)}</span>
            </div>
          )}

          <div className="trial-links">
            {trial.studyUrl ? (
              <a href={trial.studyUrl} target="_blank" rel="noreferrer">
                {t.viewRegistry}
              </a>
            ) : (
              <span className="muted">{t.syntheticNoRegistryLink}</span>
            )}
            {/* Only ever additive: shown when literature was found, silent
                otherwise. A trial with none is not shown as having none; a
                transient lookup failure must never read as "unpublished". */}
            {publications && (
              <a href={publications.url} target="_blank" rel="noreferrer">
                {t.publicationsLink(publications.count)}
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export function GrantCard({
  item,
  t,
  language,
  nearestMiles,
  onDraft,
}: {
  item: EligibleGrant;
  t: Strings;
  language: 'en' | 'es';
  nearestMiles: number | null;
  onDraft: (request: DraftRequest) => void;
}) {
  const { grant, distanceCheck } = item;
  const text = grantText(grant, language);
  return (
    <article className={`grant${grant.verificationStatus === 'discontinued' ? ' grant-closed' : ''}`}>
      <span className="amount">
        {grant.maxGrantAmount > 0
          ? `${grant.currency} ${grant.maxGrantAmount.toLocaleString()}`
          : t.inKindSupport}
      </span>
      <div>
        <h3>{grant.programName}</h3>
        <div className="org">{grant.organization}</div>
      </div>
      <p className="covers">{text.description}</p>
      {text.coveredExpenses.length > 0 && (
        <ul className="covers" style={{ paddingLeft: 18, margin: 0 }}>
          {text.coveredExpenses.slice(0, 3).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      {/* §3.4.2 — never present an unverified requirement as confirmed. */}
      {distanceCheck === 'meets_threshold' && (
        <div className="note good" style={{ padding: '9px 11px', fontSize: 12.5 }}>
          <span className="ico" aria-hidden="true"><Icon name="check" /></span>
          <span>{t.distanceMeets(nearestMiles ?? 0, grant.minDistanceMiles)}</span>
        </div>
      )}
      {(distanceCheck === 'below_threshold' ||
        distanceCheck === 'likely_below_threshold' ||
        distanceCheck === 'unverified') && (
        <div className="note warn" style={{ padding: '9px 11px', fontSize: 12.5 }}>
          <span className="ico" aria-hidden="true">!</span>
          <span>
            {distanceCheck === 'below_threshold'
              ? t.distanceBelowMeasured(nearestMiles ?? 0, grant.minDistanceMiles)
              : distanceCheck === 'unverified'
                ? t.distanceUnverified
                : t.distanceBelow}
          </span>
        </div>
      )}

      {grant.verificationStatus === 'discontinued' && (
        <div className="note bad" style={{ padding: '9px 11px', fontSize: 12.5 }}>
          <span className="ico" aria-hidden="true">×</span>
          <span>
            <strong>{t.grantDiscontinued}</strong>{' '}
            {text.statusNote}
          </span>
        </div>
      )}
      {grant.verificationStatus === 'needs_review' && text.statusNote && (
        <div className="note warn" style={{ padding: '9px 11px', fontSize: 12.5 }}>
          <span className="ico" aria-hidden="true">i</span>
          <span>
            <strong>{t.grantCheckFirst}</strong>{' '}
            {text.statusNote}
          </span>
        </div>
      )}

      <div className="verified">
        {t.grantVerified}: {grant.lastVerified}
        {grant.sourceUrl && (
          <>
            {' · '}
            <a href={grant.sourceUrl} target="_blank" rel="noreferrer">
              {t.grantSource}
            </a>
          </>
        )}
      </div>
      {/* A closed program has nothing to draft an inquiry to or apply for --
          showing these anyway would contradict the "this program has
          closed" warning immediately above them. Found via Muse testing:
          Lazarex (discontinued) still offered both. */}
      {grant.verificationStatus !== 'discontinued' && (
        <div className="actions">
          <button
            className="btn primary sm"
            onClick={() =>
              onDraft({
                kind: 'grant',
                language: 'en',
                cancerType: '',
                cancerStage: '',
                biomarkers: [],
                priorTherapyLines: null,
                programName: grant.programName,
                organization: grant.organization,
              })
            }
          >
            {t.draftGrant}
          </button>
          <a className="btn ghost sm" href={grant.applicationUrl} target="_blank" rel="noreferrer">
            {t.grantApply}
          </a>
        </div>
      )}
    </article>
  );
}

/**
 * People to call (data/trialHelp.ts), for the patient's country and cancer.
 * Sits under the trial list, so with no results it is the next thing on the
 * page rather than a dead end. Hidden where we haven't checked a line.
 */
function TrialHelpSection({ profile, t, language }: { profile: PatientProfile; t: Strings; language: 'en' | 'es' }) {
  const services = trialHelpFor(profile);
  if (services.length === 0) return null;
  const lang = language;
  return (
    <section className="grant-group trial-help">
      <h2>{t.trialHelpTitle}</h2>
      <p className="muted">{t.trialHelpBody}</p>
      <div className="grid2">
        {services.map((service) => (
          <article key={service.id} className="grant">
            <div>
              <h3>{service.name}</h3>
              <div className="org">{service.organization}</div>
            </div>
            <p className="covers">{service.description[lang]}</p>
            {service.hours && <p className="covers">{service.hours[lang]}</p>}
            <div className="actions">
              <a className="btn primary sm" href={`tel:${telHref(service.phone)}`}>
                <Icon name="phone" />
                {t.trialHelpCall(service.phone)}
              </a>
              {service.email && (
                <a className="btn ghost sm" href={`mailto:${service.email}`} target="_blank" rel="noreferrer">
                  <Icon name="mail" />
                  {t.trialHelpEmail}
                </a>
              )}
              <a className="btn ghost sm" href={service.source_url} target="_blank" rel="noreferrer">
                {t.trialHelpSite}
              </a>
            </div>
            <div className="verified">
              {t.grantVerified}: {service.last_verified}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function EmptyState({ summary, t }: { summary: ResultSummary; t: Strings }) {
  const content =
    summary.kind === 'empty_pool'
      ? { title: t.emptyPoolTitle, body: t.emptyPoolBody }
      : summary.kind === 'all_dropped'
        ? { title: t.allDroppedTitle, body: t.allDroppedBody(summary.dropped) }
        : summary.kind === 'none_selected'
          ? { title: t.noneSelectedTitle, body: t.noneSelectedBody(summary.screened) }
          : null;

  if (!content) return null;
  return (
    <div className="card">
      <div className="note info">
        <span className="ico" aria-hidden="true">i</span>
        <span>
          <strong>{content.title}</strong>{' '}
          {content.body}
        </span>
      </div>
    </div>
  );
}

/** Was a flat English-only lookup; each reason now reads from Strings so a
 *  degraded search in Spanish doesn't switch back to English mid-page. */
function degradeCopy(reason: MatchDegradeReason, t: Strings): string {
  // A preview link is refused before App Check (its origin isn't allowed),
  // whatever the reason code says, so there the only true reason is that.
  if (!isLiveSite()) return t.degradePreview;
  switch (reason) {
    case 'app_check_failed':
      return t.degradeAppCheckFailed;
    case 'rate_limited':
      return t.degradeRateLimited;
    case 'too_many_requests':
      return t.degradeTooMany;
    case 'upstream_failure':
      return t.degradeUpstreamFailure;
    case 'network_error':
      return t.degradeNetworkError;
    case 'not_configured':
      return t.degradeNotConfigured;
  }
}

export function Results({
  result,
  summary,
  t,
  language,
  patientLocation,
  degraded,
  grantsUnavailable,
  profile,
  saved,
  onEdit,
  onEditDescription,
  topSlot,
  betaFeedbackSlotId,
  onRetryLocation,
}: {
  result: PipelineResult;
  summary: ResultSummary;
  t: Strings;
  /** The language on screen, which can change after the search ran. */
  language: 'en' | 'es';
  patientLocation: string;
  degraded?: MatchDegradeReason | null;
  /** The programs never loaded, so "none matched" would be a false claim. */
  grantsUnavailable?: boolean;
  profile: PatientProfile;
  /** Local-only saved-search state; see lib/savedSearches.ts. */
  saved?: {
    savedId: string | null;
    onSave: () => void;
    /** Present only when these results came from rerunning a saved search. */
    newIds: Set<string> | null;
    newSince: string | null;
  };
  /** Back to the form with every field still filled in. */
  onEdit?: () => void;
  /** Back to the form at the description box (the health note's link). */
  onEditDescription?: () => void;
  /** Shown under the travel card, e.g. the beta feedback button (2026-10-12). */
  topSlot?: ReactNode;
  /** Beta mode: an empty slot the beta feedback button fills, in place of
   *  the "Was this useful?" card, so testers see one feedback form. */
  betaFeedbackSlotId?: string;
  /** Reruns the same search with a corrected location ("Did you mean ...?"). */
  onRetryLocation?: (locationText: string) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const [showWithheld, setShowWithheld] = useState(false);
  const [draft, setDraft] = useState<DraftRequest | null>(null);
  const [tab, setTab] = useState<'trials' | 'travel'>('trials');
  // "Did you mean Melbourne?" when no distance could be worked out and the
  // typed city is one spelling slip from exactly one real place
  // (citySuggest.ts). A suggestion only; nothing is changed until tapped.
  const [locationSuggestion, setLocationSuggestion] = useState<string | null>(null);
  // "There's more than one Springfield. Which one?" for a name shared by
  // places in different states or provinces (checked first: it's spelled
  // right, so a spelling suggestion wouldn't apply).
  const [placeChoices, setPlaceChoices] = useState<string[]>([]);
  useEffect(() => {
    setLocationSuggestion(null);
    setPlaceChoices([]);
    if (result.nearestSiteMiles !== null || !profile.locationText.trim()) return;
    let current = true;
    void (async () => {
      const choices = await placeOptions(profile.countryCode, profile.locationText);
      if (!current) return;
      if (choices.length >= 2) {
        setPlaceChoices(choices);
        return;
      }
      const suggestion = await suggestLocation(profile.countryCode, profile.locationText);
      if (current) setLocationSuggestion(suggestion);
    })();
    return () => { current = false; };
  }, [result, profile.countryCode, profile.locationText]);
  const [filter, setFilter] = useState<TrialFilter>('all');

  // Cards raise a request with only their own details; the patient context is
  // attached here, in one place, so it cannot drift between card types.
  const openDraft = (request: DraftRequest) =>
    setDraft({
      ...request,
      language,
      cancerType: profile.cancerType,
      cancerStage: profile.cancerStage,
      biomarkers: profile.biomarkers,
      priorTherapyLines: profile.priorTherapyLines,
    });
  const report: GateReport = result.report;
  // Closed programs are still listed (marked closed), but not counted as help.
  const openGrants = result.grants.filter((g) => g.grant.verificationStatus !== 'discontinued').length;
  const searchSummary = [
    profile.cancerType,
    ...profile.biomarkers.slice(0, 2),
    profile.biomarkers.length > 2 ? t.moreBiomarkers(profile.biomarkers.length - 2) : '',
    profile.cancerStage ? stageLabel(profile.cancerStage, t.stageNames, language) : '',
    profile.locationText || (t.countryNames[profile.country] ?? profile.country),
  ]
    .filter(Boolean)
    .join(' · ');
  // Grouped first, then paginated across the flattened order, so "show more"
  // keeps working and the group a trial belongs to never depends on how far
  // the reader has scrolled.
  const filters = filterOptions(profile, report.kept);
  const filterNames: Record<Exclude<TrialFilter, 'all'>, string> = {
    near: t.filterNear, biomarker: t.filterBiomarker, phase3: t.filterPhase3,
  };
  const pickFilter = (next: TrialFilter) => {
    setFilter(next);
    setShown(PAGE);
  };
  const groups = groupTrials(
    profile,
    report.kept.filter((item) => matchesFilter(filter, profile, item)),
  );
  const ordered = flattenGroups(groups);
  const visible = ordered.slice(0, shown);
  const groupTitles: Record<TrialGroupKey, string> = {
    best: t.groupBestTitle, nearest: t.groupNearestTitle, other: t.groupOtherTitle,
  };
  const groupNotes: Record<TrialGroupKey, string> = {
    best: t.groupBestNote, nearest: t.groupNearestNote, other: t.groupOtherNote,
  };
  /** Which group each visible index opens, so a heading renders once. */
  const headingAt = new Map<number, TrialGroupKey>();
  let cursor = 0;
  for (const group of groups) {
    headingAt.set(cursor, group.key);
    cursor += group.items.length;
  }

  // "How these were found": under the headline on wide screens, beside
  // Save/Print below the list on phones (Connor, 2026-10-12).
  const howFound = (
    <details className="results-how">
      <summary>{t.howFound}</summary>
    <p className="muted">
      {t.provenanceSources(
        result.pool.filter((c) => c.source === 'clinicaltrials_gov' && !c.corroboratedBy?.includes('nci_ctrp')).length,
        result.pool.filter((c) => c.source === 'nci_ctrp').length,
        result.pool.filter((c) => c.corroboratedBy?.includes('nci_ctrp')).length,
      )}
    </p>

    {/* §6.1: counts, never identities. */}
    {result.screened > 0 && (
      <p className="muted">
        {t.reviewedNote(result.pool.length, result.screened, report.dropped.length, report.organLockApplied)}
      </p>
    )}
    {showDiagnostics() && <DroppedDiagnostics dropped={report.dropped} />}
    </details>
  );

  // Save and Print: top right on wide screens; below the list on phones,
  // so the first trial reaches the first screen (Connor, 2026-10-12).
  const tools = (
    <>

          {saved &&
            (saved.savedId ? (
              <span className="btn ghost saved-state">
                <Icon name="check" />
                {t.savedAction}
              </span>
            ) : (
              <button className="btn ghost" onClick={saved.onSave} title={t.saveHint}>
                <Icon name="bookmark" />
                {t.saveAction}
              </button>
            ))}
          <button className="btn ghost" onClick={() => window.print()}>
            <Icon name="print" />
            {t.printAction}
          </button>
    </>
  );

  return (
    <>
      <PrintSummary profile={profile} result={result} t={t} language={language} />

      {draft && <DraftModal request={draft} t={t} onClose={() => setDraft(null)} />}

      {/* What was searched, in one line, with a way back to change it. */}
      <div className="results-search">
        <div className="results-search-text">
          <span className="lbl">{t.resultsSearchLabel}</span>
          <span className="val">{searchSummary}</span>
        </div>
        {onEdit && (
          <button className="btn ghost sm" onClick={onEdit}>
            {t.resultsEdit}
          </button>
        )}
      </div>

      {/* Headline, caution, and "how these were found" on the left, Save and
          Print on the right on wide screens, so the first trial shows on the
          opening screen. Stacks on phones. */}
      <div className="results-intro">
        <div className="results-intro-text">
          {/* h1: the results are the page now (no other h1 is on screen),
              and focus moves here when they load so screen readers announce
              them. */}
          <h1 className="results-headline" tabIndex={-1} id="results-headline">
            {report.kept.length > 0 ? t.resultsHeadline(report.kept.length) : t.resultsTitle}
          </h1>
          {/* Stated again here, not only on the way in: this is the moment a
              list of trials can read as "I qualify for these". */}
          <p className="results-lede">{t.resultsLede}</p>
        </div>

      {report.kept.length > 0 && <div className="results-tools results-tools-top">{tools}</div>}
      </div>
      {/* Below the headline row, not inside its text column, so they span
          the page like the trial list instead of stopping halfway (Connor,
          2026-10-14, laptop screenshot). */}
      {/* Travel help is half of what this tool is for, and as a second
          tab below the first screen it was easy to miss (Connor,
          2026-10-06), so it is also offered up here. */}
      {openGrants > 0 && (
        <button
          className="travel-callout"
          onClick={() => {
            setTab('travel');
            document.getElementById('results-tabs')?.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <Icon name="route" />
          <span>{t.travelCallout(openGrants)}</span>
          <Icon name="arrow" />
        </button>
      )}
      {topSlot}
      <div className="results-how-top">{howFound}</div>

      {saved?.newIds && saved.newSince && (
        <div className={`note ${saved.newIds.size > 0 ? 'info' : ''} new-since`} style={{ marginTop: 12 }}>
          <span className="ico" aria-hidden="true">i</span>
          <span>
            {t.newSinceLine(
              saved.newIds.size,
              new Date(saved.newSince).toLocaleDateString(language === 'es' ? 'es' : 'en-US', {
                month: 'short', day: 'numeric',
              }),
            )}
          </span>
        </div>
      )}
      {saved?.savedId && !saved.newIds && (
        <p className="muted saved-note">{t.savedNote}</p>
      )}
      {/* Says so out loud when no distance could be computed. Without this the
          list silently falls back to registry order and reads as a ranking
          fault rather than a missing input — which is exactly how it looked
          the first time it happened. */}
      {result.nearestSiteMiles === null &&
        result.pool.some((candidate) => candidate.sites.length > 0) && (
          <div className="note warn" style={{ marginTop: 12 }}>
            <span className="ico" aria-hidden="true"><Icon name="pin" /></span>
            {placeChoices.length >= 2 && onRetryLocation ? (
              <span>
                {t.placeChoose(profile.locationText.trim())}
                <span className="place-choices">
                  {placeChoices.map((choice) => (
                    <button key={choice} className="btn ghost sm" onClick={() => onRetryLocation(choice)}>
                      {choice}
                    </button>
                  ))}
                </span>
                <span className="place-hint">{profile.countryCode === 'US' ? t.placeChooseHintUs : t.placeChooseHint}</span>
              </span>
            ) : locationSuggestion && onRetryLocation ? (
              <span>
                {t.locationSuggest(profile.locationText.trim(), locationSuggestion)}{' '}
                <button className="btn primary sm location-retry" onClick={() => onRetryLocation(locationSuggestion)}>
                  {t.locationSuggestCta(locationSuggestion)}
                </button>
              </span>
            ) : (
              <span>{t.noDistanceNote}</span>
            )}
          </div>
        )}

      {/* The retrieval fan-out and the deterministic gates, with the §6.1
          counts, one tap away rather than stacked above the first trial. */}
      {degraded && (
        <div className="card">
          <div className="note warn">
            <span className="ico" aria-hidden="true">!</span>
            <span>
              <strong>{t.localRankerTag}</strong>{' '}
              {degradeCopy(degraded, t)} {t.localRankerBody}
            </span>
          </div>
        </div>
      )}


      {/* Travel help is half of what this tool is for, so it is a tab beside
          the trials rather than a section below all of them. */}
      {/* Tabs and the trial filters share one row on wide screens. */}
      <div className="results-bar">
        <div className="results-tabs" id="results-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'trials'} className={tab === 'trials' ? 'on' : ''} onClick={() => setTab('trials')}>
            {t.tabTrials(report.kept.length)}
          </button>
          <button role="tab" aria-selected={tab === 'travel'} className={tab === 'travel' ? 'on' : ''} onClick={() => setTab('travel')}>
            {t.tabTravel(openGrants)}
          </button>
        </div>
        {tab === 'trials' && report.kept.length > 0 && (
          <div className="results-filters" role="group" aria-label={t.filterLabel}>
            <button aria-pressed={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => pickFilter('all')}>
              {t.filterAll}
            </button>
            {filters.map(({ filter: option, count, narrows }) => (
              <button
                key={option}
                aria-pressed={filter === option}
                className={filter === option ? 'on' : ''}
                // Still clickable when it is the active filter, so it never
                // locks someone out of the state they're in.
                disabled={!narrows && filter !== option}
                title={narrows ? undefined : count === 0 ? t.filterNone : t.filterEvery}
                onClick={() => pickFilter(option)}
              >
                {filterNames[option]} · {count}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'trials' && (
        <>
          {/* Above the list, not in "How these were found", or nobody sees it. */}
          <p className="muted health-coverage">
            {t.healthCoverageNote[healthCoverage(profile.healthFindings)]}
            {onEditDescription && t.healthAddLink[healthCoverage(profile.healthFindings)] && (
              <>
                {' '}
                <button type="button" className="linklike" onClick={onEditDescription}>
                  {t.healthAddLink[healthCoverage(profile.healthFindings)]}
                </button>
              </>
            )}
          </p>

          {/* A locality preference the patient set, reported out loud. Withheld
              rather than dropped, and never silent — see PipelineResult. */}
          {result.withheldNonLocal.length > 0 && (
            <div className="card withheld">
              <div className="note info">
                <span className="ico" aria-hidden="true"><Icon name="pin" /></span>
                <span>
                  <strong>{t.withheldTitle(result.withheldNonLocal.length)}</strong>{' '}
                  {t.withheldBody}
                </span>
              </div>
              <div className="actions">
                <button className="btn ghost sm" onClick={() => setShowWithheld((v) => !v)}>
                  {showWithheld ? t.withheldHide : t.withheldShow}
                </button>
              </div>
            </div>
          )}

          {showWithheld &&
            result.withheldNonLocal.map((item) => (
              <TrialCard
                key={`withheld-${item.trial.candidateId}`}
                item={item}
                isNew={saved?.newIds?.has(item.candidate.candidateId) ?? false}
                t={t}
                isLead={false}
                organLockApplied={report.organLockApplied}
                patientLocation={patientLocation}
                onDraft={openDraft}
                language={language}
                grants={result.grants}
                patientCountryCode={profile.countryCode}
                profile={profile}
              />
            ))}

          {report.kept.length === 0 && result.withheldNonLocal.length === 0 ? (
            <EmptyState summary={summary} t={t} />
          ) : (
            <>
              {visible.map((item, index) => (
                <Fragment key={item.trial.candidateId}>
                  {headingAt.has(index) && (
                    <div className="group-head">
                      <h2>{groupTitles[headingAt.get(index) as TrialGroupKey]}</h2>
                      <p>{groupNotes[headingAt.get(index) as TrialGroupKey]}</p>
                    </div>
                  )}
                <TrialCard
                  key={item.trial.candidateId}
                  item={item}
                  isNew={saved?.newIds?.has(item.candidate.candidateId) ?? false}
                  t={t}
                  /*
                   * Visual primacy is earned, not positional. The list is ranked, so
                   * index 0 is the strongest candidate — but when even the strongest
                   * only rates 'review', emphasising it would assert a confidence the
                   * pipeline never produced. A page of weak matches stays uniform.
                   */
                  isLead={
                    index === 0 &&
                    toRatingTier(item.trial.rating, biomarkerHits(profile, item.candidate).length > 0) !== 'review'
                  }
                  organLockApplied={report.organLockApplied}
                  patientLocation={patientLocation}
                  onDraft={openDraft}
                  language={language}
                  grants={result.grants}
                  patientCountryCode={profile.countryCode}
                  profile={profile}
                />
                </Fragment>
              ))}
              {shown < ordered.length && (
                <div style={{ textAlign: 'center', marginTop: 16 }}>
                  {/* The sticky header (up to 113px tall on phone) covers whatever
                      scrolls to the very top of the viewport. scrollIntoView --
                      used by keyboard focus, anchor jumps, and automated testing
                      tools alike -- otherwise lands this button right under it,
                      making it unclickable at that scroll position without a
                      manual scroll workaround. Found via Muse testing. */}
                  <button
                    className="btn ghost"
                    style={{ scrollMarginTop: 130 }}
                    onClick={() => setShown((n) => n + PAGE)}
                  >
                    {t.showMore} ({ordered.length - shown})
                  </button>
                </div>
              )}
            </>
          )}
          <TrialHelpSection profile={profile} t={t} language={language} />
          {openGrants > 0 && (
            <section className="help-there">
              <h3>{t.helpThereTitle}</h3>
              <p>{t.helpThereBody}</p>
              <button
                className="btn"
                onClick={() => {
                  setTab('travel');
                  document.getElementById('results-tabs')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                {t.helpThereCta}
              </button>
            </section>
          )}
        </>
      )}

      {tab === 'travel' && (
        <>
          <p className="muted" style={{ marginTop: 16 }}>
            {t.grantsSubtitle}
          </p>

          {/* Driven by the data rather than hardcoded: this claim becomes false the
              moment real grant records are seeded, and a stale warning that cries
              wolf costs more trust than it protects. */}
          {result.grants.some((g) => g.grant.synthetic) && (
            <div className="note warn scoped-warn">
              <span className="ico" aria-hidden="true">!</span>
              <span>
                <strong>{t.syntheticTag}</strong>{' '}
                {t.syntheticGrantsBody}
              </span>
            </div>
          )}

          {/* "None matched" is a claim that we checked. When the programs never
              loaded, nothing was checked, and saying otherwise tells someone there
              is no help available when we simply failed to look. */}
          {result.grants.length === 0 ? (
            <div className="card">
              {grantsUnavailable ? (
                <div className="note warn">
                  <span className="ico" aria-hidden="true">!</span>
                  <span>{t.grantsUnavailable}</span>
                </div>
              ) : (
                <p className="muted">{t.grantsNone}</p>
              )}
            </div>
          ) : (
            // Two groups: what helps people get to treatment or stay near it,
            // then other help with costs (copays, advice). Same travel rule
            // as the homepage count (coversTravel); a group with nothing in
            // it isn't shown.
            [
              { title: t.grantsTravelGroup, items: result.grants.filter((g) => coversTravel(g.grant.coveredExpenses)) },
              { title: t.grantsCostGroup, items: result.grants.filter((g) => !coversTravel(g.grant.coveredExpenses)) },
            ]
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <section key={group.title} className="grant-group">
                  <h2>{group.title}</h2>
                  <div className="grid2">
                    {group.items.map((item) => (
                      <GrantCard
                        key={item.grant.grantId}
                        item={item}
                        t={t}
                        language={language}
                        nearestMiles={result.nearestSiteMiles}
                        onDraft={openDraft}
                      />
                    ))}
                  </div>
                </section>
              ))
          )}
        </>
      )}

      <div className="results-how-bottom">{howFound}</div>
      {report.kept.length > 0 && <div className="results-tools results-tools-bottom">{tools}</div>}

      {/* Optional, tap-only; the travel question only when programs were shown. */}
      {betaFeedbackSlotId
        ? <div id={betaFeedbackSlotId} className="beta-bottom" />
        : <FeedbackCard key={result.pool.length + profile.locationText} t={t} showTravel={openGrants > 0} />}
    </>
  );
}
