import { describe, expect, it } from 'vitest';
import { STRINGS } from './strings';

describe('health note link', () => {
  it('is offered whenever heart or HIV went unchecked, in both languages', () => {
    for (const lang of ['en', 'es'] as const) {
      const links = STRINGS[lang].healthAddLink;
      expect(Object.keys(links).sort()).toEqual(['heart', 'hiv', 'none']);
      expect(links.both).toBeUndefined();
    }
  });

  it('asks for an EF number, which is what the heart check reads', () => {
    expect(STRINGS.en.healthAddLink.none).toMatch(/EF %/);
    expect(STRINGS.es.healthAddLink.none).toMatch(/FEVI %/);
  });
});
