/**
 * Publication lookup via Europe PMC's Annotations API, keyed by NCT ID.
 *
 * Not the search endpoint. A plain-text search for an NCT ID matched any
 * article that mentioned the string anywhere — a review citing dozens of
 * trials in a table returned as a "hit" for each of them, which on one real
 * trial in this app's own test data produced 492 "results" that were almost
 * entirely unrelated review articles. The Annotations API text-mines articles
 * for genuine references to a specific trial as an entity, and the same trial
 * returned 4 — the number that is actually true.
 *
 * The link users click through to is built from those same 4 article IDs, as
 * an OR'd id query, not from a second, broader search for the NCT ID. Linking
 * to a plain-text search reproduces exactly the over-matching problem the
 * Annotations API exists to avoid -- confirmed live: the same trial that
 * counts 4 here returns 5 (and on a real user's report, 18) from a plain
 * search, because the two are answering different questions. The id-query
 * link was confirmed, on the live site, to show exactly the 4 articles
 * counted -- "1-4 of 4 results" -- not a re-run search that can drift from
 * the number shown.
 *
 * Called straight from the browser: this endpoint returns
 * `access-control-allow-origin: *`, confirmed with a live preflight request,
 * so nothing about a patient's search needs to pass through our server to
 * use it. Only the trial's own public NCT ID is sent — never anything from
 * the clinical profile.
 *
 * No API key, no documented rate limit encountered in testing, and no batch
 * endpoint: a comma-separated `entity` list was tried and returned nothing,
 * so this is one request per trial, run in parallel across the cards on a
 * results page.
 */

const ANNOTATIONS_BASE_URL = 'https://www.ebi.ac.uk/europepmc/annotations_api/annotationsByEntity';

const DEFAULT_TIMEOUT_MS = 6_000;

export interface PublicationSummary {
  nctId: string;
  /** Distinct articles Europe PMC's text-mining linked to this trial. */
  count: number;
  /** The exact articles counted, as an id query -- never a re-run search. */
  url: string;
}

interface AnnotatedArticle {
  pmcid?: string;
  extId?: string;
}

/**
 * In-memory only, for the lifetime of the tab. A saved search re-run, or
 * scrolling a long result list back into view, should not repeat the same
 * lookups — but nothing here is written to any persistent storage, matching
 * the rest of the app's no-history-of-what-you-searched design.
 */
const cache = new Map<string, PublicationSummary | null>();

/**
 * PMCID where Europe PMC has one, EXT_ID (their PMID/source id) otherwise --
 * a MEDLINE-only record with no full text in PMC still has the latter.
 * Confirmed live that both forms resolve on their search: PMCID:PMC13563463
 * OR PMCID:PMC13511554 ... returns exactly the 4 articles counted, and
 * EXT_ID:37745073 alone resolves a PMCID-less record correctly.
 */
function resultsUrl(articles: AnnotatedArticle[]): string | null {
  const terms = articles
    .map((article) =>
      article.pmcid ? `PMCID:${article.pmcid}` : article.extId ? `EXT_ID:${article.extId}` : null,
    )
    .filter((term): term is string => term !== null);
  if (terms.length === 0) return null;
  return `https://europepmc.org/search?query=${encodeURIComponent(terms.join(' OR '))}`;
}

/**
 * Returns null on anything short of a clean, parseable success — a missing
 * NCT ID, a network failure, a timeout, an unexpected shape. This is
 * supplementary credibility information, never a reason to alter or block a
 * trial result, so every failure mode is silent by design rather than
 * surfaced as an error state on the card.
 */
export async function fetchPublicationSummary(
  nctId: string | null,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<PublicationSummary | null> {
  if (!nctId) return null;

  const cached = cache.get(nctId);
  if (cached !== undefined) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `${ANNOTATIONS_BASE_URL}?entity=${encodeURIComponent(nctId)}&format=JSON`,
      { signal: controller.signal },
    );
    if (!response.ok) {
      cache.set(nctId, null);
      return null;
    }

    const payload = (await response.json()) as { articles?: AnnotatedArticle[] };
    const articles = Array.isArray(payload.articles) ? payload.articles : [];
    const url = articles.length > 0 ? resultsUrl(articles) : null;
    // A count with nowhere honest to send someone is worse than showing
    // nothing -- if every article is missing both ids somehow, don't claim a
    // number with no way to verify it.
    const summary: PublicationSummary | null =
      articles.length > 0 && url ? { nctId, count: articles.length, url } : null;

    cache.set(nctId, summary);
    return summary;
  } catch {
    // Deliberately not cached: a transient failure (a dropped connection, an
    // aborted request from the timeout) should not become a permanent "no
    // publications" for the rest of the session.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
