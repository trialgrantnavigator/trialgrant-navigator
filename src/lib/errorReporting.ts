/**
 * Sends a short, scrubbed note to our server's logs when something goes wrong
 * in a visitor's browser (rules and reasons in functions/src/clientError.ts).
 *
 * Deliberately not gated on App Check: one of the failures this exists to see
 * is App Check itself hanging (the Safari stall, 2026-10-03), and a report
 * that needed a token would never arrive. The server still checks the origin,
 * rate-limits, caps every field, and writes only to logs.
 *
 * At most a few reports per page load, never the same one twice, and a
 * failure to report is swallowed: reporting must never cause an error.
 */

import { cleanClientError, type BrowserFamily, type ErrorKind } from '../../functions/src/clientError';
import { PROXY_ROUTES } from '@/types';

const MAX_REPORTS_PER_PAGE = 5;
const sent = new Set<string>();

function browserFamily(ua: string): BrowserFamily {
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\/|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome\/|CriOS/.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
}

/** "https://site/assets/index-abc.js:12:340" -> "index-abc.js:12:340" */
function sourceOf(file?: string, line?: number, col?: number): string {
  if (!file) return '';
  const name = file.split('/').pop()?.split('?')[0] ?? '';
  return [name, line, col].filter((part) => part !== undefined && part !== '').join(':');
}

/** The top frame of a stack trace that points at one of our own scripts. */
function sourceFromStack(stack?: string): string {
  const match = stack?.match(/\/assets\/[\w.-]+\.js:\d+:\d+|\/src\/[\w./-]+\.tsx?(?:\?[^:]*)?:\d+:\d+/);
  if (!match) return '';
  const [file, line, col] = match[0].replace(/\?[^:]*/, '').split(/:(?=\d)/);
  return sourceOf(file, Number(line), Number(col));
}

export function reportClientError(kind: ErrorKind, error: unknown, source?: string): void {
  try {
    if (sent.size >= MAX_REPORTS_PER_PAGE) return;
    const err = error instanceof Error ? error : null;
    const message = err ? `${err.name}: ${err.message}` : String(error);
    const report = cleanClientError({
      kind,
      message,
      source: source ?? sourceFromStack(err?.stack),
      page: window.location.pathname.replace(/\/$/, '') || '/',
      browser: browserFamily(navigator.userAgent),
      mobile: /Mobi|iPhone|Android/.test(navigator.userAgent),
    });
    if (!report) return;
    const key = `${report.kind}|${report.message}|${report.source}`;
    if (sent.has(key)) return;
    sent.add(key);
    void fetch(`${import.meta.env.VITE_PROXY_BASE_URL ?? ''}${PROXY_ROUTES.clientError}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never be the cause of an error.
  }
}

/** Call once at startup: uncaught errors and unhandled promise rejections. */
export function initErrorReporting(): void {
  window.addEventListener('error', (event) => {
    // Resource load failures (an image, a font) have no message; skip them.
    if (!event.message) return;
    reportClientError('error', event.error ?? event.message, sourceOf(event.filename, event.lineno, event.colno));
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('rejection', event.reason);
  });
}
