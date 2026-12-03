/**
 * Rate-limit decision logic and IP hashing, separated from Firestore storage.
 *
 * Kept free of any dependency so the policy can be tested exhaustively without a
 * database. `rateLimit.ts` wraps these in the Firestore transaction that
 * persists the counter; the decision itself lives here and is used by that real
 * code path, not duplicated for tests.
 */

import { createHash } from 'node:crypto';

export interface RateLimitState {
  count: number;
  windowStartMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  /** Window start to persist — unchanged within a window, `nowMs` when it rolls over. */
  nextWindowStartMs: number;
  nextCount: number;
}

export interface RateLimitPolicy {
  maxRequests: number;
  windowSeconds: number;
}

export function decideRateLimit(
  state: RateLimitState | null,
  nowMs: number,
  policy: RateLimitPolicy,
): RateLimitDecision {
  const windowStartMs = state?.windowStartMs ?? 0;
  const elapsedSeconds = (nowMs - windowStartMs) / 1000;
  const withinWindow = state !== null && elapsedSeconds < policy.windowSeconds;
  const count = withinWindow ? state.count : 0;

  if (withinWindow && count >= policy.maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(policy.windowSeconds - elapsedSeconds)),
      nextWindowStartMs: windowStartMs,
      nextCount: count,
    };
  }

  const nextWindowStartMs = withinWindow ? windowStartMs : nowMs;
  return {
    allowed: true,
    remaining: Math.max(0, policy.maxRequests - count - 1),
    retryAfterSeconds: 0,
    nextWindowStartMs,
    nextCount: count + 1,
  };
}

/**
 * Extracts the caller IP. Cloud Functions sits behind a proxy, so the leftmost
 * `x-forwarded-for` entry is the original client.
 */
export function clientIpFrom(headers: Record<string, string | string[] | undefined>): string {
  const forwarded = headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = raw?.split(',')[0]?.trim();
  return first && first.length > 0 ? first : 'unknown';
}

/**
 * The stored key. The secret salt is what makes this one-way in practice: IPv4
 * is a 32-bit space, so a date-only salt could be brute-forced across every
 * possible address in seconds and the map inverted. The date component rotates
 * the key daily so counters cannot be correlated across days.
 */
export function hashIp(ip: string, secretSalt: string, at: Date = new Date()): string {
  const day = at.toISOString().slice(0, 10);
  return createHash('sha256').update(`${secretSalt}:${day}:${ip}`).digest('hex').slice(0, 32);
}
