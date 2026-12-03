/**
 * CORS and App Check request guards. Design doc §5.1, layer 1.
 */

import { getAppCheck } from 'firebase-admin/app-check';
import type { Response } from 'express';
import type { Request } from 'firebase-functions/v2/https';
import { allowedOrigins, enforceAppCheck } from './config.js';

export type ErrorCode =
  | 'bad_request'
  | 'upstream_failure'
  | 'rate_limited'
  /** Per-network burst; same 429, but it clears in minutes. */
  | 'too_many_requests'
  | 'app_check_failed'
  | 'internal';

const STATUS_FOR: Record<ErrorCode, number> = {
  bad_request: 400,
  app_check_failed: 401,
  rate_limited: 429,
  too_many_requests: 429,
  upstream_failure: 502,
  internal: 500,
};

export function sendError(res: Response, code: ErrorCode, message: string): void {
  res.status(STATUS_FOR[code]).json({ error: message, code });
}

/**
 * Reflects the request origin only when it is on the allowlist. A wildcard would
 * let any site drive the proxy against this project's billing.
 */
export function applyCors(req: Request, res: Response): boolean {
  const origin = req.headers.origin;
  const allowed = allowedOrigins();

  if (origin && allowed.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
  } else if (origin) {
    return false;
  }

  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Firebase-AppCheck');
  res.set('Access-Control-Max-Age', '3600');
  return true;
}

/**
 * Verifies the App Check token. Attests that the caller is the real web app, not
 * a script hitting the URL directly — without identifying the *user*, so the
 * anonymous, no-accounts design (§2) is preserved.
 */
export async function verifyAppCheck(req: Request): Promise<boolean> {
  if (!enforceAppCheck()) return true;

  const header = req.headers['x-firebase-appcheck'];
  const token = Array.isArray(header) ? header[0] : header;
  if (!token) return false;

  try {
    await getAppCheck().verifyToken(token);
    return true;
  } catch {
    return false;
  }
}
