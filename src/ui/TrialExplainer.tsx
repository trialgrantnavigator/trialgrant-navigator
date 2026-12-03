/**
 * "What this trial involves": the trial's own ClinicalTrials.gov record,
 * fetched when opened (straight from the browser, like searches) and shown
 * as the registry states it. No AI: see lib/registry/trialDetails.ts for
 * why. "At a glance" restates the record's structured fields in plain
 * words; each group is the registry's own wording, unedited.
 */

import { useState } from 'react';
import { fetchTrialDetails, type TrialDetails } from '@/lib/registry/trialDetails';
import type { Strings } from './strings';

function Facts({ details, t }: { details: TrialDetails; t: Strings }) {
  const lines: string[] = [];
  const known = details.phases.filter((p) => t.explainPhaseMeaning[p]);
  if (known.length > 0) {
    const label = known.map((p) => (p === 'EARLY_PHASE1' ? '0' : p.replace('PHASE', ''))).join('/');
    lines.push(`${t.explainPhase(label)}: ${known.map((p) => t.explainPhaseMeaning[p]).join('; ')}.`);
  }
  if (details.groups.length > 0) lines.push(t.explainGroups(details.groups.length));
  if (details.allocation === 'RANDOMIZED') lines.push(t.explainRandomized);
  if (details.allocation === 'NON_RANDOMIZED') lines.push(t.explainNotRandomized);
  lines.push(details.placebo ? t.explainPlacebo : t.explainNoPlacebo);
  if (details.masking === 'NONE') lines.push(t.explainOpenLabel);
  else if (details.masking) lines.push(t.explainBlinded);
  if (details.enrollment) lines.push(t.explainSize(details.enrollment.count, details.enrollment.estimated));
  return (
    <div className="explain-section">
      <div className="lbl">{t.explainFactsTitle}</div>
      <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </div>
  );
}

export function TrialExplainer({ nctId, t }: { nctId: string; t: Strings }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'done'>('idle');
  const [details, setDetails] = useState<TrialDetails | null>(null);

  const load = async () => {
    setState('loading');
    const result = await fetchTrialDetails(nctId);
    setDetails(result);
    setState(result ? 'done' : 'failed');
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !details && state !== 'loading') void load();
  };

  return (
    <div className="explain">
      <button className="criteria-toggle" onClick={toggle} aria-expanded={open}>
        <span className="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
        {open ? t.explainHide : t.explainToggle}
      </button>
      {open && (
        <div className="explain-body" aria-live="polite">
          {state === 'loading' && <p className="muted">{t.explainLoading}</p>}
          {state === 'failed' && (
            <p className="muted">
              {t.explainFailed}{' '}
              <button className="btn ghost sm" onClick={() => void load()}>{t.explainRetry}</button>
            </p>
          )}
          {details && (
            <>
              <Facts details={details} t={t} />
              {details.groups.length > 0 && (
                <div className="explain-section">
                  <div className="lbl">{t.explainGroupsTitle}</div>
                  {details.groups.map((group) => (
                    <div key={group.label} className="explain-group">
                      <strong>{group.label}</strong>
                      {group.description && <p>{group.description}</p>}
                      {group.interventions.length > 0 && (
                        <p className="explain-given">{t.explainGiven}: {group.interventions.join(', ')}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="explain-note">{t.explainNote(details.lastUpdate)}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
