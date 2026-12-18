import { layoutCue } from "../subtitles/selection";
import { buildSavedIndex, EMPTY_SAVED_INDEX, savedWordsIn } from "./highlight";

const cue = (...lines: string[]) =>
  layoutCue({ start: 0, end: 1, lines } as never);

describe("savedWordsIn", () => {
  it("marks nothing without saved words", () => {
    expect(savedWordsIn(cue("I ran home."), EMPTY_SAVED_INDEX).size).toBe(0);
  });

  it("marks the saved form, ignoring case and curly apostrophes", () => {
    const index = buildSavedIndex([{ text: "Don't", lemma: null }]);
    expect([...savedWordsIn(cue("Well, don’t go."), index)]).toEqual([1]);
  });

  it("marks another form of a saved word through its headword", () => {
    const index = buildSavedIndex([{ text: "running", lemma: "run" }]);
    expect([...savedWordsIn(cue("She runs fast."), index)]).toEqual([1]);
  });

  it("marks a saved phrase across the lines of a cue", () => {
    const index = buildSavedIndex([{ text: "give up", lemma: null }]);
    expect([...savedWordsIn(cue("Never give", "up on it."), index)]).toEqual([
      1, 2,
    ]);
  });

  it("does not mark the words of a phrase on their own", () => {
    const index = buildSavedIndex([{ text: "give up", lemma: null }]);
    expect(savedWordsIn(cue("Give it to me."), index).size).toBe(0);
  });
});
