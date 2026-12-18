// The words of a subtitle cue laid out for tapping, and the text of a
// selection across them.
import type { Cue } from "./parse";
import { type Token, tokenize } from "./tokenize";

export type LineTokens = { tokens: (Token & { w: number })[] }[];

export const layoutCue = (cue: Cue): LineTokens => {
  let w = 0;
  return cue.lines.map((line) => ({
    tokens: tokenize(line).map((t) => ({ ...t, w: t.isWord ? w++ : -1 })),
  }));
};

/**
 * The selected words with only the text between them: punctuation after the
 * last word ("tomorrow.") or before the first stays out of the lookup.
 */
export const textBetween = (lines: LineTokens, from: number, to: number) => {
  const out: string[] = [];
  for (const { tokens } of lines) {
    let piece = "";
    let gap = "";
    for (const t of tokens) {
      if (t.isWord && t.w >= from && t.w <= to) {
        piece += (piece ? gap : "") + t.text;
        gap = "";
      } else if (!t.isWord) {
        gap += t.text;
      } else if (t.w > to) {
        break;
      }
    }
    if (piece) out.push(piece.trim());
  }
  return out.join(" ");
};
