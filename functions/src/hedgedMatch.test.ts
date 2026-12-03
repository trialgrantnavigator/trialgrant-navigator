import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateMatchHedged, HEDGE_AFTER_MS, MEDIUM_DEADLINE_MS, OVERALL_DEADLINE_MS } from './hedgedMatch.js';
import type { ThinkingLevel, VertexGenerateResult } from './vertex.js';

/** A fake model: each level answers (or fails) after a set delay, unless cancelled. */
function fakeModel(plan: Partial<Record<ThinkingLevel, { afterMs: number; fail?: boolean }>>) {
  const calls: ThinkingLevel[] = [];
  const cancelled: ThinkingLevel[] = [];
  const generate = ({ thinkingLevel, signal }: { thinkingLevel: ThinkingLevel; signal: AbortSignal }) => {
    calls.push(thinkingLevel);
    const step = plan[thinkingLevel];
    return new Promise<VertexGenerateResult>((resolve, reject) => {
      signal.addEventListener('abort', () => cancelled.push(thinkingLevel));
      if (!step) return; // never answers
      setTimeout(() => {
        if (signal.aborted) return;
        if (step.fail) reject(new Error(`${thinkingLevel} failed`));
        else resolve({ text: thinkingLevel, usage: {} });
      }, step.afterMs);
    });
  };
  return { generate, calls, cancelled };
}

async function run(model: ReturnType<typeof fakeModel>, reserveExtraCall = async () => true) {
  const pending = generateMatchHedged({ generate: model.generate, reserveExtraCall });
  pending.catch(() => {});
  await vi.runAllTimersAsync();
  return pending;
}

describe('matching with a time limit', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('uses MEDIUM alone when it answers before the hedge starts', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 15_000 } });
    await expect(run(model)).resolves.toMatchObject({ text: 'MEDIUM', thinkingLevel: 'MEDIUM', hedged: false });
    expect(model.calls).toEqual(['MEDIUM']);
  });

  it('prefers MEDIUM over an earlier LOW answer while MEDIUM is inside its deadline', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 40_000 }, LOW: { afterMs: 12_000 } });
    await expect(run(model)).resolves.toMatchObject({ thinkingLevel: 'MEDIUM', hedged: true });
    expect(model.calls).toEqual(['MEDIUM', 'LOW']);
  });

  it('uses LOW when MEDIUM misses its deadline, and cancels MEDIUM', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 110_000 }, LOW: { afterMs: 12_000 } });
    const started = Date.now();
    const pending = generateMatchHedged({ generate: model.generate, reserveExtraCall: async () => true });
    let answeredAt = 0;
    pending.then(() => { answeredAt = Date.now() - started; }, () => {});
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toMatchObject({ text: 'LOW', thinkingLevel: 'LOW', hedged: true });
    expect(answeredAt).toBe(MEDIUM_DEADLINE_MS);
    expect(model.cancelled).toContain('MEDIUM');
  });

  it('uses LOW as soon as it arrives when that is after the MEDIUM deadline', async () => {
    const model = fakeModel({ LOW: { afterMs: MEDIUM_DEADLINE_MS - HEDGE_AFTER_MS + 3_000 } });
    await expect(run(model)).resolves.toMatchObject({ thinkingLevel: 'LOW' });
  });

  it('starts LOW at once when MEDIUM fails, without waiting for the hedge timer', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 2_000, fail: true }, LOW: { afterMs: 10_000 } });
    const started = Date.now();
    const pending = generateMatchHedged({ generate: model.generate, reserveExtraCall: async () => true });
    let answeredAt = 0;
    pending.then(() => { answeredAt = Date.now() - started; }, () => {});
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toMatchObject({ thinkingLevel: 'LOW' });
    expect(answeredAt).toBe(12_000);
  });

  it('takes a late MEDIUM answer when LOW failed', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 50_000 }, LOW: { afterMs: 5_000, fail: true } });
    await expect(run(model)).resolves.toMatchObject({ thinkingLevel: 'MEDIUM' });
  });

  it('fails when both calls fail', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 1_000, fail: true }, LOW: { afterMs: 1_000, fail: true } });
    await expect(run(model)).rejects.toThrow('LOW failed');
  });

  it('gives up at the overall deadline and cancels both calls', async () => {
    const model = fakeModel({});
    await expect(run(model)).rejects.toMatchObject({ status: 504 });
    expect(model.cancelled.sort()).toEqual(['LOW', 'MEDIUM']);
    expect(OVERALL_DEADLINE_MS).toBeLessThan(60_000);
  });

  it('runs MEDIUM alone when the daily ceiling refuses the extra call', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 50_000 }, LOW: { afterMs: 5_000 } });
    await expect(run(model, async () => false)).resolves.toMatchObject({ thinkingLevel: 'MEDIUM', hedged: false });
    expect(model.calls).toEqual(['MEDIUM']);
  });

  it('fails with MEDIUM’s error when MEDIUM fails and the ceiling refuses the extra call', async () => {
    const model = fakeModel({ MEDIUM: { afterMs: 1_000, fail: true } });
    await expect(run(model, async () => false)).rejects.toThrow('MEDIUM failed');
  });

  it('reserves the extra call only when it actually starts one', async () => {
    const reserve = vi.fn(async () => true);
    await run(fakeModel({ MEDIUM: { afterMs: 5_000 } }), reserve);
    expect(reserve).not.toHaveBeenCalled();
    await run(fakeModel({ MEDIUM: { afterMs: 30_000 } }), reserve);
    expect(reserve).toHaveBeenCalledTimes(1);
  });
});
