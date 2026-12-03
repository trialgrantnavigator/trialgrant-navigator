/**
 * Every email link opens in a new tab.
 *
 * When the browser hands mailto: to webmail (Gmail set as the mail handler
 * in Chrome), a same-tab link replaces the site with Gmail. Results live only
 * in memory, so Back reloads a blank homepage and the family's search is
 * gone (Connor, 2026-10-14, "Email site" on a trial card). This scans the
 * source rather than rendering, so a new email link added anywhere fails
 * here until it gets target="_blank".
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return name.endsWith('.tsx') && !name.includes('.test.') ? [path] : [];
  });
}

/** Opening `<a ...>` tags whose href builds an email link. */
function mailAnchors(): { file: string; tag: string }[] {
  return tsxFiles(SRC).flatMap((path) => {
    const source = readFileSync(path, 'utf8');
    const tags = source.match(/<a\s[^>]*?href=\{[^}]*\}[^>]*>/g) ?? [];
    return tags
      .filter((tag) => /mailto/i.test(tag))
      .map((tag) => ({ file: relative(SRC, path), tag: tag.replace(/\s+/g, ' ') }));
  });
}

describe('email links', () => {
  it('finds the email links it is meant to guard', () => {
    // Trial contact, trial-help line, draft modal, help button, footer x2, privacy.
    expect(mailAnchors().length).toBeGreaterThanOrEqual(7);
  });

  it('open in a new tab so webmail never replaces the results', () => {
    const sameTab = mailAnchors().filter(({ tag }) => !/target="_blank"/.test(tag));
    expect(sameTab).toEqual([]);
  });
});
