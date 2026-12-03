import { describe, expect, it } from 'vitest';
import { clientIpFrom, decideRateLimit, hashIp } from './rateLimitPolicy.js';

const POLICY = { maxRequests: 3, windowSeconds: 60 };
const NOW = 1_800_000_000_000;

describe('decideRateLimit', () => {
  it('allows a first request and opens a window', () => {
    const decision = decideRateLimit(null, NOW, POLICY);
    expect(decision.allowed).toBe(true);
    expect(decision.nextCount).toBe(1);
    expect(decision.nextWindowStartMs).toBe(NOW);
    expect(decision.remaining).toBe(2);
  });

  it('counts requests within the window without moving its start', () => {
    const state = { count: 1, windowStartMs: NOW };
    const decision = decideRateLimit(state, NOW + 10_000, POLICY);
    expect(decision.allowed).toBe(true);
    expect(decision.nextCount).toBe(2);
    expect(decision.nextWindowStartMs).toBe(NOW);
  });

  it('allows exactly maxRequests and no more', () => {
    expect(decideRateLimit({ count: 2, windowStartMs: NOW }, NOW + 1000, POLICY).allowed).toBe(true);
    expect(decideRateLimit({ count: 3, windowStartMs: NOW }, NOW + 1000, POLICY).allowed).toBe(false);
  });

  it('reports how long to wait when blocked', () => {
    const decision = decideRateLimit({ count: 3, windowStartMs: NOW }, NOW + 20_000, POLICY);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSeconds).toBe(40);
  });

  it('never reports a retry of zero while blocked', () => {
    // A zero would tell the client to retry immediately, producing a hot loop.
    const decision = decideRateLimit({ count: 3, windowStartMs: NOW }, NOW + 59_999, POLICY);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it('starts a fresh window once the old one expires', () => {
    const decision = decideRateLimit({ count: 3, windowStartMs: NOW }, NOW + 61_000, POLICY);
    expect(decision.allowed).toBe(true);
    expect(decision.nextCount).toBe(1);
    expect(decision.nextWindowStartMs).toBe(NOW + 61_000);
  });

  it('does not increment the stored count while blocked', () => {
    // Otherwise a client hammering the endpoint would extend its own lockout
    // indefinitely, which punishes a retry storm rather than just refusing it.
    const decision = decideRateLimit({ count: 5, windowStartMs: NOW }, NOW + 1000, POLICY);
    expect(decision.nextCount).toBe(5);
  });
});

describe('clientIpFrom', () => {
  it('takes the leftmost forwarded address', () => {
    expect(clientIpFrom({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1, 10.0.0.2' })).toBe('203.0.113.9');
  });

  it('handles a header array', () => {
    expect(clientIpFrom({ 'x-forwarded-for': ['203.0.113.9'] })).toBe('203.0.113.9');
  });

  it('falls back when the header is absent', () => {
    expect(clientIpFrom({})).toBe('unknown');
  });
});

describe('hashIp', () => {
  const SALT = 'a-long-random-secret';
  const DAY = new Date('2026-09-14T12:00:00Z');

  it('never returns the raw address', () => {
    expect(hashIp('203.0.113.9', SALT, DAY)).not.toContain('203.0.113.9');
  });

  it('is stable for the same address within a day', () => {
    expect(hashIp('203.0.113.9', SALT, DAY)).toBe(
      hashIp('203.0.113.9', SALT, new Date('2026-09-14T23:59:00Z')),
    );
  });

  it('rotates daily so counters cannot be correlated across days', () => {
    expect(hashIp('203.0.113.9', SALT, DAY)).not.toBe(
      hashIp('203.0.113.9', SALT, new Date('2026-09-15T00:01:00Z')),
    );
  });

  it('changes completely with the salt', () => {
    // The property the secret salt exists for: without knowing it, the 32-bit
    // IPv4 space cannot be enumerated to invert the hash.
    expect(hashIp('203.0.113.9', SALT, DAY)).not.toBe(hashIp('203.0.113.9', 'different', DAY));
  });

  it('distinguishes different addresses', () => {
    expect(hashIp('203.0.113.9', SALT, DAY)).not.toBe(hashIp('203.0.113.10', SALT, DAY));
  });
});
