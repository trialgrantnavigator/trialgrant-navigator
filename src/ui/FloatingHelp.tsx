/**
 * Floating "Contact & feedback" button, on every page.
 *
 * It leads to email rather than a form the app submits. The app has no
 * account system and stores nothing about a search, and a free-text feedback
 * box feeding a database would be the first place a patient's diagnosis or
 * name could end up stored on our side. Email keeps whatever someone chooses
 * to share in a channel they control and can see.
 *
 * One button, not separate "contact" and "feedback" ones: both went to the
 * same inbox, so two buttons only asked people to make a choice that led
 * nowhere different.
 *
 * The panel shows the address with a copy button as well as a mail link,
 * because a mailto link does nothing visible for people who only use webmail —
 * which, without a fallback, reads as a broken button.
 */

import { useEffect, useState } from 'react';
import type { Strings } from './strings';
import { Icon } from './Icon';

function mailto(address: string, subject: string, body: string): string {
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function FloatingHelp({ t }: { t: Strings }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(t.contactEmail);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="fab-wrap">
      {open && (
        <div className="fab-panel" role="dialog" aria-labelledby="fab-panel-title">
          <button className="x" onClick={() => setOpen(false)} aria-label={t.close}>×</button>
          <h3 id="fab-panel-title">{t.fabTitle}</h3>
          <p className="muted">{t.fabBody}</p>
          <p className="fab-privacy">{t.fabPrivacy}</p>
          <div className="fab-actions">
            <a className="btn primary sm" href={mailto(t.contactEmail, t.fabSubject, t.fabTemplate)} target="_blank" rel="noreferrer">
              <Icon name="mail" size={14} /> {t.fabEmailUs}
            </a>
            <button className="btn ghost sm" onClick={() => void copyAddress()}>
              {copied ? <><Icon name="check" size={14} /> {t.fabCopied}</> : t.fabCopy}
            </button>
          </div>
          <p className="fab-address">{t.contactEmail}</p>
        </div>
      )}

      <button
        className={`fab ${open ? 'on' : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t.fabLabel}
        title={t.fabLabel}
      >
        <Icon name="chat" size={22} />
      </button>
    </div>
  );
}
