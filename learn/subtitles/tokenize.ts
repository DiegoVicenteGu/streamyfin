// Splits a subtitle line into tappable words and the text between them.
// A word keeps inner apostrophes and hyphens ("don't", "well-known"), so the
// dictionary later sees the form a learner would look up.

export type Token = {
  text: string;
  isWord: boolean;
  /** Index of this token in the line's token list. */
  index: number;
};

// Latin letters with accents, digits. Explicit ranges instead of \p{L}: the
// overlay targets English, and this keeps the regex engine-agnostic.
const L = "A-Za-z0-9À-ÖØ-öø-ɏ";
const WORD = new RegExp(`[${L}]+(?:['’\\-][${L}]+)*`, "g");

export const tokenize = (line: string): Token[] => {
  const tokens: Token[] = [];
  let cursor = 0;
  for (const m of line.matchAll(WORD)) {
    const at = m.index ?? 0;
    if (at > cursor) {
      tokens.push({
        text: line.slice(cursor, at),
        isWord: false,
        index: tokens.length,
      });
    }
    tokens.push({ text: m[0], isWord: true, index: tokens.length });
    cursor = at + m[0].length;
  }
  if (cursor < line.length) {
    tokens.push({
      text: line.slice(cursor),
      isWord: false,
      index: tokens.length,
    });
  }
  return tokens;
};

/** The word as a learner would look it up: lower case, curly apostrophes straightened. */
export const normalizeWord = (word: string): string =>
  word.replace(/’/g, "'").toLowerCase();
