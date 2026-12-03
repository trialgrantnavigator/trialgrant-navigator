/**
 * Privacy notice and terms of use, in plain language.
 *
 * Every statement here describes this code and its Google Cloud setup as
 * deployed — what the browser sends, what the server keeps and for how long —
 * so a change to any of those needs a matching change here. The server-side
 * retention figures come from the Firestore TTL policy on `rate_limits` and
 * the Cloud Logging `_Default` bucket's 30-day retention.
 */

import type { Strings } from './strings';

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="hiw-section">
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

export function Privacy({ t }: { t: Strings }) {
  const [before, afterPrivacy] = t.ppRecaptcha.split('{privacy}');
  const [between, after] = (afterPrivacy ?? '').split('{terms}');

  return (
    <div className="hiw">
      <header className="hiw-head">
        <h1>{t.ppTitle}</h1>
        <p className="hiw-lede">{t.ppLede}</p>
        <p className="hiw-note">{t.ppUpdated}</p>
      </header>

      <Section id="short" title={t.ppShortTitle}>
        <ul className="hiw-stored">
          {t.ppShortList.map((line) => <li key={line.slice(0, 32)}>{line}</li>)}
        </ul>
      </Section>

      <Section id="sent" title={t.ppSentTitle}>
        <ol className="hiw-gates">
          {t.ppSentList.map(([who, what]) => (
            <li key={who}>
              <strong>{who}</strong>
              <span>{what}</span>
            </li>
          ))}
        </ol>
        <p className="hiw-note">
          {before}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">{t.ppGooglePrivacy}</a>
          {between}
          <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer">{t.ppGoogleTerms}</a>
          {after}
        </p>
      </Section>

      <Section id="kept" title={t.ppKeptTitle}>
        <p>{t.ppKeptIntro}</p>
        <ul className="hiw-stored">
          {t.hiwStoredList.map((line) => <li key={line.slice(0, 32)}>{line}</li>)}
        </ul>
        <h3>{t.ppKeptLocalTitle}</h3>
        <ul className="hiw-stored">
          {t.ppKeptLocal.map((line) => <li key={line.slice(0, 32)}>{line}</li>)}
        </ul>
      </Section>

      <Section id="beta" title={t.ppBetaTitle}>
        <p>{t.ppBetaBody}</p>
      </Section>

      <Section id="never" title={t.ppNeverTitle}>
        <ul className="hiw-stored">
          {t.ppNeverList.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </Section>

      <Section id="children" title={t.ppChildrenTitle}>
        <p>{t.ppChildrenBody}</p>
      </Section>

      <Section id="terms" title={t.ppTermsTitle}>
        <ul className="hiw-stored">
          {t.ppTermsList.map((line) => <li key={line.slice(0, 32)}>{line}</li>)}
        </ul>
      </Section>

      <Section id="operator" title={t.ppOperatorTitle}>
        <p>{t.ppOperatorBody}</p>
      </Section>

      <Section id="contact" title={t.ppContactTitle}>
        <p>
          {t.ppContactBody}{' '}
          <a href={`mailto:${t.contactEmail}`} target="_blank" rel="noreferrer">{t.contactEmail}</a>
        </p>
      </Section>

      <Section id="changes" title={t.ppChangesTitle}>
        <p>{t.ppChangesBody}</p>
      </Section>
    </div>
  );
}
