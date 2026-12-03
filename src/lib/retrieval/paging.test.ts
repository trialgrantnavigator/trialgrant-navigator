/**
 * Tests for ClinicalTrials.gov result paging.
 *
 * The transport previously fetched once and returned the first 50 results, so
 * a query matching 1,034 trials contributed 50 and the rest were never seen.
 * `nextPageToken` existed in the response type and was read by nothing.
 *
 * These cover the ways a paging loop goes wrong: fetching forever, losing the
 * pages already gathered when a later one fails, and miscounting the bound.
 * The fixture transport returns everything at once, so none of this is covered
 * anywhere else.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLiveTransport } from './liveTransport';
import type { CtgovQuery } from './ctgovTypes';

const QUERY: CtgovQuery = { 'query.cond': 'cancer', pageSize: 50, countTotal: true };

/** A response carrying `count` studies and optionally a continuation token. */
function page(count: number, nextPageToken?: string, totalCount = 999) {
  return {
    ok: true,
    json: async () => ({
      totalCount,
      studies: Array.from({ length: count }, (_, i) => ({
        protocolSection: { identificationModule: { nctId: `NCT${nextPageToken ?? 'end'}${i}` } },
      })),
      ...(nextPageToken ? { nextPageToken } : {}),
    }),
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('ClinicalTrials.gov paging', () => {
  it('follows nextPageToken and concatenates every page', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page(50, 'p2'))
      .mockResolvedValueOnce(page(50, 'p3'))
      .mockResolvedValueOnce(page(20));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport().searchClinicalTrialsGov('tierA_national', QUERY);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.studies).toHaveLength(120);
  });

  it('stops as soon as a page has no continuation token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(page(12));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport().searchClinicalTrialsGov('tier0_local', QUERY);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.studies).toHaveLength(12);
  });

  it('stops at the page cap even when the registry keeps offering tokens', async () => {
    // A registry that always returns a token would otherwise page forever.
    const fetchMock = vi.fn().mockResolvedValue(page(50, 'always-more'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport().searchClinicalTrialsGov('tierA_national', QUERY);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(result.studies).toHaveLength(250);
  });

  it('keeps the pages already gathered when a later page fails every retry', async () => {
    // Losing two good pages because the third 500s would be a worse outcome
    // for a patient than a slightly short list.
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page(50, 'p2'))
      .mockResolvedValueOnce(page(50, 'p3'))
      .mockResolvedValue({ ok: false, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport({ pageRetryDelayMs: 0 }).searchClinicalTrialsGov(
      'tierA_national',
      QUERY,
    );

    expect(result.studies).toHaveLength(100);
  });

  it('returns an empty result when the very first page fails every retry', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport({ pageRetryDelayMs: 0 }).searchClinicalTrialsGov(
      'tierA_national',
      QUERY,
    );

    expect(result.studies).toEqual([]);
    expect(result.totalCount).toBe(0);
  });

  it('retries a page that fails once, rather than truncating early', async () => {
    // Real case: the same profile, searched minutes apart, returned a very
    // different trial count with no error shown -- a live-registry blip on
    // one page was silently read as "no more results" instead of "try again".
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page(50, 'p2'))
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValueOnce(page(30));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport({ pageRetryDelayMs: 0 }).searchClinicalTrialsGov(
      'tierA_national',
      QUERY,
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.studies).toHaveLength(80);
  });

  it('reports the registry total from the first page, not the page count', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page(50, 'p2', 1034))
      .mockResolvedValueOnce(page(50, undefined, 1034));
    vi.stubGlobal('fetch', fetchMock);

    const result = await createLiveTransport().searchClinicalTrialsGov('tierA_national', QUERY);

    expect(result.totalCount).toBe(1034);
  });

  it('sends the continuation token on subsequent requests only', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page(50, 'token-abc'))
      .mockResolvedValueOnce(page(5));
    vi.stubGlobal('fetch', fetchMock);

    await createLiveTransport().searchClinicalTrialsGov('tierA_national', QUERY);

    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('pageToken');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('pageToken=token-abc');
  });
});
