/**
 * The form's location check, against the real bundled tables in public/geo
 * (the ones the live site serves), so the cases are what a visitor would hit.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const GEO = join(__dirname, '../../../public/geo');

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const file = String(url).replace(/^\/geo\//, '').replace(/\?.*$/, '');
      try {
        const body = JSON.parse(readFileSync(join(GEO, file), 'utf8'));
        return { ok: true, json: async () => body } as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as Response;
      }
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const check = async (countryCode: string, text: string) => (await import('./locationCheck')).checkLocation(countryCode, text);

describe('checkLocation', () => {
  it('flags the mistyped ZIP from the beta ("6966z")', async () => {
    expect((await check('US', '6966z')).kind).toBe('unknown');
  });

  it('flags a five-digit ZIP that does not exist', async () => {
    expect((await check('US', '00000')).kind).toBe('unknown');
  });

  it.each(['60661', 'Houston, TX', 'Atlanta, GA', 'Phoenix, AZ 85004', 'Chicago, Illinois'])('accepts %s', async (text) => {
    expect((await check('US', text)).kind).toBe('ok');
  });

  it('asks which one for a name several states share', async () => {
    const result = await check('US', 'Springfield');
    expect(result.kind).toBe('choose');
    if (result.kind === 'choose') expect(result.options.length).toBeGreaterThanOrEqual(2);
  });

  it('offers a near spelling', async () => {
    expect(await check('US', 'Chicagoo')).toEqual({ kind: 'unknown', suggestion: 'Chicago, Illinois' });
  });

  it('checks other countries against their own city table', async () => {
    expect((await check('GB', 'Manchester')).kind).toBe('ok');
    expect((await check('GB', 'Qqqzzz')).kind).toBe('unknown');
  });

  it('never blocks when there is no table to check against', async () => {
    expect((await check('ZZ', 'Anywhere')).kind).toBe('unchecked');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 }) as Response));
    vi.resetModules();
    expect((await check('US', '6966z')).kind).toBe('unchecked');
  });
});
