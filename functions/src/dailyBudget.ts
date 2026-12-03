/**
 * Global daily ceiling on model calls. Design doc §5.1.
 *
 * The per-IP rate limiter bounds what one caller can do. It does nothing about
 * aggregate spend: a thousand distinct callers, a viral link, or a distributed
 * scraper each stay under the per-IP limit while the bill climbs without bound.
 * For a free tool funded by a non-profit, an unbounded bill is a real failure
 * mode, not a theoretical one.
 *
 * This is a single global counter per UTC day, checked before each model call.
 * It is the only control in the system that bounds *total* cost. Google Cloud
 * budgets do not — a budget alert notifies, it does not stop spending.
 *
 * The counter is aggregate: a date and a number. It records nothing about who
 * called or what they searched for, consistent with §11.
 */

import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { maxDailyModelCalls } from './config.js';

const COLLECTION = 'budget';

export interface BudgetDecision {
  allowed: boolean;
  used: number;
  limit: number;
}

export function utcDayKey(at: Date = new Date()): string {
  return at.toISOString().slice(0, 10);
}

/**
 * Reserves one model call against today's ceiling.
 *
 * Reserves rather than records: the increment happens before the upstream call,
 * so concurrent requests cannot each observe headroom that only one of them can
 * actually use. The cost is that a failed upstream call still consumes budget,
 * which is the right direction to err — over-counting caps spend slightly early,
 * under-counting lets it run past the limit.
 */
export async function reserveModelCall(at: Date = new Date()): Promise<BudgetDecision> {
  const limit = maxDailyModelCalls();
  const db = getFirestore();
  const ref = db.collection(COLLECTION).doc(utcDayKey(at));

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const used = Number(snapshot.data()?.modelCalls ?? 0);

    if (used >= limit) return { allowed: false, used, limit };

    tx.set(
      ref,
      {
        modelCalls: used + 1,
        // Retained well past the day it covers so the transparency page (§11)
        // and any cost review can read recent history.
        expiresAt: Timestamp.fromMillis(at.getTime() + 90 * 24 * 60 * 60 * 1000),
      },
      { merge: true },
    );

    return { allowed: true, used: used + 1, limit };
  });
}
