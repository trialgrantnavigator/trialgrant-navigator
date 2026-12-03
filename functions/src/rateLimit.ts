/**
 * Per-IP rate limiting. Design doc §5.1, layer 2.
 *
 * State is keyed on a salted hash of the caller's IP, never the raw address, and
 * holds only a counter and a window boundary — no request contents, no session
 * linkage, nothing that could reconstruct what anyone searched for.
 *
 * Counters live in Firestore because Cloud Functions instances are ephemeral and
 * horizontally scaled — an in-process counter resets on cold start and is
 * inconsistent across concurrent instances, which is the same as no limit at all.
 *
 * The decision itself lives in `rateLimitPolicy.ts`; this file is the storage
 * wrapper around it.
 */

import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { rateLimitMaxRequests, rateLimitWindowSeconds } from './config.js';
import { decideRateLimit, hashIp, type RateLimitState } from './rateLimitPolicy.js';

export { clientIpFrom } from './rateLimitPolicy.js';

const COLLECTION = 'rate_limits';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export async function checkRateLimit(ip: string): Promise<RateLimitResult> {
  const policy = {
    maxRequests: rateLimitMaxRequests(),
    windowSeconds: rateLimitWindowSeconds(),
  };
  const db = getFirestore();
  const ref = db.collection(COLLECTION).doc(hashIp(ip, process.env.RATE_LIMIT_SALT ?? ''));
  const now = Date.now();

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    const state: RateLimitState | null = data
      ? {
          count: Number(data.count ?? 0),
          windowStartMs: data.windowStart instanceof Timestamp ? data.windowStart.toMillis() : 0,
        }
      : null;

    const decision = decideRateLimit(state, now, policy);

    if (decision.allowed) {
      tx.set(ref, {
        count: decision.nextCount,
        windowStart: Timestamp.fromMillis(decision.nextWindowStartMs),
        // Firestore TTL policy field — configure a TTL on `expiresAt` for this
        // collection so spent counters are reaped rather than accumulating.
        expiresAt: Timestamp.fromMillis(decision.nextWindowStartMs + policy.windowSeconds * 2000),
      });
    }

    return {
      allowed: decision.allowed,
      remaining: decision.remaining,
      retryAfterSeconds: decision.retryAfterSeconds,
    };
  });
}
