import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanClientError, scrubMessage } from '../../functions/src/clientError';

describe('scrubMessage: nothing a person typed gets through', () => {
  it('removes registry links with the search in them', () => {
    expect(scrubMessage('Failed to fetch https://clinicaltrials.gov/api/v2/studies?query.cond=Breast%20Cancer&query.locn=Chicago'))
      .toBe('Failed to fetch [link]');
  });

  it('removes quoted text, emails and longer numbers', () => {
    expect(scrubMessage('Unexpected token in "Jane Doe, 67, pancreatic" near \'60661\''))
      .toBe('Unexpected token in [text] near [text]');
    expect(scrubMessage('bad value jane@example.com zip 60661 age 67'))
      .toBe('bad value [email] zip [n] age 67');
  });

  it('caps the length', () => {
    expect(scrubMessage('x'.repeat(500))).toHaveLength(200);
  });
});

describe('cleanClientError (server re-check)', () => {
  const ok = { kind: 'error', message: 'TypeError: x is undefined', source: 'index-abc.js:1:200', page: '/', browser: 'safari', mobile: true };

  it('keeps a well-formed report', () => {
    expect(cleanClientError(ok)).toEqual(ok);
  });

  it('rejects unknown kinds and coerces everything else to safe values', () => {
    expect(cleanClientError({ ...ok, kind: 'anything' })).toBeNull();
    expect(cleanClientError({ ...ok, page: '/?q=breast', source: 'https://x/a b.js?zip=60661', browser: 'netscape' }))
      .toEqual({ ...ok, page: 'other', source: '', browser: 'other' });
  });
});

describe('reportClientError', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  function browser() {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { pathname: '/how-it-works' }, addEventListener: () => {} });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Version/18 Mobile Safari/604.1' });
    return fetchMock;
  }

  it('sends one scrubbed report and never the same one twice', async () => {
    const fetchMock = browser();
    const { reportClientError } = await import('./errorReporting');
    const failure = Object.assign(new Error('Failed to fetch https://clinicaltrials.gov/?query.cond=Glioma'), { stack: '' });
    reportClientError('search_failed', failure);
    reportClientError('search_failed', failure);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/client-error');
    expect(JSON.parse(init.body)).toEqual({
      kind: 'search_failed', message: 'Error: Failed to fetch [link]', source: '',
      page: '/how-it-works', browser: 'safari', mobile: true,
    });
  });

  it('stops after five reports on one page', async () => {
    const fetchMock = browser();
    const { reportClientError } = await import('./errorReporting');
    for (let i = 0; i < 8; i++) reportClientError('error', new Error(`problem ${'abcdefgh'[i]}`));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});

describe('settleWithin reports a timed-out wait', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock('./errorReporting');
    vi.resetModules();
  });

  it('reports which wait timed out, and not one that settled', async () => {
    vi.useFakeTimers();
    const report = vi.fn();
    vi.doMock('./errorReporting', () => ({ reportClientError: report }));
    const { settleWithin } = await import('./settleWithin');
    const stuck = settleWithin(new Promise<string>(() => {}), 8000, 'fallback', 'App Check token');
    const quick = settleWithin(Promise.resolve('ok'), 8000, 'fallback', 'Reference data read');
    await vi.advanceTimersByTimeAsync(8000);
    expect(await stuck).toBe('fallback');
    expect(await quick).toBe('ok');
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('timeout', 'App Check token timed out after 8s');
  });
});
