import { describe, expect, it } from 'vitest';
import { isLiveSite } from './liveSite';

describe('isLiveSite', () => {
  it('is any address of the live deploy, and never a preview channel', () => {
    expect(isLiveSite('trialgrantnavigator.org')).toBe(true);
    expect(isLiveSite('www.trialgrantnavigator.org')).toBe(true);
    expect(isLiveSite('trialgrant-navigator--trial-explain-bg8eyl6j.web.app')).toBe(false);
    expect(isLiveSite('trialgrant-navigator.web.app')).toBe(true);
    expect(isLiveSite('trialgrant-navigator.firebaseapp.com')).toBe(true);
    expect(isLiveSite('localhost')).toBe(false);
  });
});
