import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('reportVisit', () => {
  it('sends one site_visits tick and nothing that could identify a visitor', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const { reportVisit } = await import('./metrics');

    await reportVisit({ baseUrl: 'https://x.test', getAppCheckToken: async () => 'tok' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://x.test/api/metrics');
    expect(JSON.parse(init.body)).toEqual({
      counters: { site_visits: 1 },
      cancerGroup: null,
      countryCode: null,
    });
    expect(init.headers['X-Firebase-AppCheck']).toBe('tok');
  });

  it('counts a page load once even if called twice (React dev double-mount)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const { reportVisit } = await import('./metrics');

    await reportVisit({});
    await reportVisit({});

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never throws when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { reportVisit } = await import('./metrics');
    await expect(reportVisit({})).resolves.toBeUndefined();
  });
});
