/**
 * Inline ("ghost text") autocomplete matching, kept separate from the DOM
 * wiring so the matching rule itself is testable without a browser.
 *
 * Chosen over the datalist this replaced because the datalist's suggestion
 * popup is native OS chrome this app's CSS cannot reach: on Safari on a Mac
 * in dark mode it rendered with dark, translucent native styling against an
 * always-light page, and setting `color-scheme: light` did not resolve it.
 * An inline suggestion is ordinary DOM text with a text selection, so its
 * appearance is fully ours -- including which color highlights it, via
 * `::selection` in styles.css -- and there is no native popup to fail to
 * theme correctly on any given browser or OS.
 */

/**
 * Returns the full option to suggest, or null when there is nothing useful
 * to complete: an empty prefix, a prefix already matching an option exactly
 * (case-insensitively -- nothing left to add), or no option starting with
 * what was typed.
 */
export function suggestCompletion(typed: string, options: readonly string[]): string | null {
  if (typed.length === 0) return null;

  const lower = typed.toLowerCase();
  const match = options.find((option) => option.toLowerCase().startsWith(lower));
  if (!match || match.toLowerCase() === lower) return null;

  return match;
}
