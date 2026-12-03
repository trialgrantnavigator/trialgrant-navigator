/**
 * Structural guards on the client/server environment split.
 *
 * The split exists because Vite's VITE_ prefix rule is a convention, not a
 * boundary: it silently stops protecting secrets if anyone sets `envPrefix: ''`,
 * calls `loadEnv(mode, cwd, '')`, or names a variable VITE_GEMINI_API_KEY.
 * Nothing would error — the key would just appear in a public bundle. These
 * tests fail instead.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');

function readLines(relativePath: string): string[] {
  return readFileSync(join(ROOT, relativePath), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

function variableNames(relativePath: string): string[] {
  return readLines(relativePath)
    .filter((line) => line.includes('='))
    .map((line) => line.split('=')[0]?.trim() ?? '');
}

describe('root .env.example is client-safe', () => {
  it('declares only VITE_-prefixed variables', () => {
    const offenders = variableNames('.env.example').filter((name) => !name.startsWith('VITE_'));
    expect(offenders).toEqual([]);
  });

  it('shares no variable name with the server env file', () => {
    // The real invariant, and it maintains itself: any secret added to
    // functions/.env.example is automatically forbidden from the root file.
    // Name-pattern matching cannot do this job — VITE_FIREBASE_API_KEY ends in
    // _API_KEY and is legitimately public, while VITE_ENABLE_NCI names NCI and
    // holds nothing.
    const clientNames = new Set(variableNames('.env.example'));
    const shared = variableNames('functions/.env.example').filter((name) => clientNames.has(name));
    expect(shared).toEqual([]);
  });
});

describe('functions/.env.example is server-only', () => {
  it('declares no VITE_-prefixed variable', () => {
    // A VITE_ name here would be harmless today, but it invites someone to move
    // it to the root .env "where the VITE_ ones live", which is the leak.
    const offenders = variableNames('functions/.env.example').filter((name) =>
      name.startsWith('VITE_'),
    );
    expect(offenders).toEqual([]);
  });

  it('holds the keys the proxy needs', () => {
    expect(variableNames('functions/.env.example')).toContain('NCI_API_KEY');
  });

  it('declares no Gemini credential', () => {
    // Vertex AI authenticates with the function's service-account identity, so
    // no Gemini key should exist anywhere. Reintroducing one would restore the
    // cost-exposure risk that switching to Vertex removed.
    const names = variableNames('functions/.env.example');
    expect(names.filter((name) => /GEMINI.*KEY|.*API_KEY/i.test(name) && name !== 'NCI_API_KEY')).toEqual([]);
  });
});

describe('gitignore covers both env files', () => {
  it('ignores the root and functions env files', () => {
    const lines = readLines('.gitignore');
    expect(lines).toContain('.env');
    expect(lines).toContain('functions/.env');
  });
});

describe('vite config does not widen the env prefix', () => {
  it('sets no envPrefix override and no bare loadEnv call', () => {
    const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');
    expect(config).not.toMatch(/envPrefix/);
    expect(config).not.toMatch(/loadEnv/);
  });
});
