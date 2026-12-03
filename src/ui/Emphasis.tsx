/**
 * Renders **bold** spans inside a translated string.
 *
 * The alternative was splitting each sentence into an array of fragments,
 * which makes the copy unreadable in the strings file and impossible to
 * translate as prose. Only `**` is supported, deliberately: this is emphasis
 * inside our own copy, never user input, so there is nothing to sanitise and
 * no reason for a markdown dependency.
 */
export function Emphasis({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*/).map((part, i) =>
        i % 2 === 1 ? <strong key={i}>{part}</strong> : part,
      )}
    </>
  );
}
