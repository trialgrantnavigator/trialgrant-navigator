/**
 * Only the live site's addresses pass App Check, so a preview link or
 * local dev always fails it; there the honest reason is "this is a
 * preview", not "your browser blocked it".
 */
export function isLiveSite(hostname: string = window.location.hostname): boolean {
  return [
    'trialgrantnavigator.org',
    'www.trialgrantnavigator.org',
    // The live channel's own addresses: same deploy, registered with App Check.
    'trialgrant-navigator.web.app',
    'trialgrant-navigator.firebaseapp.com',
  ].includes(hostname);
}
