/**
 * Private beta (/beta; lib/betaMode.ts): the welcome note, the sample
 * profile picker, and the feedback form under the results. Shown only in
 * beta mode. What the form may send is fixed on the server
 * (functions/src/betaFeedback.ts); this only gathers it.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ModalDialog } from './ModalDialog';
import { BETA_PROFILES, type BetaProfile } from '@/data/betaProfiles';
import { isOfferedCountry } from '@/data/countries';
import { BETA_ANSWERS, type BetaFeedback, type BetaSearch } from '../../functions/src/betaFeedback';
import type { MatchDegradeReason } from '@/lib/matching/proxyProvider';
import { getAppCheckToken } from '@/lib/firebase';
import type { PipelineResult } from '@/lib/pipeline';
import { recordableDrops } from '@/lib/gates';
import { PROXY_ROUTES, type PatientProfile } from '@/types';
import type { Strings } from './strings';

export function BetaWelcome({ t }: { t: Strings }) {
  return (
    <section className="beta-welcome" aria-label={t.betaInstructionsBadge}>
      <span className="beta-badge beta-badge-amber">{t.betaInstructionsBadge}</span>
      <h2>{t.betaWelcomeTitle}</h2>
      <p>{t.betaWelcomeBody}</p>
      <ul>{t.betaWelcomeTips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
    </section>
  );
}

/** Only profiles in a country the site offers (US only since 2026-12-07). */
const OFFERED_PROFILES = BETA_PROFILES.filter((p) => isOfferedCountry(p.country));

export function BetaSamplePicker({ t, onPick }: { t: Strings; onPick: (profile: BetaProfile) => void }) {
  const groups = [...new Set(OFFERED_PROFILES.map((p) => p.group))];
  return (
    <div className="field beta-pick">
      <label htmlFor="beta-sample">{t.betaPickLabel}</label>
      <select
        id="beta-sample"
        defaultValue=""
        onChange={(e) => {
          const profile = OFFERED_PROFILES.find((p) => p.id === e.target.value);
          if (profile) onPick(profile);
        }}
      >
        <option value="" disabled>{t.betaPickPlaceholder(OFFERED_PROFILES.length)}</option>
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {OFFERED_PROFILES.filter((p) => p.group === group).map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

export function BetaFeedbackForm({
  t,
  result,
  profile,
  sample,
  aiRanked,
  searchId,
  onSent,
}: {
  t: Strings;
  result: PipelineResult;
  profile: PatientProfile;
  /** The fictional sample searched, only when its text was used unedited. */
  sample: BetaProfile | null;
  aiRanked: boolean;
  /** This search's record in beta_searches, so the note links to it. */
  searchId: string | null;
  onSent?: () => void;
}) {
  const [relevant, setRelevant] = useState<BetaFeedback['relevant']>();
  const [costHelp, setCostHelp] = useState<BetaFeedback['costHelp']>();
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  if (state === 'sent') {
    return (
      <section className="feedback-card beta-feedback" aria-live="polite">
        <p className="feedback-thanks" id="beta-fb-title">{t.betaFbThanks}</p>
      </section>
    );
  }

  const send = async () => {
    setState('sending');
    const body = {
      relevant, costHelp, note, name,
      sampleId: sample?.id ?? null,
      sample: sample
        ? { cancerType: profile.cancerType, stage: profile.cancerStage, age: profile.age, country: profile.country, location: profile.locationText }
        : null,
      trialIds: result.report.kept.map((item) => item.trial.nctId ?? item.candidate.candidateId),
      programIds: result.grants.map((g) => g.grant.grantId),
      aiRanked,
      language: profile.language,
      searchId,
    };
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = await getAppCheckToken();
      if (token) headers['X-Firebase-AppCheck'] = token;
      const response = await fetch(`${import.meta.env.VITE_PROXY_BASE_URL ?? ''}${PROXY_ROUTES.betaFeedback}`, {
        method: 'POST', headers, body: JSON.stringify(body),
      });
      setState(response.ok ? 'sent' : 'failed');
      if (response.ok) onSent?.();
    } catch {
      setState('failed');
    }
  };

  const choice = <Q extends 'relevant' | 'costHelp'>(
    question: Q,
    legend: string,
    labels: Record<string, string>,
    value: BetaFeedback[Q],
    set: (v: BetaFeedback[Q]) => void,
  ) => (
    <fieldset className="feedback-q">
      <legend>{legend}</legend>
      <div className="feedback-options">
        {BETA_ANSWERS[question].map((answer) => (
          <button
            key={answer}
            type="button"
            aria-pressed={value === answer}
            className={value === answer ? 'on' : ''}
            onClick={() => set((value === answer ? undefined : answer) as BetaFeedback[Q])}
          >
            {labels[answer]}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section className="feedback-card beta-feedback">
      <span className="beta-badge">{t.betaBadge}</span>
      <h3 id="beta-fb-title">{t.betaFbTitle}</h3>
      <p className="muted">{t.betaFbIntro}</p>
      {choice('relevant', t.betaFbRelevant, t.betaFbRelevantAnswers, relevant, setRelevant)}
      {choice('costHelp', t.betaFbCost, t.betaFbCostAnswers, costHelp, setCostHelp)}
      <div className="field">
        <label htmlFor="beta-note">{t.betaFbNoteLabel}</label>
        <textarea id="beta-note" rows={4} maxLength={2000} value={note} placeholder={t.betaFbNotePlaceholder} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="beta-name">{t.betaFbNameLabel}</label>
        <input id="beta-name" type="text" maxLength={60} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <p className="beta-saved">{t.betaFbSaved(Boolean(sample))}</p>
      {state === 'failed' && <p className="beta-failed" role="alert">{t.betaFbFailed}</p>}
      <button
        className="btn primary"
        disabled={state === 'sending' || (!relevant && !costHelp && note.trim().length === 0)}
        onClick={() => void send()}
      >
        {state === 'sending' ? t.betaFbSending : t.betaFbSend}
      </button>
    </section>
  );
}

/**
 * The way into the form: a gold button in the results page itself, under
 * the travel card, opening the form as a popup. Connor: at the bottom of
 * the results it was hard to find; pinned to the screen corner it covered
 * the first trial on a phone (2026-10-12). Not opened automatically, so it
 * never covers results being read.
 */
export function BetaFeedbackLauncher(
  props: Parameters<typeof BetaFeedbackForm>[0] & {
    /** Where the same button repeats at the end of the results, in place of
     *  the regular site's "Was this useful?" card (Connor, 2026-10-12: one
     *  feedback form in beta, not two). One launcher, so both buttons share
     *  the form and its sent state. */
    bottomTargetId?: string;
  },
) {
  const { t, bottomTargetId, ...formProps } = props;
  const [bottomTarget, setBottomTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setBottomTarget(bottomTargetId ? document.getElementById(bottomTargetId) : null);
  }, [bottomTargetId]);
  const [open, setOpen] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  // A fresh form only when reopening after a send. Changing the key on the
  // send itself remounted the form at once, so "Thank you! Sent." never
  // showed (found in the live test, 2026-10-09).
  const [formKey, setFormKey] = useState(0);
  const [freshNext, setFreshNext] = useState(false);
  const openForm = () => {
    if (freshNext) {
      setFormKey((k) => k + 1);
      setFreshNext(false);
    }
    setOpen(true);
  };
  return (
    <>
      {!open && (
        <button className="beta-inline" onClick={openForm}>
          ✎ {sentCount > 0 ? t.betaFbOpenAgain : t.betaFbOpen}
        </button>
      )}
      {!open && bottomTarget && createPortal(
        <button className="beta-inline" onClick={openForm}>
          ✎ {sentCount > 0 ? t.betaFbOpenAgain : t.betaFbOpen}
        </button>,
        bottomTarget,
      )}
      {open && (
        <ModalDialog onClose={() => setOpen(false)} labelledBy="beta-fb-title">
          <button className="x" onClick={() => setOpen(false)} aria-label={t.close}>×</button>
          <BetaFeedbackForm
            key={formKey}
            t={t}
            {...formProps}
            onSent={() => {
              setSentCount((n) => n + 1);
              setFreshNext(true);
            }}
          />
        </ModalDialog>
      )}
    </>
  );
}

/**
 * Records a beta search's results (functions/src/betaFeedback.ts,
 * BetaSearch), whether or not the tester sends feedback. Returns the id
 * the feedback form links to. Best-effort: a failed record never shows.
 */
export function recordBetaSearch(
  result: PipelineResult,
  profile: PatientProfile,
  sample: BetaProfile | null,
  aiRanked: boolean,
  fallbackReason: MatchDegradeReason | null = null,
): string {
  const searchId = crypto.randomUUID();
  // Typed as the server's record, so a safety check added to gates/index.ts
  // without its reason in REMOVAL_REASONS fails the typecheck here instead
  // of being dropped silently by the server's allow-list.
  const body: BetaSearch = {
    searchId,
    sampleId: sample?.id ?? null,
    sampleUnedited: sample !== null,
    profile: {
      cancerType: profile.cancerType, stage: profile.cancerStage, age: profile.age, sex: profile.biologicalSex,
      biomarkers: profile.biomarkers, country: profile.country, location: profile.locationText,
    },
    trialIds: result.report.kept.map((item) => item.trial.nctId ?? item.candidate.candidateId),
    programIds: result.grants.map((g) => g.grant.grantId),
    removed: recordableDrops(result.report.dropped).map((d) => ({ id: d.trial.nctId ?? d.trial.candidateId, reason: d.reason })),
    heldBackIds: result.withheldNonLocal.map((item) => item.trial.nctId ?? item.candidate.candidateId),
    aiRanked,
    fallbackReason,
    language: profile.language,
  };
  void fetch(`${import.meta.env.VITE_PROXY_BASE_URL ?? ''}${PROXY_ROUTES.betaSearch}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => undefined);
  return searchId;
}
