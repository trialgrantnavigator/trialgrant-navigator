import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleWithin } from './settleWithin';

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  // Never settles: the shape of the stall seen in Mac Safari on 2026-10-03.
  getDocs: vi.fn(() => new Promise(() => {})),
}));
vi.mock('./firebase', () => ({ getDb: vi.fn(() => ({})) }));

afterEach(() => {
  vi.useRealTimers();
});

describe('settleWithin', () => {
  it('passes the result through when the work finishes in time', async () => {
    await expect(settleWithin(Promise.resolve('token'), 1_000, null)).resolves.toBe('token');
  });

  it('resolves to the fallback when the work fails', async () => {
    await expect(settleWithin(Promise.reject(new Error('refused')), 1_000, null)).resolves.toBeNull();
  });

  it('resolves to the fallback when the work never settles', async () => {
    vi.useFakeTimers();
    const pending = settleWithin(new Promise<string>(() => {}), 8_000, 'fallback');
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(pending).resolves.toBe('fallback');
  });
});

describe('loadReferenceData', () => {
  // Before the limit, a read that never settled held the search on "Reading
  // your report" for as long as the page stayed open.
  it('gives up on a read that never settles and degrades instead', async () => {
    vi.useFakeTimers();
    const { loadReferenceData } = await import('./firestoreData');
    let result: unknown;
    void loadReferenceData().then((value) => {
      result = value;
    });
    await vi.advanceTimersByTimeAsync(8_000);
    expect(result).toEqual({ supplementalTrials: [], degraded: true });
  });
});
