import { layoutCue, textBetween } from "./selection";

const cue = (...lines: string[]) => ({ start: 0, end: 1, lines });

describe("selection text", () => {
  const lines = layoutCue(cue("Uh, I-- I guess I'll", "see you tomorrow."));

  it("leaves the full stop after the last word out", () => {
    // Words: Uh 0, I 1, I 2, guess 3, I'll 4, see 5, you 6, tomorrow 7.
    expect(textBetween(lines, 7, 7)).toBe("tomorrow");
    expect(textBetween(lines, 5, 7)).toBe("see you tomorrow");
  });

  it("keeps the text between selected words", () => {
    expect(textBetween(lines, 0, 1)).toBe("Uh, I");
    expect(textBetween(lines, 3, 5)).toBe("guess I'll see");
  });
});
