// Which words of a subtitle line were saved before, to underline them when
// they come back. A saved word matches its own form or, through the
// dictionary headword it resolved to, another form of it ("ran" saved as
// "run" also marks "runs"). A saved phrase matches the same words in order.
import { lemmaCandidates } from "../dict/lemma";
import type { LineTokens } from "../subtitles/selection";
import { normalizeWord, tokenize } from "../subtitles/tokenize";

export type SavedIndex = {
  forms: Set<string>;
  lemmas: Set<string>;
  phrases: string[][];
};

export const EMPTY_SAVED_INDEX: SavedIndex = {
  forms: new Set(),
  lemmas: new Set(),
  phrases: [],
};

const wordsOf = (text: string) =>
  tokenize(text)
    .filter((t) => t.isWord)
    .map((t) => normalizeWord(t.text));

export const buildSavedIndex = (
  entries: { text: string; lemma: string | null }[],
): SavedIndex => {
  const index: SavedIndex = {
    forms: new Set(),
    lemmas: new Set(),
    phrases: [],
  };
  for (const e of entries) {
    const words = wordsOf(e.text);
    if (words.length === 1) {
      index.forms.add(words[0]);
      if (e.lemma) index.lemmas.add(normalizeWord(e.lemma));
    } else if (words.length > 1) {
      index.phrases.push(words);
    }
  }
  return index;
};

const matchesWord = (word: string, index: SavedIndex) =>
  index.forms.has(word) ||
  (index.lemmas.size > 0 &&
    lemmaCandidates(word).some((c) => index.lemmas.has(c)));

/** The `w` numbers of the cue's words to underline. */
export const savedWordsIn = (
  lines: LineTokens,
  index: SavedIndex,
): Set<number> => {
  const out = new Set<number>();
  if (
    index.forms.size === 0 &&
    index.lemmas.size === 0 &&
    index.phrases.length === 0
  ) {
    return out;
  }
  const words: string[] = [];
  for (const line of lines) {
    for (const t of line.tokens) {
      if (t.isWord) words[t.w] = normalizeWord(t.text);
    }
  }
  words.forEach((word, w) => {
    if (matchesWord(word, index)) out.add(w);
  });
  for (const phrase of index.phrases) {
    for (let i = 0; i + phrase.length <= words.length; i++) {
      if (phrase.every((p, k) => words[i + k] === p)) {
        for (let k = 0; k < phrase.length; k++) out.add(i + k);
      }
    }
  }
  return out;
};
