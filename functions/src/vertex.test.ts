import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('google-auth-library', () => ({
  GoogleAuth: class {
    getClient() {
      return Promise.resolve({ request });
    }
  },
}));

const ok = { status: 200, data: { candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }], usageMetadata: {} } };

describe('generateMatch retry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    request.mockReset();
    process.env.GCLOUD_PROJECT = 'test-project';
  });
  afterEach(() => vi.useRealTimers());

  async function run() {
    const { generateMatch } = await import('./vertex.js');
    const pending = generateMatch('sys', 'prompt');
    // Observed before the timers advance, so a rejection is never momentarily unhandled.
    pending.catch(() => {});
    await vi.runAllTimersAsync();
    return pending;
  }

  it('recovers from a single momentary 429', async () => {
    request.mockResolvedValueOnce({ status: 429, data: {} }).mockResolvedValueOnce(ok);
    await expect(run()).resolves.toMatchObject({ text: '{"ok":1}' });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('retries only once, then surfaces the status', async () => {
    request.mockResolvedValue({ status: 503, data: {} });
    await expect(run()).rejects.toMatchObject({ status: 503 });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does not retry a request that is simply wrong', async () => {
    request.mockResolvedValue({ status: 400, data: {} });
    await expect(run()).rejects.toMatchObject({ status: 400 });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('makes one call when the first succeeds', async () => {
    request.mockResolvedValue(ok);
    await run();
    expect(request).toHaveBeenCalledTimes(1);
  });
  // Temperature 0 since 2026-10-03: the same patient should get the same
  // results (see MATCH_TEMPERATURE in config.ts). Pinned here so a change
  // to it is deliberate, not a side effect.
  it('passes the thinking level and the cancel signal to the request', async () => {
    request.mockResolvedValue(ok);
    const { generateMatch } = await import('./vertex.js');
    const controller = new AbortController();
    await generateMatch('sys', 'prompt', { thinkingLevel: 'LOW', signal: controller.signal });
    const sent = request.mock.calls[0]?.[0];
    expect(sent?.data?.generationConfig?.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    expect(sent?.signal).toBe(controller.signal);
  });

  it('does not retry a request that was cancelled during the pause', async () => {
    request.mockResolvedValueOnce({ status: 429, data: {} }).mockResolvedValueOnce(ok);
    const { generateMatch } = await import('./vertex.js');
    const controller = new AbortController();
    const pending = generateMatch('sys', 'prompt', { signal: controller.signal });
    pending.catch(() => {});
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await vi.runAllTimersAsync();
    await expect(pending).rejects.toMatchObject({ status: 0 });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('asks the model for temperature 0', async () => {
    request.mockResolvedValue(ok);
    await run();
    expect(request.mock.calls[0]?.[0]?.data?.generationConfig?.temperature).toBe(0);
  });
});
