import './paused.css';

const CONTACT_EMAIL = 'trialgrantnavigator@gmail.com';
const NCI_PHONE = '1-800-422-6237';

/** The whole site for now. Static on purpose: no search code, requests,
 *  counters or stored data. Copy and look follow the main site's hero. */
export function PausedPage() {
  return (
    <div className="pz">
      <header className="pz-header">
        <img className="pz-mark" src="/icon.svg" alt="" width="42" height="42" />
        <div className="pz-brand">TrialGrant Navigator</div>
      </header>

      <main>
        <section className="pz-hero">
          <div className="pz-story">
            <div className="pz-title">
              <div className="pz-eyebrow">In development</div>
              <h1>The right trial can exist and still feel out of reach.</h1>
            </div>
            <figure className="pz-print">
              <img
                src="/connor-and-dad.jpg"
                alt="Connor Hankins as a boy in a baseball uniform, standing with his father on a porch"
              />
              <figcaption>Connor and his dad</figcaption>
            </figure>
            <div className="pz-body">
              <p>
                I learned this when cancer reached my family. Finding a trial
                was only half of it. Getting there was its own fight.
              </p>
              <p>
                <strong>
                  So I’m building a free, non-commercial way to find cancer
                  trials you may qualify for, and help getting there.
                </strong>
              </p>

              <div className="pz-sig">
                <div className="pz-faces">
                  <img src="/connor.jpg" alt="Connor Hankins" />
                </div>
                <div>
                  <span className="pz-hand">Connor</span>
                  <small>Founder, TrialGrant Navigator</small>
                </div>
              </div>
            </div>
          </div>

          <div className="pz-status">TrialGrant Navigator isn’t available yet.</div>
        </section>

        <section className="pz-help">
          <h2>Looking for a trial today?</h2>
          <div className="pz-grid">
            <div>
              <h3>Talk to someone</h3>
              <p>
                The National Cancer Institute’s free, confidential line is open
                weekdays, 9 a.m. to 9 p.m. ET.
              </p>
              <a className="pz-btn" href={`tel:${NCI_PHONE}`}>{NCI_PHONE}</a>
            </div>
            <div>
              <h3>Search on your own</h3>
              <p>
                ClinicalTrials.gov is the U.S. government’s registry of clinical
                studies.
              </p>
              <a
                className="pz-btn"
                href="https://clinicaltrials.gov/"
                target="_blank"
                rel="noreferrer"
              >
                ClinicalTrials.gov
              </a>
            </div>
          </div>
          <p className="pz-es" lang="es">
            <strong>En español:</strong> para información gratuita y confidencial
            sobre ensayos clínicos, llame al Instituto Nacional del Cáncer al{' '}
            <a className="pz-phone" href={`tel:${NCI_PHONE}`}>{NCI_PHONE}</a>.
          </p>
        </section>
      </main>

      <footer className="pz-footer">
        <p>© 2026 TrialGrant Navigator LLC.</p>
        <p>
          <a href={`mailto:${CONTACT_EMAIL}`} target="_blank" rel="noreferrer">
            {CONTACT_EMAIL}
          </a>
        </p>
      </footer>
    </div>
  );
}
