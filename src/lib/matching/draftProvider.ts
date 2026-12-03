/**
 * Client caller for outreach draft generation.
 *
 * Sends only what the patient entered into the intake form. No name, no contact
 * detail, no report text — the model is asked to leave square-bracket
 * placeholders the patient fills in, precisely so the app never has to hold
 * those details in order to produce a usable email.
 */

import { PROXY_ROUTES, type DraftRequest, type DraftResponse } from '@/types';

export type DraftFailure =
  | 'app_check_failed'
  | 'rate_limited'
  | 'too_many_requests'
  | 'upstream_failure'
  | 'network_error';

export type DraftOutcome =
  | { ok: true; draft: DraftResponse }
  | { ok: false; reason: DraftFailure };

export interface DraftOptions {
  baseUrl?: string;
  getAppCheckToken?: () => Promise<string | null>;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 45_000;

export async function requestDraft(
  request: DraftRequest,
  options: DraftOptions = {},
): Promise<DraftOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await options.getAppCheckToken?.();
    if (token) headers['X-Firebase-AppCheck'] = token;

    const response = await fetch(`${options.baseUrl ?? ''}${PROXY_ROUTES.draft}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { code?: DraftFailure };
      return { ok: false, reason: payload.code ?? 'upstream_failure' };
    }

    return { ok: true, draft: (await response.json()) as DraftResponse };
  } catch {
    return { ok: false, reason: 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `mailto:` link so the patient can open the draft in their own mail client.
 *
 * Built with `encodeURIComponent`, not `URLSearchParams`. `URLSearchParams`
 * serializes as `application/x-www-form-urlencoded`, which encodes a space as
 * `+` — correct for an HTML form submission, wrong here: a `mailto:` URI
 * follows RFC 6068/3986, where `+` is a literal character, not a space. Gmail
 * (and most mail clients) render it exactly as written, so every space in the
 * subject and body showed up as a literal "+" in the opened draft.
 */
export function buildMailto(draft: DraftResponse): string {
  const subject = encodeURIComponent(draft.subject);
  const body = encodeURIComponent(draft.body);
  return `mailto:?subject=${subject}&body=${body}`;
}
