/**
 * Regression coverage for buildMailto. This module had no test file before —
 * part of how a real reported bug (every space rendering as a literal "+" in
 * the opened Gmail draft) shipped unnoticed.
 */

import { describe, expect, it } from 'vitest';
import { buildMailto } from './draftProvider';

describe('buildMailto', () => {
  it('encodes spaces as %20, never as a literal +', () => {
    const link = buildMailto({ subject: 'Question about a trial', body: 'Dear Dr. Smith' });
    expect(link).not.toContain('+');
    expect(link).toContain('Question%20about%20a%20trial');
    expect(link).toContain('Dear%20Dr.%20Smith');
  });

  it('encodes newlines so the mail client renders paragraph breaks', () => {
    const link = buildMailto({ subject: 'Trial enquiry', body: 'Line one\nLine two\n\nLine three' });
    expect(link).toContain('Line%20one%0ALine%20two%0A%0ALine%20three');
  });

  it('produces a mailto: URI with no recipient and both fields as query params', () => {
    const link = buildMailto({ subject: 'Subj', body: 'Body' });
    expect(link.startsWith('mailto:?')).toBe(true);
    expect(link).toContain('subject=Subj');
    expect(link).toContain('body=Body');
  });

  it('round-trips through decodeURIComponent back to the original text', () => {
    const original = { subject: 'Re: KRAS G12D trial (Phase 3) — a question', body: 'Hi,\n\nI wanted to ask about eligibility.\n\nThanks,\n[Your name]' };
    const link = buildMailto(original);
    const [, query] = link.split('?');
    const params = new URLSearchParams(query);
    // Reading back through URLSearchParams is safe here even though writing
    // with it was the bug — decoding %20/%0A is standard percent-decoding,
    // distinct from the encode-as-+ behavior that caused the defect.
    expect(params.get('subject')).toBe(original.subject);
    expect(params.get('body')).toBe(original.body);
  });
});
