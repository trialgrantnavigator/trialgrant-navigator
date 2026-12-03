import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPublicationSummary } from './europePmc';

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}

describe('fetchPublicationSummary', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns null without calling the network when there is no NCT ID', async () => {
    const result = await fetchPublicationSummary(null);
    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a count and a results URL for a trial with linked articles', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ articles: [{ pmcid: 'PMC1' }, { pmcid: 'PMC2' }] }),
    );
    const result = await fetchPublicationSummary('NCT-BASIC-TEST');
    expect(result).toEqual({
      nctId: 'NCT-BASIC-TEST',
      count: 2,
      url: expect.stringContaining('PMCID%3APMC1'),
    });
  });

  // This is the actual bug report: the card said 4, the page it linked to
  // said 18, because the link re-ran a broader plain-text search instead of
  // pointing at the same articles that were counted. The link must be built
  // from the ids just fetched, so what someone sees after clicking always
  // matches what the card said, on every trial, not just the ones where the
  // two searches happen to agree.
  it('links to exactly the counted articles, not a re-run search', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ articles: [{ pmcid: 'PMC111' }, { pmcid: 'PMC222' }, { pmcid: 'PMC333' }] }),
    );
    const result = await fetchPublicationSummary('NCT-LINK-TEST');
    const url = new URL(result!.url);
    const query = url.searchParams.get('query')!;
    expect(query).toBe('PMCID:PMC111 OR PMCID:PMC222 OR PMCID:PMC333');
    expect(query).not.toContain('NCT-LINK-TEST');
  });

  // A MEDLINE-only record can lack a PMCID; its EXT_ID (their PMID) still
  // resolves on Europe PMC's own search, confirmed live.
  it('falls back to EXT_ID for an article with no PMCID', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ articles: [{ pmcid: 'PMC1' }, { extId: '37745073' }] }),
    );
    const result = await fetchPublicationSummary('NCT-MEDLINE-TEST');
    const query = new URL(result!.url).searchParams.get('query')!;
    expect(query).toBe('PMCID:PMC1 OR EXT_ID:37745073');
  });

  // A count with nothing to verify it against is worse than showing nothing.
  it('returns null if every article is missing both ids', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [{ source: 'MED' }] }));
    expect(await fetchPublicationSummary('NCT-NOID-TEST')).toBeNull();
  });

  // The whole point of this endpoint over a plain-text search: zero linked
  // articles reads as zero, not as an error to paper over.
  it('returns null, not zero, when a trial has no linked articles', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [] }));
    expect(await fetchPublicationSummary('NCT-ZERO-TEST')).toBeNull();
  });

  it('returns null on a non-ok response rather than throwing', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, false));
    expect(await fetchPublicationSummary('NCT-NOTOK-TEST')).toBeNull();
  });

  it('returns null on a network failure rather than throwing', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    expect(await fetchPublicationSummary('NCT-FAIL-TEST')).toBeNull();
  });

  it('returns null when the response has no articles field at all', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ somethingElse: true }));
    expect(await fetchPublicationSummary('NCT-NOFIELD-TEST')).toBeNull();
  });

  // Supplementary information must never repeat a call for every re-render of
  // the same result list — a saved search re-run, or a card scrolling back
  // into view, should not hit the network again this session.
  it('caches a result and does not call the network twice for the same trial', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [{ pmcid: 'PMC1' }] }));
    const first = await fetchPublicationSummary('NCT-CACHE-TEST-1');
    const second = await fetchPublicationSummary('NCT-CACHE-TEST-1');
    expect(first).toEqual(second);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('caches a null (no articles) result too', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [] }));
    await fetchPublicationSummary('NCT-CACHE-TEST-2');
    await fetchPublicationSummary('NCT-CACHE-TEST-2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // A dropped connection is not the same fact as "no publications", and must
  // not calcify into that for the rest of the session.
  it('does not cache a network failure, so a later call can retry', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [{ pmcid: 'PMC1' }] }));
    const first = await fetchPublicationSummary('NCT-CACHE-TEST-3');
    const second = await fetchPublicationSummary('NCT-CACHE-TEST-3');
    expect(first).toBeNull();
    expect(second?.count).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends only the NCT ID on the wire, nothing from the clinical profile', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ articles: [] }));
    await fetchPublicationSummary('NCT-WIRE-TEST');
    const calledUrl = fetchMock.mock.calls[0]?.[0] as string;
    expect(calledUrl).toContain('entity=NCT-WIRE-TEST');
    expect(calledUrl).not.toMatch(/pancreatic|kras|biomarker/i);
  });
});
