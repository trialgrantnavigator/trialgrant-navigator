/**
 * Error reports from visitors' browsers (A3, 2026-10-07). Until now an error
 * in someone's browser was invisible unless they emailed: the Safari stall of
 * 2026-10-03 was only found because Connor hit it himself.
 *
 * A report is a short technical note, logged by the server (Cloud Logging,
 * 30-day retention) and never stored in the database. It must never carry
 * anything a person entered, so the message is scrubbed of links, email
 * addresses, quoted text and numbers of three or more digits (a ZIP, an age
 * with units, an ID) before it leaves the browser, and again on the server,
 * and everything else is a closed set or a short capped string.
 *
 * Imported by the web app too (src/lib/errorReporting.ts), so this file must
 * stay plain TypeScript with no imports.
 */

export const ERROR_KINDS = ['error', 'rejection', 'render', 'search_failed', 'timeout'] as const;
export const BROWSERS = ['safari', 'chrome', 'firefox', 'edge', 'other'] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];
export type BrowserFamily = (typeof BROWSERS)[number];

export interface ClientErrorReport {
  kind: ErrorKind;
  message: string;
  /** Script file name only (e.g. "index-B8nuPgom.js"), with line and column. */
  source: string;
  page: string;
  browser: BrowserFamily;
  mobile: boolean;
}

/** Removes anything that could have come from what a person typed. */
export function scrubMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/\S+@\S+\.\S+/g, '[email]')
    .replace(/"[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|`[^`]*`/g, '[text]')
    .replace(/\d{3,}/g, '[n]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/** The site's own pages only; anything else (or a query string) becomes "other". */
const PAGES = ['/', '/how-it-works', '/privacy', '/impact', '/how-we-test'];

export function cleanClientError(raw: unknown): ClientErrorReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kind = ERROR_KINDS.find((k) => k === r.kind);
  if (!kind || typeof r.message !== 'string') return null;
  const source = typeof r.source === 'string' ? r.source.split('/').pop()!.split('?')[0]!.slice(0, 80) : '';
  return {
    kind,
    message: scrubMessage(r.message),
    source: /^[\w.-]*(:\d{1,7}(:\d{1,7})?)?$/.test(source) ? source : '',
    page: PAGES.includes(String(r.page)) ? String(r.page) : 'other',
    browser: BROWSERS.find((b) => b === r.browser) ?? 'other',
    mobile: r.mobile === true,
  };
}
