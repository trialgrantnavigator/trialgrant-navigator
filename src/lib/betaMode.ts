/**
 * Private-beta mode (Connor, 2026-10-08). Opening /beta turns it on in that
 * browser, /beta/off turns it off; everyone else sees the normal site.
 * Kept in localStorage so it survives reloads and the "search again" loop,
 * and wrapped so a browser that blocks storage simply never enters beta.
 * On launch day, delete the /beta route in App.tsx to switch it off.
 */
const KEY = 'tgn-beta';

export function readBeta(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function writeBeta(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: beta mode lasts only for this page view.
  }
}
