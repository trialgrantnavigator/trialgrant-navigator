/**
 * Outreach draft modal.
 *
 * The draft is shown in an editable textarea rather than as fixed text, because
 * the patient is the sender and should change anything that does not sound like
 * them before it goes out. The placeholder warning sits above the draft, not
 * below it, since unfilled [Your name] brackets are the most likely way this
 * gets sent wrong.
 */

import { useEffect, useState } from 'react';
import { useDialog } from './useDialog';
import { buildMailto, requestDraft, type DraftFailure } from '@/lib/matching/draftProvider';
import { getAppCheckToken } from '@/lib/firebase';
import type { DraftRequest } from '@/types';
import type { Strings } from './strings';
import { Icon } from './Icon';

export function DraftModal({
  request,
  t,
  onClose,
}: {
  request: DraftRequest;
  t: Strings;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [failure, setFailure] = useState<DraftFailure | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void requestDraft(request, {
      baseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
      getAppCheckToken,
    }).then((outcome) => {
      if (cancelled) return;
      if (outcome.ok) {
        setSubject(outcome.draft.subject);
        setBody(outcome.draft.body);
      } else {
        setFailure(outcome.reason);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [request]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const dialogRef = useDialog<HTMLDivElement>(onClose);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="draft-title">
        <button className="x" onClick={onClose} aria-label={t.close}>×</button>
        <h2 id="draft-title">{request.kind === 'grant' ? t.draftGrantTitle : t.draftClinicianTitle}</h2>
        <p className="muted">{t.draftSubtitle}</p>

        {loading && (
          <div className="loading" style={{ padding: '32px 0' }}>
            <div className="spinner" />
            <p className="muted">{t.draftLoading}</p>
          </div>
        )}

        {!loading && failure && (
          <div className="note bad" role="alert" style={{ marginTop: 14 }}>
            <span className="ico"><Icon name="alert" /></span>
            <span>
              <strong>{t.draftFailedTitle}</strong>{' '}
              {failure === 'rate_limited' || failure === 'too_many_requests'
                ? t.draftFailedRateLimited
                : t.draftFailedBody}
            </span>
          </div>
        )}

        {!loading && !failure && (
          <>
            <div className="note warn" style={{ marginTop: 14 }}>
              <span className="ico"><Icon name="pencil" /></span>
              <span>
                <strong>{t.draftReviewTitle}</strong>{' '}
                {t.draftReviewBody}
              </span>
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label htmlFor="draft-subject">{t.draftSubject}</label>
              <input
                id="draft-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="draft-body">{t.draftBody}</label>
              <textarea
                id="draft-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                style={{ minHeight: 240, fontFamily: 'inherit', fontSize: 14 }}
              />
            </div>

            <div className="actions" style={{ marginTop: 14 }}>
              <button className="btn primary" onClick={() => void copy()}>
                {copied ? <><Icon name="check" size={14} /> {t.draftCopied}</> : t.draftCopy}
              </button>
              <a className="btn ghost" href={buildMailto({ subject, body })} target="_blank" rel="noreferrer">
                {t.draftOpenMail}
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
