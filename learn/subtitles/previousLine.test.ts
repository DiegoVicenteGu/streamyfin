import type { Cue } from "./parse";
import { previousLineStart } from "./previousLine";

const cues = [10, 14, 20].map(
  (start) => ({ start, end: start + 3, lines: ["x"] }) as Cue,
);

describe("previousLineStart", () => {
  it("restarts the line on screen once it has played for a second", () => {
    expect(previousLineStart(cues, 16)).toBe(14);
  });

  it("goes to the one before a line that has only just started", () => {
    expect(previousLineStart(cues, 14.5)).toBe(10);
  });

  it("takes the last line heard when none is on screen", () => {
    expect(previousLineStart(cues, 18.5)).toBe(14);
  });

  it("steps one more line back on a quick second press", () => {
    expect(previousLineStart(cues, 14.2, 14)).toBe(10);
  });

  it("answers null before the first line", () => {
    expect(previousLineStart(cues, 5)).toBeNull();
    expect(previousLineStart(cues, 10.5, 10)).toBeNull();
  });
});
