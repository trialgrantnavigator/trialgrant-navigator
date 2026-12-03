/**
 * Shown instead of a search when the patient's age is under 18. The site
 * serves adults only at launch (Connor, 2026-10-07): children's cancer
 * trials run mostly through children's hospitals and the Children's Oncology
 * Group, and the site's checks were built and tested on adult cases. It
 * still points families to the children's travel programs we've checked,
 * since those are real help, without running a search or sending anything.
 */

import { REAL_GRANTS } from '@/data/realGrants';
import { isChildSpecific } from '@/lib/gates/grantFilter';
import type { Strings } from './strings';

const CHILDREN_PROGRAMS = REAL_GRANTS.filter(
  (grant) => isChildSpecific(grant) && grant.verification_status !== 'discontinued',
);

export function MinorNotice({ t }: { t: Strings }) {
  return (
    <div className="note info minor-note" id="minor-note" role="status" style={{ marginTop: 12 }}>
      <span className="ico" aria-hidden="true">i</span>
      <div>
        <strong>{t.minorTitle}</strong>
        <p>{t.minorBody}</p>
        <p>
          <a href="https://childrensoncologygroup.org/" target="_blank" rel="noreferrer">{t.minorCog}</a>
        </p>
        <p>{t.minorPrograms}</p>
        <ul>
          {CHILDREN_PROGRAMS.map((grant) => (
            <li key={grant.id}>
              <a href={grant.application_url} target="_blank" rel="noreferrer">
                {grant.organization}: {grant.program_name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
