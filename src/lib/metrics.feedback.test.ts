import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanFeedback } from '../../functions/src/feedback';

describe('cleanFeedback (server allowlist)', () => {
  it('keeps known answers to known questions', () => {
    expect(cleanFeedback({ helpful: 'more', role: 'family', plan: 'maybe', travel: 'not_needed' })).toEqual({
      helpful: 'more', role: 'family', plan: 'maybe', travel: 'not_needed',
    });
  });

  it('drops anything else, so free text can never reach storage', () => {
    expect(cleanFeedback({
      helpful: 'My mother Jane Doe, 67, pancreatic cancer',
      role: 'family',
      comment: 'anything',
      plan: 1,
    })).toEqual({ role: 'family' });
    expect(cleanFeedback('helpful')).toEqual({});
    expect(cleanFeedback(null)).toEqual({});
  });
});

describe('reportFeedback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends only the answers, with no counters, cancer group, or country', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const { reportFeedback } = await import('./metrics');
    await reportFeedback({ answers: { helpful: 'same', travel: 'yes' } });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({
      counters: {}, cancerGroup: null, countryCode: null, feedback: { helpful: 'same', travel: 'yes' },
    });
  });
});
