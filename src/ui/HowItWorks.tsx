/**
 * End-to-end explanation of the matching pipeline. Unlinked route, like §11's
 * impact page.
 *
 * Every claim here is checkable against the code, and that is the point: this
 * page exists to be verified by a skeptical reader, not to reassure. Where the
 * tool is weak — unread eligibility criteria, country-level distance fallback,
 * an advisory grant check that never excludes — it says so in the same voice it
 * uses for the parts that work. A capabilities page that only lists strengths
 * invites more trust than the tool has earned, which is the failure §9 warns
 * about.
 *
 * The diagram is hand-authored SVG rather than a charting dependency: it themes
 * from the existing tokens, adds nothing to the bundle, and the one thing worth
 * drawing — where the privacy boundary sits — is a bespoke shape no chart
 * library would produce.
 */

import { SOURCE_CODE_URL, type Strings } from './strings';

/** Sized to the viewBox, not the viewport; the wrapper scales it responsively. */
const W = 720;

/**
 * The number of safety checks is the length of the list that describes them,
 * so the diagram, its alt text and section 5 cannot drift apart. The page
 * said "three" for weeks after receptor, gene, MSI and stage gates shipped.
 */
const gateCount = (t: Strings) => t.hiwGateList.length;

function Stage({
  y,
  n,
  title,
  body,
  tone = 'neutral',
}: {
  y: number;
  n: string;
  title: string;
  body: string;
  tone?: 'neutral' | 'device' | 'gate' | 'result';
}) {
  const fill =
    tone === 'device' ? 'var(--green-bg)'
    : tone === 'gate' ? '#fdf4e0'
    : tone === 'result' ? 'var(--indigo-050)'
    : '#ffffff';
  const stroke =
    tone === 'device' ? '#c5e6d3'
    : tone === 'gate' ? '#f0d9a0'
    : tone === 'result' ? 'var(--indigo-100)'
    : 'var(--line)';

  return (
    <g>
      <rect x={90} y={y} width={W - 180} height={62} rx={12} fill={fill} stroke={stroke} />
      <circle cx={118} cy={y + 31} r={13} fill="var(--indigo)" />
      <text x={118} y={y + 36} textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">
        {n}
      </text>
      <text x={142} y={y + 26} fontSize="14" fontWeight="650" fill="var(--ink)">
        {title}
      </text>
      <text x={142} y={y + 45} fontSize="12" fill="var(--ink-3)">
        {body}
      </text>
    </g>
  );
}

function Arrow({ from, to }: { from: number; to: number }) {
  return (
    <path
      d={`M ${W / 2} ${from} L ${W / 2} ${to}`}
      stroke="var(--line-2)"
      strokeWidth={2}
      markerEnd="url(#tgn-arrow)"
      fill="none"
    />
  );
}

function PipelineDiagram({ t }: { t: Strings }) {
  return (
    <div className="diagram-wrap">
      <svg
        viewBox={`0 0 ${W} 866`}
        className="pipeline-svg"
        role="img"
        aria-label={t.hiwDiagramAlt(gateCount(t))}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <marker id="tgn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--line-2)" />
          </marker>
        </defs>

        {/* The device boundary is the most important thing on this diagram, so
            it is drawn as territory rather than as another box. */}
        <rect
          x={62}
          y={14}
          width={W - 124}
          height={188}
          rx={16}
          fill="rgba(233,246,239,0.35)"
          stroke="#c5e6d3"
          strokeDasharray="5 4"
        />
        <text x={78} y={34} fontSize="11" fontWeight="700" fill="var(--green)" letterSpacing="0.06em">
          {t.hiwOnDevice}
        </text>

        <Stage y={44} n="1" title={t.hiwD1Title} body={t.hiwD1Body} tone="device" />
        <Arrow from={106} to={124} />
        <Stage y={126} n="2" title={t.hiwD2Title} body={t.hiwD2Body} tone="device" />

        <Arrow from={188} to={232} />
        <text x={W / 2 + 12} y={214} fontSize="11" fontStyle="italic" fill="var(--ink-4)">
          {t.hiwBoundaryNote}
        </text>

        <Stage y={234} n="3" title={t.hiwD3Title} body={t.hiwD3Body} />
        <Arrow from={296} to={314} />
        <Stage y={316} n="4" title={t.hiwD4Title} body={t.hiwD4Body} />
        <Arrow from={378} to={396} />
        <Stage y={398} n="5" title={t.hiwD5Title} body={t.hiwD5Body} />
        <Arrow from={460} to={478} />
        <Stage y={480} n="6" title={t.hiwD6Title} body={t.hiwD6Body} />
        <Arrow from={542} to={560} />
        <Stage y={562} n="7" title={t.hiwD7Title} body={t.hiwD7Body(gateCount(t))} tone="gate" />
        <Arrow from={624} to={642} />
        <Stage y={644} n="8" title={t.hiwD8Title} body={t.hiwD8Body} tone="result" />
        <Arrow from={706} to={724} />
        <Stage y={726} n="9" title={t.hiwD9Title} body={t.hiwD9Body} />

        <text x={W / 2} y={816} textAnchor="middle" fontSize="11" fill="var(--ink-4)">
          {t.hiwDiagramFoot}
        </text>
      </svg>
      <StageList t={t} />
    </div>
  );
}

function StageList({ t }: { t: Strings }) {
  const onDevice: Array<[string, string, string]> = [
    ['1', t.hiwD1Title, t.hiwD1Body],
    ['2', t.hiwD2Title, t.hiwD2Body],
  ];
  const sent: Array<[string, string, string, string]> = [
    ['3', t.hiwD3Title, t.hiwD3Body, 'neutral'],
    ['4', t.hiwD4Title, t.hiwD4Body, 'neutral'],
    ['5', t.hiwD5Title, t.hiwD5Body, 'neutral'],
    ['6', t.hiwD6Title, t.hiwD6Body, 'neutral'],
    ['7', t.hiwD7Title, t.hiwD7Body(gateCount(t)), 'gate'],
    ['8', t.hiwD8Title, t.hiwD8Body, 'result'],
    ['9', t.hiwD9Title, t.hiwD9Body, 'neutral'],
  ];

  return (
    <ol className="pipeline-steps">
      <li className="ps-band">{t.hiwOnDevice}</li>
      {onDevice.map(([n, title, body]) => (
        <li key={n} className="ps-step device">
          <span className="ps-n">{n}</span>
          <span className="ps-text">
            <strong>{title}</strong>
            <span>{body}</span>
          </span>
        </li>
      ))}
      <li className="ps-boundary">{t.hiwBoundaryNote}</li>
      {sent.map(([n, title, body, tone]) => (
        <li key={n} className={`ps-step ${tone}`}>
          <span className="ps-n">{n}</span>
          <span className="ps-text">
            <strong>{title}</strong>
            <span>{body}</span>
          </span>
        </li>
      ))}
      <li className="ps-foot">{t.hiwDiagramFoot}</li>
    </ol>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="hiw-section">
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

export function HowItWorks({ t }: { t: Strings }) {
  return (
    <div className="hiw">
      <header className="hiw-head">
        <h1>{t.hiwTitle}</h1>
        <p className="hiw-lede">{t.hiwLede}</p>
      </header>

      <PipelineDiagram t={t} />

      <Section id="privacy" title={t.hiwPrivacyTitle}>
        <p>{t.hiwPrivacyBody}</p>
        <div className="hiw-split">
          <div className="hiw-col good">
            <h3>{t.hiwStaysTitle}</h3>
            <ul>
              {t.hiwStaysList.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
          <div className="hiw-col sends">
            <h3>{t.hiwSentTitle}</h3>
            <ul>
              {t.hiwSentList.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        </div>
        <p className="hiw-note">{t.hiwPrivacyNote}</p>
      </Section>

      <Section id="stored" title={t.hiwStoredTitle}>
        <p>{t.hiwStoredBody}</p>
        <ul className="hiw-stored">
          {t.hiwStoredList.map((line) => <li key={line.slice(0, 32)}>{line}</li>)}
        </ul>
        <p className="hiw-note">{t.hiwStoredLocal}</p>
      </Section>

      <Section id="retrieval" title={t.hiwRetrievalTitle}>
        <p>{t.hiwRetrievalBody}</p>
        <ol className="hiw-tiers">
          {t.hiwTiers.map(([name, desc]) => (
            <li key={name}>
              <strong>{name}</strong>
              <span>{desc}</span>
            </li>
          ))}
        </ol>
        <p className="hiw-note">{t.hiwRetrievalNote}</p>
        <p>{t.hiwSetAsideBody}</p>
      </Section>

      <Section id="model" title={t.hiwModelTitle}>
        {/* The shortlist comes first because it is the step that decides what
            the model can consider at all — describing the model's ranking
            without it would leave the page's most consequential cut invisible. */}
        <p>{t.hiwShortlistBody}</p>
        <ol className="hiw-tiers">
          {t.hiwScoreList.map(([name, desc]) => (
            <li key={name}>
              <strong>{name}</strong>
              <span>{desc}</span>
            </li>
          ))}
        </ol>
        <p className="hiw-note">{t.hiwShortlistNote}</p>
        <p>{t.hiwModelBody}</p>
        <div className="hiw-callout">
          <h3>{t.hiwLineOfTherapyTitle}</h3>
          <p>{t.hiwLineOfTherapyBody}</p>
        </div>
        <p className="hiw-note">{t.hiwModelNote}</p>
      </Section>

      <Section id="gates" title={t.hiwGatesTitle}>
        <p>{t.hiwGatesBody(gateCount(t))}</p>
        <ol className="hiw-gates">
          {t.hiwGateList.map(([name, desc]) => (
            <li key={name}>
              <strong>{name}</strong>
              <span>{desc}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="grants" title={t.hiwGrantsTitle}>
        <p>{t.hiwGrantsBody}</p>
        <p className="hiw-note">{t.hiwGrantsNote}</p>
      </Section>

      {/* Categories, not named products: named comparisons go stale and invite
          dispute. Every cell in the first column is a property of this code;
          the others describe what the user has to do, not what another
          service does with data. */}
      <Section id="compare" title={t.hiwCompareTitle}>
        <p>{t.hiwCompareIntro}</p>
        <div className="hiw-table-wrap" tabIndex={0} role="region" aria-label={t.hiwCompareTitle}>
          <table className="hiw-compare">
            <thead>
              <tr>
                {t.hiwCompareCols.map((col, i) => (
                  <th key={i} scope="col" className={i === 1 ? 'ours' : undefined}>{col || <span className="sr">{t.hiwCompareFeature}</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.hiwCompareRows.map(([label, ...cells]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {cells.map((cell, i) => (
                    <td key={i} className={i === 0 ? 'ours' : undefined}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {t.hiwCompareNotes.map((note) => <p key={note.slice(0, 24)} className="hiw-note">{note}</p>)}
      </Section>

      {/* Deliberately not the last word softened into a footnote. */}
      <Section id="limits" title={t.hiwLimitsTitle}>
        <div className="hiw-limits">
          <ul>
            {t.hiwLimitsList.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
        <p className="hiw-note">{t.hiwLimitsNote}</p>
      </Section>

      <p className="hiw-source">
        {t.hiwSource}{' '}
        <a href={SOURCE_CODE_URL} target="_blank" rel="noreferrer">{t.sourceCodeLink}</a>
      </p>
    </div>
  );
}
