// Splits a sentence around the saved word or phrase so it can be marked.
// Case and curly apostrophes are ignored; the first whole-word match wins.
export type Highlighted = { before: string; match: string; after: string };

const fold = (s: string) => s.replace(/’/g, "'").toLowerCase();
const isWordChar = (c: string | undefined) =>
  c !== undefined && /[A-Za-z0-9À-ɏ'’-]/.test(c);

export const highlightIn = (
  sentence: string,
  text: string,
): Highlighted | null => {
  const hay = fold(sentence);
  const needle = fold(text.trim());
  if (!needle) return null;
  let from = 0;
  while (from <= hay.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) return null;
    const end = at + needle.length;
    if (!isWordChar(sentence[at - 1]) && !isWordChar(sentence[end])) {
      return {
        before: sentence.slice(0, at),
        match: sentence.slice(at, end),
        after: sentence.slice(end),
      };
    }
    from = at + 1;
  }
  return null;
};
