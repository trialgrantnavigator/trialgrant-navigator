/**
 * Matching with a time limit (2026-12-02). gemini-3.8-flash at MEDIUM thinking
 * picks closest to what the site showed on 3.7, but on some patients it
 * thinks for 67-112 s, past the browser's 60 s limit, so those patients
 * would lose the AI step every time. LOW answers in about 12 s, but its
 * picks were measurably worse when read against the registry (a #1 trial
 * the patient didn't qualify for; a HER2-mutation trial for a HER2-positive
 * patient). See progress.md, 2026-12-02.
 *
 * So: ask at MEDIUM. If it hasn't answered after HEDGE_AFTER_MS, also ask at
 * LOW. Use MEDIUM's answer whenever it arrives by MEDIUM_DEADLINE_MS;
 * otherwise use LOW's. Give up at OVERALL_DEADLINE_MS, under the browser's
 * and the function's 60 s limits, so the browser's local-ranker fallback
 * still gets a clean error rather than a dropped connection. The losing
 * call is cancelled.
 *
 * The second call is a model call, so it reserves against the daily ceiling
 * like any other (§5.1). If the ceiling refuses, MEDIUM simply runs alone.
 */
import { VertexError, type ThinkingLevel, type VertexGenerateResult } from './vertex.js';

export const HEDGE_AFTER_MS = 20_000;
export const MEDIUM_DEADLINE_MS = 45_000;
export const OVERALL_DEADLINE_MS = 54_000;

export interface HedgedResult extends VertexGenerateResult {
  /** Which call's answer this is. */
  thinkingLevel: ThinkingLevel;
  /** Whether the LOW call was started at all. */
  hedged: boolean;
}

export interface HedgeDeps {
  generate: (options: { thinkingLevel: ThinkingLevel; signal: AbortSignal }) => Promise<VertexGenerateResult>;
  /** Reserves one more call against the daily ceiling; false means refused. */
  reserveExtraCall: () => Promise<boolean>;
}

type Outcome = { ok: true; value: VertexGenerateResult } | { ok: false; error: unknown };

export function generateMatchHedged(deps: HedgeDeps): Promise<HedgedResult> {
  return new Promise((resolve, reject) => {
    const mediumAbort = new AbortController();
    const lowAbort = new AbortController();
    let medium: Outcome | null = null;
    let low: Outcome | null = null;
    let lowStarted = false;
    let lowRefused = false;
    let mediumDeadlinePassed = false;
    let settled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const finish = (result: HedgedResult | null, error?: unknown) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      mediumAbort.abort();
      lowAbort.abort();
      if (result) resolve(result);
      else reject(error);
    };

    // Decides whenever anything changes. MEDIUM wins if it has answered and
    // its deadline hasn't passed; after that, whichever answer exists.
    const decide = () => {
      if (settled) return;
      if (medium?.ok && !mediumDeadlinePassed) {
        return finish({ ...medium.value, thinkingLevel: 'MEDIUM', hedged: lowStarted });
      }
      const mediumDone = medium !== null && (!medium.ok || mediumDeadlinePassed);
      if (low?.ok && (mediumDone || mediumDeadlinePassed)) {
        return finish({ ...low.value, thinkingLevel: 'LOW', hedged: true });
      }
      if (medium?.ok && mediumDeadlinePassed && !low?.ok) {
        // MEDIUM arrived late and LOW has nothing better: late beats nothing.
        return finish({ ...medium.value, thinkingLevel: 'MEDIUM', hedged: lowStarted });
      }
      const lowDone = low !== null || lowRefused;
      if (medium && !medium.ok && lowDone && !low?.ok) {
        finish(null, low && !low.ok ? low.error : medium.error);
      }
    };

    const startLow = async () => {
      if (lowStarted || lowRefused || settled) return;
      lowStarted = true;
      let allowed = false;
      try {
        allowed = await deps.reserveExtraCall();
      } catch {
        allowed = false;
      }
      if (settled) return;
      if (!allowed) {
        lowStarted = false;
        lowRefused = true;
        return decide();
      }
      deps.generate({ thinkingLevel: 'LOW', signal: lowAbort.signal }).then(
        (value) => { low = { ok: true, value }; decide(); },
        (error) => { low = { ok: false, error }; decide(); },
      );
    };

    deps.generate({ thinkingLevel: 'MEDIUM', signal: mediumAbort.signal }).then(
      (value) => { medium = { ok: true, value }; decide(); },
      (error) => {
        medium = { ok: false, error };
        // MEDIUM failed outright: don't wait for the hedge timer.
        void startLow();
        decide();
      },
    );

    timers.push(setTimeout(() => void startLow(), HEDGE_AFTER_MS));
    timers.push(setTimeout(() => { mediumDeadlinePassed = true; decide(); }, MEDIUM_DEADLINE_MS));
    timers.push(setTimeout(
      () => finish(null, new VertexError('Matching took too long', 504)),
      OVERALL_DEADLINE_MS,
    ));
  });
}
