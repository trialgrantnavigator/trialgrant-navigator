# TrialGrant Navigator

A free, non-commercial tool for finding cancer clinical trials a patient may
qualify for, and programs that help pay for the travel and lodging to get
there. It runs at [trialgrantnavigator.org](https://trialgrantnavigator.org).

> **Status:** in development. The live site currently shows a placeholder
> page (`src/PausedPage.tsx`) while the search tool is prepared for launch.
> The full app is in this repository.

> **Not medical advice.** Results are a starting point to discuss with an
> oncologist. The tool cannot decide whether anyone is eligible for a trial.

## What it does

1. **Reads a pathology report or a plain-language description** and removes
   identifying details (names, dates of birth, record and ID numbers, phone
   numbers, email and other contact details) *in the browser*, before
   anything leaves the device.
2. **Extracts the clinical fields** that matter for matching: cancer type,
   stage, biomarkers, age, sex, prior treatment and country. A field it
   can't read confidently is left blank for the user to fill in. Blank beats
   wrong.
3. **Searches trial registries live:** ClinicalTrials.gov directly from the
   browser, and the NCI Clinical Trials Reporting Program through a small
   server proxy (its key must stay secret).
4. **Runs deterministic safety checks** that hide trials for a different
   organ, a contradicting receptor or biomarker status, the wrong line of
   therapy, or sites that are no longer recruiting.
5. **Ranks what is left.** The server asks an AI model to rank the trials
   and explain each fit. If that step is unavailable, a deterministic local
   ranker takes over, and the page says so.
6. **Matches assistance programs** for travel and lodging, and drafts a
   message the patient can bring to their doctor.

English and Spanish are supported throughout.

## Privacy by design

- The report text is de-identified in the browser and never uploaded.
- Only a short list of clinical fields is sent to search and rank. No search
  is stored, and there are no accounts.
- The database holds only curated reference data (assistance programs and a
  few supplemental trials) and anonymous counters, never anything about a
  user.

## How it's built

- **Frontend:** React 19, TypeScript and Vite (`src/`)
- **Backend:** one Firebase Cloud Function (Node 22) that proxies the AI
  model and the NCI registry, with App Check, an origin allowlist, a
  per-network rate limit and a daily call ceiling (`functions/`)
- **Data:** Firestore, for reference data only

Places to start reading:

| Area | Where |
|---|---|
| The whole search, step by step | `src/lib/pipeline.ts` |
| De-identification and field extraction | `src/lib/redaction/` |
| Registry queries | `src/lib/retrieval/` |
| Safety checks | `src/lib/gates/` |
| Local ranker (no-AI fallback) | `src/lib/matching/localRanker.ts` |
| The AI prompt and response checks | `functions/src/prompt.ts` |
| All site text, English and Spanish | `src/ui/strings.ts` |

## Running it locally

Requires Node 22.

```bash
npm install
cp .env.example .env
cp src/data/realGrants.example.ts src/data/realGrants.ts
npm test
npm run dev
```

- The curated assistance-program list isn't part of this repository. The
  second `cp` puts made-up sample programs in its place; tests about the
  real programs skip when the sample list is in use.
- `npm run dev` serves the placeholder page. To run the full app, render
  `<App />` instead of `<PausedPage />` in `src/main.tsx`, and set
  `publicDir` back to `public` in `vite.config.ts`.
- Without your own Firebase project and proxy settings in `.env`, the AI
  ranking step falls back to the local ranker. Set `VITE_ENABLE_MODEL=false`
  to use the local ranker directly.

## Contributing and contact

This project isn't accepting code contributions right now. If you find a
bug, a wrong result, or a safety problem, or have a question, please email
[trialgrantnavigator@gmail.com](mailto:trialgrantnavigator@gmail.com).
Please don't send anyone's real medical report or identifying details.

## License

[Apache License 2.0](LICENSE)

The license covers the code, not the TrialGrant Navigator name or logo. A
copy or fork needs its own name, so no one mistakes it for this site and
its checked program data.
