import { reportClientError } from './errorReporting';

/**
 * Waits for `work`, but never longer than `timeoutMs`: past that, resolves to
 * `fallback` instead. The underlying work is not cancelled, only no longer
 * waited on.
 *
 * For the waits before a search starts (the App Check token, the reference
 * data read, the grants call). None of them had a limit, and on 2026-10-03
 * one of them never settled in Connor's Mac Safari: the loading screen sat on
 * "Reading your report" indefinitely and no request ever reached the server.
 * Every one of these already has a degraded path for failure; a hang skipped
 * that path entirely, so a stall is turned into the failure it should have
 * been.
 */
export function settleWithin<T>(work: Promise<T>, timeoutMs: number, fallback: T, label?: string): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => {
      // A wait that timed out is exactly the silent stall this exists for,
      // so it is reported (errorReporting.ts) with which wait it was.
      if (label) reportClientError('timeout', `${label} timed out after ${timeoutMs / 1000}s`);
      resolve(fallback);
    }, timeoutMs);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}
